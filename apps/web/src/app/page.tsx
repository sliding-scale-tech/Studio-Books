"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Moon } from "lucide-react";
import { useMutation, useQuery } from "convex/react";

import { api } from "@studio-books/backend/convex/_generated/api";

/* ── Formatting helpers ──────────────────────────────────────────────── */

function rs(amount: number): string {
  return `Rs ${amount.toLocaleString("en-PK")}`;
}

function formatMonth(yearMonth: string): string {
  const parts = yearMonth.split("-");
  const y = parseInt(parts[0] ?? "0", 10);
  const m = parseInt(parts[1] ?? "0", 10);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/* ── Skeleton ────────────────────────────────────────────────────────── */

function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-xl bg-muted ${className}`} />
  );
}

function LoadingState() {
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <Skeleton className="h-36" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-56" />
      <Skeleton className="h-48" />
      <Skeleton className="h-72" />
    </div>
  );
}

/* ── Dashboard ───────────────────────────────────────────────────────── */

export default function DashboardPage() {
  const summary = useQuery(api.dashboard.getSummary);
  const updateMilestoneStatus = useMutation(api.milestones.updateMilestoneStatus);
  const router = useRouter();

  const currentMonthName = new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  /* Loading */
  if (summary === undefined) return <LoadingState />;

  /* Error / unexpected null */
  if (!summary) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm text-destructive">
          Failed to load dashboard data. Please refresh.
        </p>
      </div>
    );
  }

  const {
    income,
    salariesPaid,
    expensesPaid,
    sadaqahGiven,
    moneyOut,
    cashPosition,
    receivable,
    activeProjectCount,
    teamHeadcount,
    sadaqahPending,
    unpaidMilestones,
    unpaidSalariesThisMonth,
    monthlyLedger,
  } = summary;

  // New fields (typed loosely since backend may be ahead of generated types)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pendingDraftCount: number = (summary as any).pendingDraftCount ?? 0;

  /* Sort milestones: by dueDate asc, nulls last */
  const sortedMilestones = [...unpaidMilestones].sort((a, b) => {
    if (a.dueDate == null && b.dueDate == null) return 0;
    if (a.dueDate == null) return 1;
    if (b.dueDate == null) return -1;
    return a.dueDate - b.dueDate;
  });
  const shownMilestones = sortedMilestones.slice(0, 10);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-8">

      {/* ── Page header ────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold text-foreground">Dashboard</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{currentMonthName} · Studio Books</p>
        </div>
      </div>

      {/* ── Pending Drafts Banner ──────────────────────────────────────── */}
      {pendingDraftCount > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-yellow-300 bg-yellow-50 px-4 py-3">
          <svg width="18" height="18" fill="none" stroke="#B8860B" strokeWidth="2" viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <p className="flex-1 text-[13px] font-medium text-yellow-800">
            {pendingDraftCount} recurring expense draft{pendingDraftCount !== 1 ? "s" : ""} need confirmation this month
          </p>
          <Link
            href="/expenses"
            className="shrink-0 text-[12.5px] font-semibold text-amber-700 hover:underline"
          >
            Review →
          </Link>
        </div>
      )}

      {/* ── Section A — Cashflow Strip ─────────────────────────────── */}
      <div className="grid grid-cols-1 gap-px rounded-xl overflow-hidden border bg-border sm:grid-cols-3">
        {/* Money In */}
        <div className="bg-card px-5 py-[18px]">
          <p className="text-[11px] font-medium uppercase tracking-[0.5px] text-muted-foreground">
            Money In
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-green-600 dark:text-green-400">
            {rs(income)}
          </p>
        </div>

        {/* Money Out */}
        <div className="bg-card px-5 py-[18px]">
          <p className="text-[11px] font-medium uppercase tracking-[0.5px] text-muted-foreground">
            Money Out
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-red-600 dark:text-red-400">
            {rs(moneyOut)}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            salaries {rs(salariesPaid)} · exp {rs(expensesPaid)}
          </p>
        </div>

        {/* Cash Position */}
        <div className="bg-card px-5 py-[18px]">
          <p className="text-[11px] font-medium uppercase tracking-[0.5px] text-muted-foreground">
            Cash Position
          </p>
          <p
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              cashPosition >= 0
                ? "text-foreground"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {rs(cashPosition)}
          </p>
        </div>
      </div>

      {/* ── Section B — KPI Cards ────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* Receivable */}
        <div className="rounded-xl border bg-card p-4">
          <p className="text-[10.5px] font-medium text-muted-foreground">Receivable</p>
          <p className="mt-1.5 text-[18px] font-bold tabular-nums text-foreground">
            {rs(receivable)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">pending + invoiced</p>
        </div>

        {/* Active Projects */}
        <div className="rounded-xl border bg-card p-4">
          <p className="text-[10.5px] font-medium text-muted-foreground">Active Projects</p>
          <p className="mt-1.5 text-[28px] font-bold tabular-nums text-foreground">
            {activeProjectCount}
          </p>
        </div>

        {/* Team Size */}
        <div className="rounded-xl border bg-card p-4">
          <p className="text-[10.5px] font-medium text-muted-foreground">Team Size</p>
          <p className="mt-1.5 text-[28px] font-bold tabular-nums text-foreground">
            {teamHeadcount}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">active</p>
        </div>

        {/* Sadaqah Pending */}
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="flex items-center gap-1.5">
            <Moon className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <p className="text-[10.5px] font-medium text-amber-700 dark:text-amber-400">
              Sadaqah Due
            </p>
          </div>
          <p className="mt-1.5 text-[18px] font-bold tabular-nums text-amber-800 dark:text-amber-300">
            {rs(sadaqahPending)}
          </p>
        </div>
      </div>

      {/* ── Section C — Waiting on Payment ─────────────────────────── */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-semibold">Waiting on Payment</h2>
          {unpaidMilestones.length > 10 && (
            <Link
              href="/projects"
              className="text-xs text-primary hover:underline"
            >
              View all
            </Link>
          )}
        </div>

        {shownMilestones.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No pending payments — all clear!
          </p>
        ) : (
          <ul className="divide-y">
            {shownMilestones.map((m) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const ma = m as any;
              const isOverdue: boolean = ma.isOverdue === true;
              const ds: string | null = ma.dueDateStatus ?? null;
              const daysUntilDue: number | null = ma.daysUntilDue ?? null;
              return (
                <li
                  key={m.id}
                  className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center ${
                    isOverdue ? "bg-red-50 dark:bg-red-950/20" : ds === "due_today" ? "bg-amber-50/50 dark:bg-amber-950/10" : ""
                  }`}
                >
                  {/* Project + milestone info */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {m.projectName}
                      {m.clientName && (
                        <span className="text-muted-foreground">
                          {" "}· {m.clientName}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.title}
                    </p>
                    {m.dueDate !== undefined && (
                      <p className={`text-xs ${isOverdue ? "text-red-500" : ds === "due_today" ? "text-amber-600" : "text-muted-foreground"}`}>
                        Due{" "}
                        {new Date(m.dueDate).toLocaleDateString("en-PK", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    )}
                  </div>

                  {/* Amount + status + date tag */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums text-sm font-medium">
                      {rs(m.amount)}
                    </span>

                    {/* Date status tag */}
                    {ds === "overdue" && (
                      <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[10.5px] font-semibold text-red-700 dark:bg-red-900/40 dark:text-red-300">
                        Overdue{daysUntilDue !== null ? ` ${Math.abs(daysUntilDue)}d` : ""}
                      </span>
                    )}
                    {ds === "due_today" && (
                      <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                        Due today
                      </span>
                    )}
                    {ds === "due_soon" && (
                      <span className="inline-flex items-center rounded-full bg-yellow-100 px-2 py-0.5 text-[10.5px] font-semibold text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300">
                        Due in {daysUntilDue}d
                      </span>
                    )}

                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        m.status === "invoiced"
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {m.status}
                    </span>

                    {m.status === "pending" && (
                      <button
                        onClick={() =>
                          updateMilestoneStatus({ id: m.id, status: "invoiced" })
                        }
                        className="rounded border border-border px-2 py-1 text-xs transition-colors hover:bg-muted"
                      >
                        Mark Invoiced
                      </button>
                    )}

                    <button
                      onClick={() =>
                        updateMilestoneStatus({ id: m.id, status: "paid" })
                      }
                      className="rounded border border-primary px-2 py-1 text-xs text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                    >
                      Mark Paid
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* ── Section D — This Month Salaries ────────────────────────── */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="border-b px-4 py-3">
          <h2 className="text-sm font-semibold">
            This Month —{" "}
            <span className="font-normal text-muted-foreground">
              {currentMonthName}
            </span>
          </h2>
        </div>

        {unpaidSalariesThisMonth.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            All salaries paid for this month!
          </p>
        ) : (
          <ul className="divide-y">
            {unpaidSalariesThisMonth.map((member) => (
              <li
                key={member.id}
                className="flex items-center gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{member.name}</p>
                  {member.role && (
                    <p className="text-xs text-muted-foreground">
                      {member.role}
                    </p>
                  )}
                </div>
                <span className="tabular-nums text-sm font-medium">
                  {rs(member.monthlySalary)}
                </span>
                <button
                  onClick={() =>
                    router.push(`/team?pay=${member.id}`)
                  }
                  className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  Pay Now
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ── Section E — Monthly Ledger ──────────────────────────────── */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="border-b px-4 py-3">
          <h2 className="text-sm font-semibold">Monthly Ledger</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                  Month
                </th>
                <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground">
                  In
                </th>
                <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground">
                  Out
                </th>
                <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground">
                  Net
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {monthlyLedger.map((row) => {
                const out = row.salaries + row.expenses + row.sadaqah;
                return (
                  <tr
                    key={row.month}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="px-4 py-2 text-xs text-muted-foreground">
                      {formatMonth(row.month)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-xs">
                      {rs(row.income)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-xs">
                      {rs(out)}
                    </td>
                    <td
                      className={`px-4 py-2 text-right tabular-nums text-xs font-medium ${
                        row.net >= 0
                          ? "text-green-600 dark:text-green-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {rs(row.net)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
