import { query } from "./_generated/server";
import { v } from "convex/values";

/** UTC+5 offset in milliseconds (Asia/Karachi). */
const KARACHI_OFFSET = 5 * 60 * 60 * 1000;

/** Convert a UTC timestamp to a "YYYY-MM" string in Asia/Karachi time. */
function toKarachiMonth(timestamp: number): string {
  const adj = timestamp + KARACHI_OFFSET;
  const d = new Date(adj);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * Subtract n months from a "YYYY-MM" string, returning the result as "YYYY-MM".
 * Uses Date.UTC so year rollovers are handled correctly.
 */
function subtractMonths(yearMonth: string, n: number): string {
  const parts = yearMonth.split("-");
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10); // 1-indexed
  // Date.UTC normalises months below 0 and above 11 automatically
  const d = new Date(Date.UTC(year, month - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Full dashboard summary — all KPIs, warnings, and monthly ledger in one call.
 */
export const getSummary = query({
  args: {},
  handler: async (ctx) => {
    // ── Fetch everything in parallel ───────────────────────────────────────
    const [
      allMilestones,
      allSalaryPayments,
      allExpenses,
      allSadaqah,
      allProjects,
      allTeamMembers,
      settingsRow,
      allWithdrawals,
      pendingDrafts,
    ] = await Promise.all([
      ctx.db.query("milestones").collect(),
      ctx.db.query("salaryPayments").collect(),
      ctx.db.query("expenses").collect(),
      ctx.db.query("sadaqahPayments").collect(),
      ctx.db.query("projects").collect(),
      ctx.db.query("teamMembers").collect(),
      ctx.db
        .query("settings")
        .filter((q) => q.eq(q.field("key"), "main"))
        .first(),
      ctx.db.query("founderWithdrawals").collect(),
      ctx.db
        .query("expenseDrafts")
        .withIndex("by_confirmed", (q) => q.eq("isConfirmed", false))
        .collect(),
    ]);

    function toPKR(m: { amount: number; currency?: string; exchangeRatePKR?: number }) {
      return m.currency === "USD" && m.exchangeRatePKR ? m.amount * m.exchangeRatePKR : m.amount;
    }

    // ── Core financial totals ───────────────────────────────────────────────
    const paidMilestones = allMilestones.filter((m) => m.status === "paid");
    const unpaidMilestonesRaw = allMilestones.filter(
      (m) => m.status === "pending" || m.status === "invoiced"
    );

    const confirmedExpenses = allExpenses.filter((e) => !e.isDraft);

    const income = paidMilestones.reduce((s, m) => s + toPKR(m), 0);
    const receivable = unpaidMilestonesRaw.reduce((s, m) => s + toPKR(m), 0);
    const salariesPaid = allSalaryPayments.reduce((s, p) => s + p.amount, 0);
    const expensesPaid = confirmedExpenses.reduce((s, e) => s + e.amount, 0);
    const sadaqahGiven = allSadaqah.reduce((s, p) => s + p.amount, 0);

    const founderAWithdrawn = allWithdrawals.filter((w) => w.founderKey === "a").reduce((s, w) => s + w.amount, 0);
    const founderBWithdrawn = allWithdrawals.filter((w) => w.founderKey === "b").reduce((s, w) => s + w.amount, 0);
    const pendingDraftCount = pendingDrafts.length;

    const moneyOut = salariesPaid + expensesPaid + sadaqahGiven;
    const cashPosition = income - moneyOut;

    // Profit formula: sadaqahDeductedFromProfit controls whether sadaqah counts as an expense
    const sadaqahInProfit = settingsRow?.sadaqahDeductedFromProfit ?? false;
    const profit = sadaqahInProfit
      ? income - salariesPaid - expensesPaid - sadaqahGiven
      : income - salariesPaid - expensesPaid;

    // ── Split percentages from settings ────────────────────────────────────
    const splitA = settingsRow?.splitFounderAPct ?? 48.75;
    const splitB = settingsRow?.splitFounderBPct ?? 48.75;
    const splitSadaqahPct = settingsRow?.splitSadaqahPct ?? 2.5;

    const posProfit = Math.max(profit, 0);
    const founderAShare = posProfit * (splitA / 100);
    const founderBShare = posProfit * (splitB / 100);
    const sadaqahDue = sadaqahInProfit ? 0 : posProfit * (splitSadaqahPct / 100);
    const sadaqahPending = Math.max(sadaqahDue - sadaqahGiven, 0);

    // ── Counts ─────────────────────────────────────────────────────────────
    const activeProjectCount = allProjects.filter(
      (p) => p.status === "active"
    ).length;
    const activeMembers = allTeamMembers.filter((m) => m.isActive);
    const teamHeadcount = activeMembers.length;

    // ── Unpaid milestones — joined with project name / clientName ──────────
    // Collect unique projectIds so we only fetch each project once
    const projectIdSet = new Set(unpaidMilestonesRaw.map((m) => m.projectId));
    const projectFetches = await Promise.all(
      [...projectIdSet].map((id) => ctx.db.get(id))
    );
    const projectMap = new Map(
      projectFetches
        .filter((p): p is NonNullable<typeof p> => p !== null)
        .map((p) => [p._id, p])
    );

    const now = Date.now();

    function toPKTDayStart(ts: number): number {
      const pkt = ts + 5 * 60 * 60 * 1000;
      const d = new Date(pkt);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 5 * 60 * 60 * 1000;
    }

    const todayStart = toPKTDayStart(now);

    function dueDateStatus(dueDate: number | undefined): {
      isOverdue: boolean;
      dueDateStatus: "overdue" | "due_today" | "due_soon" | "upcoming" | null;
      daysUntilDue: number | null;
    } {
      if (!dueDate) return { isOverdue: false, dueDateStatus: null, daysUntilDue: null };
      const dueStart = toPKTDayStart(dueDate);
      const diffDays = Math.round((dueStart - todayStart) / (24 * 60 * 60 * 1000));
      let status: "overdue" | "due_today" | "due_soon" | "upcoming";
      if (diffDays < 0) status = "overdue";
      else if (diffDays === 0) status = "due_today";
      else if (diffDays <= 3) status = "due_soon";
      else status = "upcoming";
      return { isOverdue: diffDays < 0, dueDateStatus: status, daysUntilDue: diffDays };
    }

    const unpaidMilestones = unpaidMilestonesRaw.map((m) => {
      const proj = projectMap.get(m.projectId);
      const ds = dueDateStatus(m.dueDate);
      return {
        id: m._id,
        projectId: m.projectId,
        projectName: proj?.name ?? "Unknown",
        clientName: proj?.clientName,
        title: m.title,
        amount: toPKR(m),
        currency: m.currency ?? "PKR",
        status: m.status,
        dueDate: m.dueDate,
        isOverdue: ds.isOverdue,
        dueDateStatus: ds.dueDateStatus,
        daysUntilDue: ds.daysUntilDue,
      };
    });

    // ── Unpaid salaries this month ─────────────────────────────────────────
    const currentMonth = toKarachiMonth(now);

    const paymentsThisMonth = await ctx.db
      .query("salaryPayments")
      .withIndex("by_month", (q) => q.eq("salaryMonth", currentMonth))
      .collect();

    const paidMemberIds = new Set(paymentsThisMonth.map((p) => p.teamMemberId));

    const unpaidSalariesThisMonth = activeMembers
      .filter((m) => !paidMemberIds.has(m._id))
      .map((m) => ({
        id: m._id,
        name: m.name,
        role: m.role,
        monthlySalary: m.monthlySalary,
      }));

    // ── Monthly ledger — last 24 months, newest first ─────────────────────
    type LedgerBucket = {
      income: number;
      salaries: number;
      expenses: number;
      sadaqah: number;
    };

    const ledgerMap = new Map<string, LedgerBucket>();

    // Initialise all 24 buckets (i=0 is current month)
    for (let i = 0; i < 24; i++) {
      const key = subtractMonths(currentMonth, i);
      ledgerMap.set(key, { income: 0, salaries: 0, expenses: 0, sadaqah: 0 });
    }

    // Bucket paid milestone income by paidAt
    for (const m of paidMilestones) {
      if (m.paidAt !== undefined) {
        const key = toKarachiMonth(m.paidAt);
        const bucket = ledgerMap.get(key);
        if (bucket) bucket.income += m.amount;
      }
    }

    // Bucket salary payments by paidOn
    for (const p of allSalaryPayments) {
      const key = toKarachiMonth(p.paidOn);
      const bucket = ledgerMap.get(key);
      if (bucket) bucket.salaries += p.amount;
    }

    // Bucket expenses by spentOn (confirmed only)
    for (const e of confirmedExpenses) {
      const key = toKarachiMonth(e.spentOn);
      const bucket = ledgerMap.get(key);
      if (bucket) bucket.expenses += e.amount;
    }

    // Bucket sadaqah by givenOn
    for (const s of allSadaqah) {
      const key = toKarachiMonth(s.givenOn);
      const bucket = ledgerMap.get(key);
      if (bucket) bucket.sadaqah += s.amount;
    }

    // Sort newest first and compute net
    const monthlyLedger = Array.from(ledgerMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, data]) => ({
        month,
        income: data.income,
        salaries: data.salaries,
        expenses: data.expenses,
        sadaqah: data.sadaqah,
        net: data.income - data.salaries - data.expenses - data.sadaqah,
      }));

    // ── Return everything ──────────────────────────────────────────────────
    return {
      income,
      receivable,
      salariesPaid,
      expensesPaid,
      sadaqahGiven,
      moneyOut,
      cashPosition,
      profit,
      founderAShare,
      founderBShare,
      sadaqahDue,
      sadaqahPending,
      activeProjectCount,
      teamHeadcount,
      unpaidMilestones,
      unpaidSalariesThisMonth,
      monthlyLedger,
      founderAWithdrawn,
      founderBWithdrawn,
      pendingDraftCount,
    };
  },
});
