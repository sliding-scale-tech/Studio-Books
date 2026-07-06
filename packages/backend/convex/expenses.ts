import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

/** UTC+5 offset in milliseconds (Asia/Karachi). */
const KARACHI_OFFSET = 5 * 60 * 60 * 1000;

/**
 * List expenses, optionally filtered to a specific month ("YYYY-MM" in Karachi time).
 * When month is provided the query uses the by_month index for efficiency.
 */
export const listExpenses = query({
  args: {
    month: v.optional(v.string()),
    includeDrafts: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const includeDrafts = args.includeDrafts ?? false;

    if (args.month !== undefined) {
      const parts = args.month.split("-");
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10); // 1-indexed

      const startUTC = Date.UTC(year, month - 1, 1) - KARACHI_OFFSET;
      const endUTC = Date.UTC(year, month, 1) - KARACHI_OFFSET;

      const rows = await ctx.db
        .query("expenses")
        .withIndex("by_month", (q) =>
          q.gte("spentOn", startUTC).lt("spentOn", endUTC)
        )
        .order("desc")
        .collect();

      return includeDrafts ? rows : rows.filter((e) => !e.isDraft);
    }

    const rows = await ctx.db.query("expenses").order("desc").collect();
    return includeDrafts ? rows : rows.filter((e) => !e.isDraft);
  },
});

/** Create an expense. amount must be a positive integer (PKR). */
export const createExpense = mutation({
  args: {
    category: v.string(),
    description: v.optional(v.string()),
    amount: v.number(),
    spentOn: v.number(),
    isRecurringTemplate: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!args.category.trim()) throw new Error("Category is required");
    if (!Number.isInteger(args.amount) || args.amount <= 0) {
      throw new Error("amount must be a positive integer (PKR)");
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const id = await ctx.db.insert("expenses", {
      category: args.category.trim(),
      description: args.description,
      amount: args.amount,
      spentOn: args.spentOn,
      isRecurringTemplate: args.isRecurringTemplate ?? false,
    });

    await logAuditEvent(ctx, {
      tableName: "expenses",
      recordId: id,
      action: "create",
      userId,
      newValue: JSON.stringify({
        category: args.category.trim(),
        description: args.description,
        amount: args.amount,
        spentOn: args.spentOn,
        isRecurringTemplate: args.isRecurringTemplate ?? false,
      }),
    });

    return id;
  },
});

/** Update an expense record. */
export const updateExpense = mutation({
  args: {
    id: v.id("expenses"),
    category: v.optional(v.string()),
    description: v.optional(v.string()),
    amount: v.optional(v.number()),
    spentOn: v.optional(v.number()),
    isRecurringTemplate: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Expense not found");

    if (args.category !== undefined && !args.category.trim()) {
      throw new Error("Category cannot be empty");
    }
    if (args.amount !== undefined) {
      if (!Number.isInteger(args.amount) || args.amount <= 0) {
        throw new Error("amount must be a positive integer (PKR)");
      }
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const patch: Record<string, unknown> = {};
    if (args.category !== undefined) patch.category = args.category.trim();
    if (args.description !== undefined) patch.description = args.description;
    if (args.amount !== undefined) patch.amount = args.amount;
    if (args.spentOn !== undefined) patch.spentOn = args.spentOn;
    if (args.isRecurringTemplate !== undefined)
      patch.isRecurringTemplate = args.isRecurringTemplate;

    await ctx.db.patch(args.id, patch);

    await logAuditEvent(ctx, {
      tableName: "expenses",
      recordId: args.id,
      action: "update",
      userId,
      oldValue: JSON.stringify(existing),
      newValue: JSON.stringify({ ...existing, ...patch }),
    });
  },
});

/** Delete an expense record. */
export const deleteExpense = mutation({
  args: { id: v.id("expenses") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Expense not found");

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await ctx.db.delete(args.id);

    await logAuditEvent(ctx, {
      tableName: "expenses",
      recordId: args.id,
      action: "delete",
      userId,
      oldValue: JSON.stringify(existing),
    });
  },
});
