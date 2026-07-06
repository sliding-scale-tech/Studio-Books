import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

/** List team members. Active only by default; pass includeInactive=true to get all. */
export const listTeamMembers = query({
  args: {
    includeInactive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const all = await ctx.db.query("teamMembers").order("asc").collect();
    if (args.includeInactive) return all;
    return all.filter((m) => m.isActive);
  },
});

/** Get a single team member by ID. */
export const getTeamMember = query({
  args: { id: v.id("teamMembers") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/** Create a new team member. monthlySalary must be a positive integer. */
export const createTeamMember = mutation({
  args: {
    name: v.string(),
    role: v.optional(v.string()),
    monthlySalary: v.number(),
    joinedOn: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (!args.name.trim()) throw new Error("Team member name is required");
    if (!Number.isInteger(args.monthlySalary) || args.monthlySalary <= 0) {
      throw new Error("monthlySalary must be a positive integer (PKR)");
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const id = await ctx.db.insert("teamMembers", {
      name: args.name.trim(),
      role: args.role,
      monthlySalary: args.monthlySalary,
      joinedOn: args.joinedOn,
      isActive: true,
    });

    await logAuditEvent(ctx, {
      tableName: "teamMembers",
      recordId: id,
      action: "create",
      userId,
      newValue: JSON.stringify({
        name: args.name.trim(),
        role: args.role,
        monthlySalary: args.monthlySalary,
        joinedOn: args.joinedOn,
        isActive: true,
      }),
    });

    return id;
  },
});

/** Update a team member's profile fields. */
export const updateTeamMember = mutation({
  args: {
    id: v.id("teamMembers"),
    name: v.optional(v.string()),
    role: v.optional(v.string()),
    monthlySalary: v.optional(v.number()),
    joinedOn: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Team member not found");

    if (args.name !== undefined && !args.name.trim()) {
      throw new Error("Team member name cannot be empty");
    }
    if (args.monthlySalary !== undefined) {
      if (!Number.isInteger(args.monthlySalary) || args.monthlySalary <= 0) {
        throw new Error("monthlySalary must be a positive integer (PKR)");
      }
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name.trim();
    if (args.role !== undefined) patch.role = args.role;
    if (args.monthlySalary !== undefined) patch.monthlySalary = args.monthlySalary;
    if (args.joinedOn !== undefined) patch.joinedOn = args.joinedOn;
    if (args.isActive !== undefined) patch.isActive = args.isActive;

    await ctx.db.patch(args.id, patch);

    await logAuditEvent(ctx, {
      tableName: "teamMembers",
      recordId: args.id,
      action: "update",
      userId,
      oldValue: JSON.stringify(existing),
      newValue: JSON.stringify({ ...existing, ...patch }),
    });
  },
});

/**
 * Soft-delete a team member by setting isActive=false.
 * Throws if the member has any salary payment records.
 */
export const deactivateTeamMember = mutation({
  args: { id: v.id("teamMembers") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Team member not found");

    const firstPayment = await ctx.db
      .query("salaryPayments")
      .withIndex("by_member", (q) => q.eq("teamMemberId", args.id))
      .first();

    if (firstPayment) {
      throw new Error(
        "Cannot deactivate a team member who has salary payment records"
      );
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await ctx.db.patch(args.id, { isActive: false });

    await logAuditEvent(ctx, {
      tableName: "teamMembers",
      recordId: args.id,
      action: "update",
      userId,
      oldValue: JSON.stringify(existing),
      newValue: JSON.stringify({ ...existing, isActive: false }),
    });
  },
});

/**
 * Hard-delete a team member.
 * Throws if the member has any salary payment history.
 */
export const deleteTeamMember = mutation({
  args: { id: v.id("teamMembers") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Team member not found");

    const firstPayment = await ctx.db
      .query("salaryPayments")
      .withIndex("by_member", (q) => q.eq("teamMemberId", args.id))
      .first();

    if (firstPayment) {
      throw new Error(
        "Cannot delete a team member who has salary history. Deactivate them instead."
      );
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await ctx.db.delete(args.id);

    await logAuditEvent(ctx, {
      tableName: "teamMembers",
      recordId: args.id,
      action: "delete",
      userId,
      oldValue: JSON.stringify(existing),
    });
  },
});
