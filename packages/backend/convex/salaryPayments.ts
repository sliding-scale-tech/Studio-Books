import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

/** List salary payments, optionally filtered by teamMemberId and/or salaryMonth. */
export const listSalaryPayments = query({
  args: {
    teamMemberId: v.optional(v.id("teamMembers")),
    salaryMonth: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.teamMemberId !== undefined && args.salaryMonth !== undefined) {
      return await ctx.db
        .query("salaryPayments")
        .withIndex("by_member_month", (q) =>
          q
            .eq("teamMemberId", args.teamMemberId!)
            .eq("salaryMonth", args.salaryMonth!)
        )
        .order("desc")
        .collect();
    }

    if (args.teamMemberId !== undefined) {
      return await ctx.db
        .query("salaryPayments")
        .withIndex("by_member", (q) =>
          q.eq("teamMemberId", args.teamMemberId!)
        )
        .order("desc")
        .collect();
    }

    if (args.salaryMonth !== undefined) {
      return await ctx.db
        .query("salaryPayments")
        .withIndex("by_month", (q) =>
          q.eq("salaryMonth", args.salaryMonth!)
        )
        .order("desc")
        .collect();
    }

    return await ctx.db.query("salaryPayments").order("desc").collect();
  },
});

/** Check if a specific member has already been paid for a given month. */
export const getPaymentForMemberMonth = query({
  args: {
    teamMemberId: v.id("teamMembers"),
    salaryMonth: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("salaryPayments")
      .withIndex("by_member_month", (q) =>
        q
          .eq("teamMemberId", args.teamMemberId)
          .eq("salaryMonth", args.salaryMonth)
      )
      .first();
  },
});

/**
 * Record a salary payment.
 *
 * - If a payment already exists for (teamMemberId, salaryMonth) and
 *   isDuplicateOverride is not true, throws "already_paid".
 * - If isDuplicateOverride is true, the payment is recorded and tagged as a duplicate.
 * - amount must be a positive integer (PKR).
 */
export const createSalaryPayment = mutation({
  args: {
    teamMemberId: v.id("teamMembers"),
    amount: v.number(),
    salaryMonth: v.string(),
    paidOn: v.number(),
    note: v.optional(v.string()),
    isDuplicateOverride: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!Number.isInteger(args.amount) || args.amount <= 0) {
      throw new Error("amount must be a positive integer (PKR)");
    }

    const member = await ctx.db.get(args.teamMemberId);
    if (!member) throw new Error("Team member not found");

    // Check for existing payment
    const existing = await ctx.db
      .query("salaryPayments")
      .withIndex("by_member_month", (q) =>
        q
          .eq("teamMemberId", args.teamMemberId)
          .eq("salaryMonth", args.salaryMonth)
      )
      .first();

    if (existing && !args.isDuplicateOverride) {
      throw new Error("already_paid");
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    // Build note: append duplicate marker if override
    let finalNote = args.note;
    if (args.isDuplicateOverride) {
      finalNote = args.note
        ? `${args.note} [duplicate override]`
        : "duplicate override";
    }

    const id = await ctx.db.insert("salaryPayments", {
      teamMemberId: args.teamMemberId,
      amount: args.amount,
      salaryMonth: args.salaryMonth,
      paidOn: args.paidOn,
      note: finalNote,
      isDuplicateOverride: args.isDuplicateOverride,
    });

    await logAuditEvent(ctx, {
      tableName: "salaryPayments",
      recordId: id,
      action: "create",
      userId,
      newValue: JSON.stringify({
        teamMemberId: args.teamMemberId,
        amount: args.amount,
        salaryMonth: args.salaryMonth,
        paidOn: args.paidOn,
        note: finalNote,
        isDuplicateOverride: args.isDuplicateOverride,
      }),
    });

    return id;
  },
});

/** Delete a salary payment record. */
export const deleteSalaryPayment = mutation({
  args: { id: v.id("salaryPayments") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Salary payment not found");

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await ctx.db.delete(args.id);

    await logAuditEvent(ctx, {
      tableName: "salaryPayments",
      recordId: args.id,
      action: "delete",
      userId,
      oldValue: JSON.stringify(existing),
    });
  },
});
