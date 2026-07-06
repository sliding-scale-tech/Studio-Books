import { internalMutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";

/**
 * Shared helper for use inside other mutations.
 * Inserts an audit record directly within the caller's transaction.
 */
export async function logAuditEvent(
  ctx: MutationCtx,
  args: {
    tableName: string;
    recordId: string;
    action: "create" | "update" | "delete";
    userId: string;
    oldValue?: string;
    newValue?: string;
  }
): Promise<void> {
  await ctx.db.insert("auditLog", {
    tableName: args.tableName,
    recordId: args.recordId,
    action: args.action,
    userId: args.userId,
    oldValue: args.oldValue,
    newValue: args.newValue,
    timestamp: Date.now(),
  });
}

/**
 * Internal mutation version — callable from actions or the scheduler.
 * Not exposed to the client.
 */
export const logAction = internalMutation({
  args: {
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
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("auditLog", {
      ...args,
      timestamp: Date.now(),
    });
  },
});

/** Paginated audit log, newest first. */
export const listAuditLog = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("auditLog")
      .withIndex("by_timestamp")
      .order("desc")
      .paginate(args.paginationOpts);
  },
});
