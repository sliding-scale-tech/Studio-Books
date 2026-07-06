import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  projects: defineTable({
    name: v.string(),
    clientName: v.optional(v.string()),
    status: v.union(
      v.literal("active"),
      v.literal("completed"),
      v.literal("archived")
    ),
    notes: v.optional(v.string()),
    createdAt: v.number(),
  }),

  milestones: defineTable({
    projectId: v.id("projects"),
    title: v.string(),
    amount: v.number(),
    status: v.union(
      v.literal("pending"),
      v.literal("invoiced"),
      v.literal("paid")
    ),
    dueDate: v.optional(v.number()),
    invoicedAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    sortOrder: v.number(),
    currency: v.optional(v.string()),
    exchangeRatePKR: v.optional(v.number()),
  })
    .index("by_project", ["projectId"])
    .index("by_status", ["status"]),

  teamMembers: defineTable({
    name: v.string(),
    role: v.optional(v.string()),
    monthlySalary: v.number(),
    joinedOn: v.optional(v.number()),
    isActive: v.boolean(),
  }),

  salaryPayments: defineTable({
    teamMemberId: v.id("teamMembers"),
    amount: v.number(),
    salaryMonth: v.string(),
    paidOn: v.number(),
    note: v.optional(v.string()),
    isDuplicateOverride: v.optional(v.boolean()),
  })
    .index("by_member", ["teamMemberId"])
    .index("by_month", ["salaryMonth"])
    .index("by_member_month", ["teamMemberId", "salaryMonth"]),

  expenses: defineTable({
    category: v.string(),
    description: v.optional(v.string()),
    amount: v.number(),
    spentOn: v.number(),
    isRecurringTemplate: v.boolean(),
    isDraft: v.optional(v.boolean()),
    recurringTemplateId: v.optional(v.string()),
  }).index("by_month", ["spentOn"]),

  sadaqahPayments: defineTable({
    amount: v.number(),
    givenOn: v.number(),
    note: v.optional(v.string()),
  }).index("by_date", ["givenOn"]),

  settings: defineTable({
    key: v.string(),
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
  }),

  auditLog: defineTable({
    tableName: v.string(),
    recordId: v.string(),
    action: v.union(
      v.literal("create"),
      v.literal("update"),
      v.literal("delete")
    ),
    userId: v.string(),
    oldValue: v.optional(v.string()),
    newValue: v.optional(v.string()),
    timestamp: v.number(),
  })
    .index("by_table", ["tableName"])
    .index("by_timestamp", ["timestamp"]),

  recurringTemplates: defineTable({
    category: v.string(),
    description: v.optional(v.string()),
    defaultAmount: v.number(),
    isActive: v.boolean(),
  }).index("by_active", ["isActive"]),

  founderWithdrawals: defineTable({
    founderKey: v.union(v.literal("a"), v.literal("b")),
    amount: v.number(),
    withdrawnOn: v.number(),
    note: v.optional(v.string()),
  })
    .index("by_founder", ["founderKey"])
    .index("by_date", ["withdrawnOn"]),

  expenseDrafts: defineTable({
    templateId: v.id("recurringTemplates"),
    month: v.string(),
    category: v.string(),
    description: v.optional(v.string()),
    suggestedAmount: v.number(),
    confirmedAmount: v.optional(v.number()),
    isConfirmed: v.boolean(),
    createdAt: v.number(),
    confirmedAt: v.optional(v.number()),
  })
    .index("by_month", ["month"])
    .index("by_template", ["templateId"])
    .index("by_confirmed", ["isConfirmed"]),
});
