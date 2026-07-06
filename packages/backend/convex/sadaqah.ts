import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

/** List all sadaqah payments, newest first. */
export const listSadaqahPayments = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("sadaqahPayments")
      .withIndex("by_date")
      .order("desc")
      .collect();
  },
});

/** Record a sadaqah payment. amount must be a positive integer (PKR). */
export const createSadaqahPayment = mutation({
  args: {
    amount: v.number(),
    givenOn: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!Number.isInteger(args.amount) || args.amount <= 0) {
      throw new Error("amount must be a positive integer (PKR)");
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const id = await ctx.db.insert("sadaqahPayments", {
      amount: args.amount,
      givenOn: args.givenOn,
      note: args.note,
    });

    await logAuditEvent(ctx, {
      tableName: "sadaqahPayments",
      recordId: id,
      action: "create",
      userId,
      newValue: JSON.stringify({
        amount: args.amount,
        givenOn: args.givenOn,
        note: args.note,
      }),
    });

    return id;
  },
});

/** Delete a sadaqah payment. */
export const deleteSadaqahPayment = mutation({
  args: { id: v.id("sadaqahPayments") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Sadaqah payment not found");

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    await ctx.db.delete(args.id);

    await logAuditEvent(ctx, {
      tableName: "sadaqahPayments",
      recordId: args.id,
      action: "delete",
      userId,
      oldValue: JSON.stringify(existing),
    });
  },
});
