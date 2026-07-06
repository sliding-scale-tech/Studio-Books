"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { useAuth } from "@clerk/nextjs";
import { api } from "@studio-books/backend/convex/_generated/api";
import type { Id } from "@studio-books/backend/convex/_generated/dataModel";
import { toast } from "sonner";

function fmtAmt(n: number): string {
  return `Rs ${n.toLocaleString("en-PK")}`;
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function dateInputToTs(str: string): number {
  const parts = str.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  return Date.UTC(y, m - 1, d, 7, 0, 0);
}

function todayInputValue(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ProfitPage() {
  const [showSadaqahForm, setShowSadaqahForm] = useState(false);
  const [sadaqahAmount, setSadaqahAmount] = useState("");
  const [sadaqahDate, setSadaqahDate] = useState(todayInputValue());
  const [sadaqahNote, setSadaqahNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { isSignedIn, isLoaded } = useAuth();
  const summary = useQuery(api.dashboard.getSummary);
  const sadaqahPayments = useQuery(api.sadaqah.listSadaqahPayments);
  const settings = useQuery(api.settings.getSettings);
  const withdrawalSummary = useQuery(api.founderWithdrawals.getWithdrawalSummary);
  const myFounderKey = useQuery(api.settings.getMyFounderKey, isLoaded && isSignedIn ? {} : "skip");

  const createSadaqahPayment = useMutation(api.sadaqah.createSadaqahPayment);
  const deleteSadaqahPayment = useMutation(api.sadaqah.deleteSadaqahPayment);

  async function handleSadaqahSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amt = parseInt(sadaqahAmount, 10);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Amount must be a positive number");
      return;
    }
    setSubmitting(true);
    try {
      await createSadaqahPayment({
        amount: amt,
        givenOn: dateInputToTs(sadaqahDate),
        note: sadaqahNote.trim() || undefined,
      });
      toast.success("Sadaqah payment recorded");
      setSadaqahAmount("");
      setSadaqahDate(todayInputValue());
      setSadaqahNote("");
      setShowSadaqahForm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record payment");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteSadaqah(id: Id<"sadaqahPayments">) {
    if (!window.confirm("Delete this sadaqah payment record? This cannot be undone.")) return;
    try {
      await deleteSadaqahPayment({ id });
      toast.success("Payment deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete payment");
    }
  }

  const isLoading =
    summary === undefined ||
    settings === undefined ||
    sadaqahPayments === undefined ||
    withdrawalSummary === undefined;

  if (isLoading) {
    return (
      <div className="p-4 max-w-2xl mx-auto space-y-4 animate-pulse">
        <div className="h-8 bg-muted rounded w-48" />
        <div className="h-40 bg-muted rounded-xl" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-32 bg-muted rounded-xl" />)}
        </div>
        <div className="h-40 bg-muted rounded-xl" />
      </div>
    );
  }

  const founderAName = settings.founderAName || "Founder A";
  const founderBName = settings.founderBName || "Founder B";
  const splitA = settings.splitFounderAPct;
  const splitB = settings.splitFounderBPct;
  const splitSadaqah = settings.splitSadaqahPct;

  const { income, salariesPaid, expensesPaid, profit, sadaqahDue, sadaqahPending } = summary;
  const sadaqahGiven = summary.sadaqahGiven;
  const totalExpenses = salariesPaid + expensesPaid;

  const wdA = withdrawalSummary.founderA;
  const wdB = withdrawalSummary.founderB;

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Profit Split & Sadaqah</h1>

      {/* ── Section A: Profit Overview ──────────────────────────────────────── */}
      <div className="border border-border rounded-xl p-5 bg-card space-y-3">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Profit Overview
        </h2>
        <div className="space-y-2 font-mono text-sm">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Total Income</span>
            <span className="text-foreground font-semibold tabular-nums">{fmtAmt(income)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Total Expenses</span>
            <span className="text-foreground tabular-nums">− {fmtAmt(totalExpenses)}</span>
          </div>
          <div className="h-px bg-border my-1" />
          <div className="flex justify-between items-center">
            <span className="text-foreground font-bold">Profit</span>
            <span
              className={`text-lg font-bold tabular-nums ${
                profit >= 0 ? "text-green-600 dark:text-green-400" : "text-destructive"
              }`}
            >
              {fmtAmt(profit)}
            </span>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Expenses include salaries ({fmtAmt(salariesPaid)}) + direct expenses ({fmtAmt(expensesPaid)})
        </p>
      </div>

      {/* ── Section B: Split Cards ──────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Founder A */}
        <div className={`rounded-xl p-4 bg-card space-y-2 ${myFounderKey === "a" ? "border-2 border-primary" : "border border-border"}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide truncate">
              {founderAName}
            </p>
            {myFounderKey === "a" && (
              <span className="shrink-0 text-[10px] font-bold bg-primary/10 text-primary rounded px-1.5 py-0.5">You</span>
            )}
          </div>
          <p className="text-2xl font-bold text-foreground">{splitA}%</p>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Share</span>
              <span className="font-medium text-green-600 dark:text-green-400 tabular-nums">
                {fmtAmt(wdA.share)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Withdrawn</span>
              <span className="font-medium text-blue-600 dark:text-blue-400 tabular-nums">
                {fmtAmt(wdA.withdrawn)}
              </span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex justify-between">
              <span className="text-muted-foreground">Remaining</span>
              <span
                className={`font-bold tabular-nums ${
                  wdA.remaining > 0
                    ? "text-green-600 dark:text-green-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                {fmtAmt(wdA.remaining)}
              </span>
            </div>
          </div>
        </div>

        {/* Founder B */}
        <div className={`rounded-xl p-4 bg-card space-y-2 ${myFounderKey === "b" ? "border-2 border-primary" : "border border-border"}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide truncate">
              {founderBName}
            </p>
            {myFounderKey === "b" && (
              <span className="shrink-0 text-[10px] font-bold bg-primary/10 text-primary rounded px-1.5 py-0.5">You</span>
            )}
          </div>
          <p className="text-2xl font-bold text-foreground">{splitB}%</p>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Share</span>
              <span className="font-medium text-green-600 dark:text-green-400 tabular-nums">
                {fmtAmt(wdB.share)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Withdrawn</span>
              <span className="font-medium text-blue-600 dark:text-blue-400 tabular-nums">
                {fmtAmt(wdB.withdrawn)}
              </span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex justify-between">
              <span className="text-muted-foreground">Remaining</span>
              <span
                className={`font-bold tabular-nums ${
                  wdB.remaining > 0
                    ? "text-green-600 dark:text-green-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                {fmtAmt(wdB.remaining)}
              </span>
            </div>
          </div>
        </div>

        {/* Sadaqah — Allah */}
        <div className="border-2 border-amber-400/60 rounded-xl p-4 bg-amber-50 dark:bg-amber-900/10 space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="text-lg">☽</span>
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
              Allah (Sadaqah)
            </p>
          </div>
          <p className="text-2xl font-bold text-amber-700 dark:text-amber-400">{splitSadaqah}%</p>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-amber-600 dark:text-amber-500">Due</span>
              <span className="font-medium text-amber-700 dark:text-amber-400 tabular-nums">{fmtAmt(sadaqahDue)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-600 dark:text-amber-500">Given</span>
              <span className="font-medium text-amber-700 dark:text-amber-400 tabular-nums">{fmtAmt(sadaqahGiven)}</span>
            </div>
            <div className="h-px bg-amber-200 dark:bg-amber-800" />
            <div className="flex justify-between">
              <span className="text-amber-600 dark:text-amber-500">Pending</span>
              <span
                className={`font-bold tabular-nums ${
                  sadaqahPending > 0
                    ? "text-red-600 dark:text-red-400"
                    : "text-green-600 dark:text-green-400"
                }`}
              >
                {fmtAmt(sadaqahPending)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Withdrawals link */}
      <div className="flex">
        <Link
          href="/withdrawals"
          className="inline-flex items-center gap-1.5 px-4 py-2 border border-border rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors min-h-[44px]"
        >
          Withdrawals →
        </Link>
      </div>

      {/* ── Section C: Sadaqah Log ──────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Sadaqah Log</h2>
          <button
            onClick={() => setShowSadaqahForm((v) => !v)}
            className="px-3 py-2 bg-amber-600 text-white rounded-lg text-sm font-medium min-h-[44px] hover:bg-amber-700 transition-colors"
          >
            {showSadaqahForm ? "Cancel" : "Record Payment"}
          </button>
        </div>

        {/* Sadaqah form */}
        {showSadaqahForm && (
          <form
            onSubmit={handleSadaqahSubmit}
            className="border border-amber-300 dark:border-amber-700 rounded-xl p-4 bg-amber-50 dark:bg-amber-900/10 space-y-3"
          >
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
              Record Sadaqah Payment
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={sadaqahAmount}
                onChange={(e) => setSadaqahAmount(e.target.value)}
                placeholder="Amount (Rs) *"
                min={1}
                required
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <input
                type="date"
                value={sadaqahDate}
                onChange={(e) => setSadaqahDate(e.target.value)}
                required
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
            </div>
            <input
              value={sadaqahNote}
              onChange={(e) => setSadaqahNote(e.target.value)}
              placeholder="Where did it go? (e.g., Edhi Foundation)"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            <button
              type="submit"
              disabled={submitting || !sadaqahAmount}
              className="w-full py-2 bg-amber-600 text-white rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-amber-700 transition-colors"
            >
              {submitting ? "Recording…" : "Record Payment"}
            </button>
          </form>
        )}

        {/* Sadaqah payments table */}
        {sadaqahPayments.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8 border border-dashed border-border rounded-xl">
            No sadaqah disbursements recorded yet
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground">Date</th>
                  <th className="text-right px-3 py-2 font-medium text-muted-foreground">Amount</th>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground">Note</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sadaqahPayments.map((p) => (
                  <tr key={p._id} className="hover:bg-muted/30">
                    <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">
                      {fmtDate(p.givenOn)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
                      {fmtAmt(p.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground max-w-xs">
                      {p.note ?? <span className="text-muted-foreground/50">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        onClick={() => handleDeleteSadaqah(p._id)}
                        className="text-xs text-destructive hover:underline min-h-[32px] px-1"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
