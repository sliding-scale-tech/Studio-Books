import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

const statusValidator = v.union(
  v.literal("active"),
  v.literal("completed"),
  v.literal("archived")
);

/** List all projects, optionally filtered by status. */
export const listProjects = query({
  args: {
    status: v.optional(statusValidator),
  },
  handler: async (ctx, args) => {
    if (args.status !== undefined) {
      return await ctx.db
        .query("projects")
        .filter((q) => q.eq(q.field("status"), args.status))
        .order("desc")
        .collect();
    }
    return await ctx.db.query("projects").order("desc").collect();
  },
});

const KARACHI_OFFSET = 5 * 60 * 60 * 1000;

/** Strip a UTC timestamp to the start of that day in PKT (midnight PKT = 19:00 UTC prev day). */
function toPKTDayStart(ts: number): number {
  const pkt = ts + KARACHI_OFFSET;
  const d = new Date(pkt);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  // midnight PKT = 19:00 UTC the day before
  return Date.UTC(y, m, day) - KARACHI_OFFSET;
}

type DueDateStatus = "overdue" | "due_today" | "due_soon" | "upcoming" | null;

function computeDueDateStatus(
  dueDate: number | undefined,
  status: string,
  now: number
): { dueDateStatus: DueDateStatus; daysUntilDue: number | null } {
  if (!dueDate || status === "paid") return { dueDateStatus: null, daysUntilDue: null };

  const todayStart = toPKTDayStart(now);
  const dueStart = toPKTDayStart(dueDate);
  const diffMs = dueStart - todayStart;
  const diffDays = Math.round(diffMs / (24 * 60 * 60 * 1000));

  let dueDateStatus: DueDateStatus;
  if (diffDays < 0) dueDateStatus = "overdue";
  else if (diffDays === 0) dueDateStatus = "due_today";
  else if (diffDays <= 3) dueDateStatus = "due_soon";
  else dueDateStatus = "upcoming";

  return { dueDateStatus, daysUntilDue: diffDays };
}

/** Get a single project by ID, including its milestones ordered by sortOrder, with computed date status. */
export const getProject = query({
  args: { id: v.id("projects") },
  handler: async (ctx, args) => {
    const project = await ctx.db.get(args.id);
    if (!project) return null;
    const now = Date.now();
    const rawMilestones = await ctx.db
      .query("milestones")
      .withIndex("by_project", (q) => q.eq("projectId", args.id))
      .order("asc")
      .collect();

    const milestones = rawMilestones.map((m) => ({
      ...m,
      ...computeDueDateStatus(m.dueDate, m.status, now),
    }));

    return { ...project, milestones };
  },
});

/** Create a new project. Name is required. */
export const createProject = mutation({
  args: {
    name: v.string(),
    clientName: v.optional(v.string()),
    status: v.optional(statusValidator),
  },
  handler: async (ctx, args) => {
    if (!args.name.trim()) {
      throw new Error("Project name is required");
    }
    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const id = await ctx.db.insert("projects", {
      name: args.name.trim(),
      clientName: args.clientName,
      status: args.status ?? "active",
      createdAt: Date.now(),
    });

    await logAuditEvent(ctx, {
      tableName: "projects",
      recordId: id,
      action: "create",
      userId,
      newValue: JSON.stringify({
        name: args.name.trim(),
        clientName: args.clientName,
        status: args.status ?? "active",
      }),
    });

    return id;
  },
});

/** Update a project's name, clientName, status, or notes. */
export const updateProject = mutation({
  args: {
    id: v.id("projects"),
    name: v.optional(v.string()),
    clientName: v.optional(v.string()),
    status: v.optional(statusValidator),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Project not found");

    if (args.name !== undefined && !args.name.trim()) {
      throw new Error("Project name cannot be empty");
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const patch: Partial<{
      name: string;
      clientName: string | undefined;
      status: "active" | "completed" | "archived";
      notes: string | undefined;
    }> = {};

    if (args.name !== undefined) patch.name = args.name.trim();
    if (args.clientName !== undefined) patch.clientName = args.clientName;
    if (args.status !== undefined) patch.status = args.status;
    if (args.notes !== undefined) patch.notes = args.notes;

    await ctx.db.patch(args.id, patch);

    await logAuditEvent(ctx, {
      tableName: "projects",
      recordId: args.id,
      action: "update",
      userId,
      oldValue: JSON.stringify(existing),
      newValue: JSON.stringify({ ...existing, ...patch }),
    });
  },
});

/**
 * Delete a project.
 * Throws if the project has any milestones — caller should archive instead.
 */
export const deleteProject = mutation({
  args: { id: v.id("projects") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Project not found");

    const firstMilestone = await ctx.db
      .query("milestones")
      .withIndex("by_project", (q) => q.eq("projectId", args.id))
      .first();

    if (firstMilestone) {
      throw new Error(
        "Cannot delete a project that has milestones. Archive it instead."
      );
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await ctx.db.delete(args.id);

    await logAuditEvent(ctx, {
      tableName: "projects",
      recordId: args.id,
      action: "delete",
      userId,
      oldValue: JSON.stringify(existing),
    });
  },
});

/** Archive a project (sets status to "archived"). */
export const archiveProject = mutation({
  args: { id: v.id("projects") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Project not found");

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await ctx.db.patch(args.id, { status: "archived" });

    await logAuditEvent(ctx, {
      tableName: "projects",
      recordId: args.id,
      action: "update",
      userId,
      oldValue: JSON.stringify(existing),
      newValue: JSON.stringify({ ...existing, status: "archived" }),
    });
  },
});
