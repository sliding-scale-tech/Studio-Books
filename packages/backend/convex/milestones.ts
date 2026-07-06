import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

const milestoneStatusValidator = v.union(
  v.literal("pending"),
  v.literal("invoiced"),
  v.literal("paid")
);

/** List all milestones for a given project, ordered by sortOrder ascending. */
export const listMilestones = query({
  args: { projectId: v.id("projects") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("milestones")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .order("asc")
      .collect();
  },
});

/** Create a new milestone on a project. Amount must be a positive integer. */
export const createMilestone = mutation({
  args: {
    projectId: v.id("projects"),
    title: v.string(),
    amount: v.number(),
    dueDate: v.optional(v.number()),
    sortOrder: v.number(),
    currency: v.optional(v.string()),
    exchangeRatePKR: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (!args.title.trim()) throw new Error("Milestone title is required");
    if (!Number.isInteger(args.amount) || args.amount <= 0) {
      throw new Error("amount must be a positive integer");
    }

    const project = await ctx.db.get(args.projectId);
    if (!project) throw new Error("Project not found");

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const id = await ctx.db.insert("milestones", {
      projectId: args.projectId,
      title: args.title.trim(),
      amount: args.amount,
      status: "pending",
      dueDate: args.dueDate,
      sortOrder: args.sortOrder,
      currency: args.currency,
      exchangeRatePKR: args.exchangeRatePKR,
    });

    await logAuditEvent(ctx, {
      tableName: "milestones",
      recordId: id,
      action: "create",
      userId,
      newValue: JSON.stringify({
        projectId: args.projectId,
        title: args.title.trim(),
        amount: args.amount,
        dueDate: args.dueDate,
        sortOrder: args.sortOrder,
      }),
    });

    return id;
  },
});

/** Update a milestone's editable fields. */
export const updateMilestone = mutation({
  args: {
    id: v.id("milestones"),
    title: v.optional(v.string()),
    amount: v.optional(v.number()),
    dueDate: v.optional(v.number()),
    sortOrder: v.optional(v.number()),
    currency: v.optional(v.string()),
    exchangeRatePKR: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Milestone not found");

    if (args.title !== undefined && !args.title.trim()) {
      throw new Error("Milestone title cannot be empty");
    }
    if (args.amount !== undefined) {
      if (!Number.isInteger(args.amount) || args.amount <= 0) {
        throw new Error("amount must be a positive integer");
      }
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const patch: Record<string, unknown> = {};
    if (args.title !== undefined) patch.title = args.title.trim();
    if (args.amount !== undefined) patch.amount = args.amount;
    if (args.dueDate !== undefined) patch.dueDate = args.dueDate;
    if (args.sortOrder !== undefined) patch.sortOrder = args.sortOrder;
    if (args.currency !== undefined) patch.currency = args.currency;
    if (args.exchangeRatePKR !== undefined) patch.exchangeRatePKR = args.exchangeRatePKR;

    await ctx.db.patch(args.id, patch);

    await logAuditEvent(ctx, {
      tableName: "milestones",
      recordId: args.id,
      action: "update",
      userId,
      oldValue: JSON.stringify(existing),
      newValue: JSON.stringify({ ...existing, ...patch }),
    });
  },
});

/**
 * Transition a milestone between statuses with the correct timestamp bookkeeping:
 *
 *   any    → pending:  clear paidAt + invoicedAt
 *   pending → invoiced: set invoicedAt = now
 *   paid   → invoiced:  clear paidAt (keep invoicedAt)
 *   pending → paid:     set paidAt = now
 *   invoiced → paid:    set paidAt = now
 */
export const updateMilestoneStatus = mutation({
  args: {
    id: v.id("milestones"),
    status: milestoneStatusValidator,
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Milestone not found");

    const oldStatus = existing.status;
    const newStatus = args.status;

    if (oldStatus === newStatus) return; // no-op

    const now = Date.now();

    // Build the patch with explicit undefined to unset optional fields.
    // Convex removes optional fields from the document when patched with undefined.
    const patch: {
      status: "pending" | "invoiced" | "paid";
      paidAt?: number;
      invoicedAt?: number;
    } = { status: newStatus };

    if (newStatus === "pending") {
      // Clear both timestamps regardless of source status
      patch.paidAt = undefined;
      patch.invoicedAt = undefined;
    } else if (newStatus === "invoiced") {
      if (oldStatus === "pending") {
        patch.invoicedAt = now;
      } else if (oldStatus === "paid") {
        // paid → invoiced: clear paidAt only; keep invoicedAt if present
        patch.paidAt = undefined;
      }
    } else if (newStatus === "paid") {
      // pending → paid or invoiced → paid: set paidAt
      patch.paidAt = now;
    }

    await ctx.db.patch(args.id, patch);

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await logAuditEvent(ctx, {
      tableName: "milestones",
      recordId: args.id,
      action: "update",
      userId,
      oldValue: JSON.stringify(existing),
      newValue: JSON.stringify({ ...existing, ...patch }),
    });
  },
});

/** Get a single milestone by ID, including its parent project. */
export const getMilestone = query({
  args: { id: v.id("milestones") },
  handler: async (ctx, { id }) => {
    const milestone = await ctx.db.get(id);
    if (!milestone) return null;
    const project = await ctx.db.get(milestone.projectId);
    return { ...milestone, project };
  },
});

/** Delete a milestone permanently. */
export const deleteMilestone = mutation({
  args: { id: v.id("milestones") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Milestone not found");

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await ctx.db.delete(args.id);

    await logAuditEvent(ctx, {
      tableName: "milestones",
      recordId: args.id,
      action: "delete",
      userId,
      oldValue: JSON.stringify(existing),
    });
  },
});
