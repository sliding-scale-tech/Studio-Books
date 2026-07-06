/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auditLog from "../auditLog.js";
import type * as crons from "../crons.js";
import type * as dashboard from "../dashboard.js";
import type * as expenses from "../expenses.js";
import type * as founderWithdrawals from "../founderWithdrawals.js";
import type * as healthCheck from "../healthCheck.js";
import type * as milestones from "../milestones.js";
import type * as privateData from "../privateData.js";
import type * as projects from "../projects.js";
import type * as recurringTemplates from "../recurringTemplates.js";
import type * as sadaqah from "../sadaqah.js";
import type * as salaryPayments from "../salaryPayments.js";
import type * as settings from "../settings.js";
import type * as team from "../team.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auditLog: typeof auditLog;
  crons: typeof crons;
  dashboard: typeof dashboard;
  expenses: typeof expenses;
  founderWithdrawals: typeof founderWithdrawals;
  healthCheck: typeof healthCheck;
  milestones: typeof milestones;
  privateData: typeof privateData;
  projects: typeof projects;
  recurringTemplates: typeof recurringTemplates;
  sadaqah: typeof sadaqah;
  salaryPayments: typeof salaryPayments;
  settings: typeof settings;
  team: typeof team;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
