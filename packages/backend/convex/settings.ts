import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

const SETTINGS_KEY = "main";

const DEFAULT_EXPENSE_CATEGORIES = [
  "Team lunch",
  "Internet",
  "Electricity",
  "Rent",
  "Software & tools",
  "Hardware",
  "Marketing",
  "Travel",
  "Misc",
];

const DEFAULT_SETTINGS = {
  key: SETTINGS_KEY,
  founderAName: "",
  founderBName: "",
  splitFounderAPct: 48.75,
  splitFounderBPct: 48.75,
  splitSadaqahPct: 2.5,
  expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
};

/**
 * Return the single settings row. If no row exists yet, return defaults
 * (does NOT insert — use updateSettings to persist).
 */
export const getSettings = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db
      .query("settings")
      .filter((q) => q.eq(q.field("key"), SETTINGS_KEY))
      .first();

    if (!row) return DEFAULT_SETTINGS;
    return row;
  },
});

/**
 * Returns which founder key ("a" | "b") the currently logged-in user is,
 * by matching their Clerk email against founderAEmail / founderBEmail.
 * Returns null if not matched (e.g. before onboarding or email not set).
 */
export const getMyFounderKey = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const email = identity.email?.toLowerCase() ?? "";
    if (!email) return null;

    const row = await ctx.db
      .query("settings")
      .filter((q) => q.eq(q.field("key"), SETTINGS_KEY))
      .first();

    if (!row) return null;

    const aEmail = ((row as any).founderAEmail ?? "").toLowerCase();
    const bEmail = ((row as any).founderBEmail ?? "").toLowerCase();

    if (aEmail && email === aEmail) return "a" as const;
    if (bEmail && email === bEmail) return "b" as const;
    return null;
  },
});

/**
 * Returns true once a settings row exists with non-empty founder names.
 */
export const isOnboardingComplete = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db
      .query("settings")
      .filter((q) => q.eq(q.field("key"), SETTINGS_KEY))
      .first();

    if (!row) return false;
    return row.founderAName.trim().length > 0 && row.founderBName.trim().length > 0;
  },
});

/**
 * Upsert the settings row.
 * Validates that the three split percentages sum to exactly 100 (within ±0.01 tolerance).
 */
export const updateSettings = mutation({
  args: {
    founderAName: v.string(),
    founderBName: v.string(),
    splitFounderAPct: v.number(),
    splitFounderBPct: v.number(),
    splitSadaqahPct: v.number(),
    expenseCategories: v.array(v.string()),
    zakatNisabPKR: v.optional(v.number()),
    zakatHawlDate: v.optional(v.number()),
    zakatAssets: v.optional(v.number()),
    zakatRatePct: v.optional(v.number()),
    hawlDurationDays: v.optional(v.number()),
    defaultCurrency: v.optional(v.string()),
    usdRatePKR: v.optional(v.number()),
    sadaqahDeductedFromProfit: v.optional(v.boolean()),
    founderAEmail: v.optional(v.string()),
    founderBEmail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!args.founderAName.trim()) throw new Error("Founder A name is required");
    if (!args.founderBName.trim()) throw new Error("Founder B name is required");

    const total = args.splitFounderAPct + args.splitFounderBPct + args.splitSadaqahPct;
    if (Math.abs(total - 100) > 0.01) {
      throw new Error(
        `Split percentages must sum to 100. Current sum: ${total.toFixed(4)}`
      );
    }

    if (args.expenseCategories.length === 0) {
      throw new Error("At least one expense category is required");
    }

    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";

    const existing = await ctx.db
      .query("settings")
      .filter((q) => q.eq(q.field("key"), SETTINGS_KEY))
      .first();

    const newData = {
      key: SETTINGS_KEY,
      founderAName: args.founderAName.trim(),
      founderBName: args.founderBName.trim(),
      splitFounderAPct: args.splitFounderAPct,
      splitFounderBPct: args.splitFounderBPct,
      splitSadaqahPct: args.splitSadaqahPct,
      expenseCategories: args.expenseCategories,
      zakatNisabPKR: args.zakatNisabPKR,
      zakatHawlDate: args.zakatHawlDate,
      zakatAssets: args.zakatAssets,
      zakatRatePct: args.zakatRatePct,
      hawlDurationDays: args.hawlDurationDays,
      defaultCurrency: args.defaultCurrency,
      usdRatePKR: args.usdRatePKR,
      sadaqahDeductedFromProfit: args.sadaqahDeductedFromProfit,
      founderAEmail: args.founderAEmail?.toLowerCase().trim(),
      founderBEmail: args.founderBEmail?.toLowerCase().trim(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, newData);

      await logAuditEvent(ctx, {
        tableName: "settings",
        recordId: existing._id,
        action: "update",
        userId,
        oldValue: JSON.stringify(existing),
        newValue: JSON.stringify(newData),
      });

      return existing._id;
    } else {
      const id = await ctx.db.insert("settings", newData);

      await logAuditEvent(ctx, {
        tableName: "settings",
        recordId: id,
        action: "create",
        userId,
        newValue: JSON.stringify(newData),
      });

      return id;
    }
  },
});
