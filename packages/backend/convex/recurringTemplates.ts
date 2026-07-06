import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { logAuditEvent } from "./auditLog";

export const listTemplates = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("recurringTemplates").collect();
  },
});

export const createTemplate = mutation({
  args: {
    category: v.string(),
    description: v.optional(v.string()),
    defaultAmount: v.number(),
  },
  handler: async (ctx, args) => {
    if (args.defaultAmount <= 0) throw new Error("Amount must be greater than 0");
    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";
    const id = await ctx.db.insert("recurringTemplates", {
      category: args.category,
      description: args.description,
      defaultAmount: args.defaultAmount,
      isActive: true,
    });
    await logAuditEvent(ctx, { tableName: "recurringTemplates", recordId: id, action: "create", userId, newValue: JSON.stringify(args) });
    return id;
  },
});

export const updateTemplate = mutation({
  args: {
    id: v.id("recurringTemplates"),
    category: v.optional(v.string()),
    description: v.optional(v.string()),
    defaultAmount: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, { id, ...patch }) => {
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Template not found");
    if (patch.defaultAmount !== undefined && patch.defaultAmount <= 0) throw new Error("Amount must be greater than 0");
    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";
    await ctx.db.patch(id, patch);
    await logAuditEvent(ctx, { tableName: "recurringTemplates", recordId: id, action: "update", userId, oldValue: JSON.stringify(existing), newValue: JSON.stringify(patch) });
  },
});

export const deleteTemplate = mutation({
  args: { id: v.id("recurringTemplates") },
  handler: async (ctx, { id }) => {
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Template not found");
    const drafts = await ctx.db.query("expenseDrafts").withIndex("by_template", (q) => q.eq("templateId", id)).first();
    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";
    if (drafts) {
      await ctx.db.patch(id, { isActive: false });
    } else {
      await ctx.db.delete(id);
    }
    await logAuditEvent(ctx, { tableName: "recurringTemplates", recordId: id, action: "delete", userId, oldValue: JSON.stringify(existing) });
  },
});

export const listDrafts = query({
  args: { month: v.string() },
  handler: async (ctx, { month }) => {
    return await ctx.db.query("expenseDrafts").withIndex("by_month", (q) => q.eq("month", month)).collect();
  },
});

export const generateDraftsForMonth = mutation({
  args: { month: v.string() },
  handler: async (ctx, { month }) => {
    const templates = await ctx.db.query("recurringTemplates").withIndex("by_active", (q) => q.eq("isActive", true)).collect();
    let created = 0;
    for (const tmpl of templates) {
      const existing = await ctx.db.query("expenseDrafts").withIndex("by_template", (q) => q.eq("templateId", tmpl._id)).filter((q) => q.eq(q.field("month"), month)).first();
      if (!existing) {
        await ctx.db.insert("expenseDrafts", {
          templateId: tmpl._id,
          month,
          category: tmpl.category,
          description: tmpl.description,
          suggestedAmount: tmpl.defaultAmount,
          isConfirmed: false,
          createdAt: Date.now(),
        });
        created++;
      }
    }
    return created;
  },
});

export const generateDraftsForMonthInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const KARACHI_OFFSET = 5 * 60 * 60 * 1000;
    const d = new Date(now + KARACHI_OFFSET);
    const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const templates = await ctx.db.query("recurringTemplates").withIndex("by_active", (q) => q.eq("isActive", true)).collect();
    for (const tmpl of templates) {
      const existing = await ctx.db.query("expenseDrafts").withIndex("by_template", (q) => q.eq("templateId", tmpl._id)).filter((q) => q.eq(q.field("month"), month)).first();
      if (!existing) {
        await ctx.db.insert("expenseDrafts", {
          templateId: tmpl._id,
          month,
          category: tmpl.category,
          description: tmpl.description,
          suggestedAmount: tmpl.defaultAmount,
          isConfirmed: false,
          createdAt: Date.now(),
        });
      }
    }
  },
});

export const confirmDraft = mutation({
  args: { draftId: v.id("expenseDrafts"), confirmedAmount: v.number() },
  handler: async (ctx, { draftId, confirmedAmount }) => {
    if (confirmedAmount <= 0) throw new Error("Amount must be greater than 0");
    const draft = await ctx.db.get(draftId);
    if (!draft) throw new Error("Draft not found");
    if (draft.isConfirmed) throw new Error("Draft already confirmed");
    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";
    const [year, mon, day] = [
      Number(draft.month.split("-")[0]),
      Number(draft.month.split("-")[1]),
      1,
    ];
    const spentOn = Date.UTC(year, mon - 1, day, 7, 0, 0);
    const expenseId = await ctx.db.insert("expenses", {
      category: draft.category,
      description: draft.description,
      amount: confirmedAmount,
      spentOn,
      isRecurringTemplate: false,
      isDraft: false,
      recurringTemplateId: draft.templateId,
    });
    await ctx.db.patch(draftId, { isConfirmed: true, confirmedAmount, confirmedAt: Date.now() });
    await logAuditEvent(ctx, { tableName: "expenseDrafts", recordId: draftId, action: "update", userId, newValue: JSON.stringify({ confirmed: true, confirmedAmount }) });
    return expenseId;
  },
});

export const dismissDraft = mutation({
  args: { id: v.id("expenseDrafts") },
  handler: async (ctx, { id }) => {
    const identity = await ctx.auth.getUserIdentity();
    const userId = identity?.subject ?? "anonymous";
    const draft = await ctx.db.get(id);
    await ctx.db.delete(id);
    await logAuditEvent(ctx, { tableName: "expenseDrafts", recordId: id, action: "delete", userId, oldValue: JSON.stringify(draft) });
  },
});
