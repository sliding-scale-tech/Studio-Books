import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

export const listWithdrawals = query({
  args: {
    founderKey: v.optional(v.union(v.literal("a"), v.literal("b"))),
  },
  handler: async (ctx, { founderKey }) => {
    if (founderKey) {
      return await ctx.db
        .query("founderWithdrawals")
        .withIndex("by_founder", (q) => q.eq("founderKey", founderKey))
        .order("desc")
        .collect();
    }
    return await ctx.db.query("founderWithdrawals").withIndex("by_date").order("desc").collect();
  },
});

export const getWithdrawalSummary = query({
  args: {},
  handler: async (ctx) => {
    const [withdrawals, allMilestones, allSalaries, allExpenses, settingsRow] = await Promise.all([
      ctx.db.query("founderWithdrawals").collect(),
      ctx.db.query("milestones").collect(),
      ctx.db.query("salaryPayments").collect(),
      ctx.db.query("expenses").collect(),
      ctx.db.query("settings").filter((q) => q.eq(q.field("key"), "main")).first(),
    ]);

    const income = allMilestones
      .filter((m) => m.status === "paid")
      .reduce((s, m) => {
        const pkrAmount = m.currency === "USD" && m.exchangeRatePKR
          ? m.amount * m.exchangeRatePKR
          : m.amount;
        return s + pkrAmount;
      }, 0);

    const salariesPaid = allSalaries.reduce((s, p) => s + p.amount, 0);
    const expensesPaid = allExpenses
      .filter((e) => !e.isDraft)
      .reduce((s, e) => s + e.amount, 0);
    const allSadaqah = await ctx.db.query("sadaqahPayments").collect();
    const sadaqahGiven = allSadaqah.reduce((s, p) => s + p.amount, 0);
    const sadaqahInProfit = settingsRow?.sadaqahDeductedFromProfit ?? false;
    const profit = Math.max(
      sadaqahInProfit
        ? income - salariesPaid - expensesPaid - sadaqahGiven
        : income - salariesPaid - expensesPaid,
      0
    );

    const splitA = settingsRow?.splitFounderAPct ?? 48.75;
    const splitB = settingsRow?.splitFounderBPct ?? 48.75;

    const founderAShare = profit * (splitA / 100);
    const founderBShare = profit * (splitB / 100);

    const founderAWithdrawn = withdrawals
      .filter((w) => w.founderKey === "a")
      .reduce((s, w) => s + w.amount, 0);
    const founderBWithdrawn = withdrawals
      .filter((w) => w.founderKey === "b")
      .reduce((s, w) => s + w.amount, 0);

    return {
      founderA: {
        share: founderAShare,
        withdrawn: founderAWithdrawn,
        remaining: Math.max(founderAShare - founderAWithdrawn, 0),
      },
      founderB: {
        share: founderBShare,
        withdrawn: founderBWithdrawn,
        remaining: Math.max(founderBShare - founderBWithdrawn, 0),
      },
    };
  },
});

export const createWithdrawal = mutation({
  args: {
    founderKey: v.union(v.literal("a"), v.literal("b")),
    amount: v.number(),
    withdrawnOn: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.amount <= 0) throw new Error("Amount must be greater than 0");
    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";
    const id = await ctx.db.insert("founderWithdrawals", args);
    await logAuditEvent(ctx, { tableName: "founderWithdrawals", recordId: id, action: "create", userId, newValue: JSON.stringify(args) });
    return id;
  },
});

export const deleteWithdrawal = mutation({
  args: { id: v.id("founderWithdrawals") },
  handler: async (ctx, { id }) => {
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Withdrawal not found");
    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";
    await ctx.db.delete(id);
    await logAuditEvent(ctx, { tableName: "founderWithdrawals", recordId: id, action: "delete", userId, oldValue: JSON.stringify(existing) });
  },
});
