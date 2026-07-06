import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// 1st of every month at 01:00 UTC (06:00 Karachi time)
crons.monthly(
  "generate-recurring-expense-drafts",
  { day: 1, hourUTC: 1, minuteUTC: 0 },
  internal.recurringTemplates.generateDraftsForMonthInternal,
  {}
);

export default crons;
