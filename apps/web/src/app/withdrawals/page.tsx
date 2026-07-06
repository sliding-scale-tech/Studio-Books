"use client";

import { useState } from "react";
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

export default function WithdrawalsPage() {
  const [activeForm, setActiveForm] = useState<"a" | "b" | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayInputValue());
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { isSignedIn, isLoaded } = useAuth();
  const summary = useQuery(api.founderWithdrawals.getWithdrawalSummary);
  const withdrawals = useQuery(api.founderWithdrawals.listWithdrawals, {});
  const settings = useQuery(api.settings.getSettings);
  const myFounderKey = useQuery(api.settings.getMyFounderKey, isLoaded && isSignedIn ? {} : "skip");

  const createWithdrawal = useMutation(api.founderWithdrawals.createWithdrawal);
  const deleteWithdrawal = useMutation(api.founderWithdrawals.deleteWithdrawal);

  const founderAName = settings?.founderAName || "Founder A";
  const founderBName = settings?.founderBName || "Founder B";
  const splitA = settings?.splitFounderAPct ?? 48.75;
  const splitB = settings?.splitFounderBPct ?? 48.75;

  function openForm(key: "a" | "b") {
    setActiveForm(key);
    setAmount("");
    setDate(todayInputValue());
    setNote("");
  }

  function cancelForm() {
    setActiveForm(null);
    setAmount("");
    setDate(todayInputValue());
    setNote("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeForm) return;
    const amt = parseInt(amount, 10);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Amount must be a positive number");
      return;
    }
    setSubmitting(true);
    try {
      await createWithdrawal({
        founderKey: activeForm,
        amount: amt,
        withdrawnOn: dateInputToTs(date),
        note: note.trim() || undefined,
      });
      toast.success("Withdrawal recorded");
      cancelForm();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record withdrawal");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: Id<"founderWithdrawals">) {
    if (!window.confirm("Delete this withdrawal record? This cannot be undone.")) return;
    try {
      await deleteWithdrawal({ id });
      toast.success("Withdrawal deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete withdrawal");
    }
  }

  const isLoading = summary === undefined || withdrawals === undefined || settings === undefined;

  if (isLoading) {
    return (
      <div className="p-4 max-w-2xl mx-auto space-y-4 animate-pulse">
        <div className="h-8 bg-muted rounded w-48" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-40 bg-muted rounded-xl" />
          <div className="h-40 bg-muted rounded-xl" />
        </div>
        <div className="h-48 bg-muted rounded-xl" />
      </div>
    );
  }

  const founderAData = summary.founderA;
  const founderBData = summary.founderB;

  const activeLabel = activeForm === "a" ? founderAName : founderBName;

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Founder Withdrawals</h1>

      {/* ── Summary Cards ────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3">
        {/* Founder A Card */}
        <div className={`rounded-xl p-4 bg-card space-y-2 ${myFounderKey === "a" ? "border-2 border-primary" : "border border-border"}`}>
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide truncate">
              {founderAName}
            </p>
            {myFounderKey === "a" && (
              <span className="shrink-0 text-[10px] font-bold bg-primary/10 text-primary rounded px-1.5 py-0.5">You</span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{splitA}% share</p>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Share</span>
              <span className="font-medium text-green-600 dark:text-green-400 tabular-nums">
                {fmtAmt(founderAData.share)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Withdrawn</span>
              <span className="font-medium text-blue-600 dark:text-blue-400 tabular-nums">
                {fmtAmt(founderAData.withdrawn)}
              </span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex justify-between">
              <span className="text-muted-foreground">Remaining</span>
              <span
                className={`font-bold tabular-nums ${
                  founderAData.remaining > 0
                    ? "text-green-600 dark:text-green-400"
                    : "text-destructive"
                }`}
              >
                {fmtAmt(founderAData.remaining)}
              </span>
            </div>
          </div>
          <button
            onClick={() => openForm("a")}
            className="w-full mt-1 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[40px] hover:opacity-90 transition-opacity"
          >
            Withdraw
          </button>
        </div>

        {/* Founder B Card */}
        <div className={`rounded-xl p-4 bg-card space-y-2 ${myFounderKey === "b" ? "border-2 border-primary" : "border border-border"}`}>
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide truncate">
              {founderBName}
            </p>
            {myFounderKey === "b" && (
              <span className="shrink-0 text-[10px] font-bold bg-primary/10 text-primary rounded px-1.5 py-0.5">You</span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{splitB}% share</p>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Share</span>
              <span className="font-medium text-green-600 dark:text-green-400 tabular-nums">
                {fmtAmt(founderBData.share)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Withdrawn</span>
              <span className="font-medium text-blue-600 dark:text-blue-400 tabular-nums">
                {fmtAmt(founderBData.withdrawn)}
              </span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex justify-between">
              <span className="text-muted-foreground">Remaining</span>
              <span
                className={`font-bold tabular-nums ${
                  founderBData.remaining > 0
                    ? "text-green-600 dark:text-green-400"
                    : "text-destructive"
                }`}
              >
                {fmtAmt(founderBData.remaining)}
              </span>
            </div>
          </div>
          <button
            onClick={() => openForm("b")}
            className="w-full mt-1 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[40px] hover:opacity-90 transition-opacity"
          >
            Withdraw
          </button>
        </div>
      </div>

      {/* ── Withdrawal Form ───────────────────────────────────────────── */}
      {activeForm !== null && (
        <form
          onSubmit={handleSubmit}
          className="border border-border rounded-xl p-4 bg-card space-y-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">
              Record Withdrawal — {activeLabel}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveForm(activeForm === "a" ? "b" : "a")}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors underline"
              >
                Switch to {activeForm === "a" ? founderBName : founderAName}
              </button>
              <button
                type="button"
                onClick={cancelForm}
                className="text-xs text-muted-foreground hover:text-destructive transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (Rs) *"
              min={1}
              required
              className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional)"
            className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
          <button
            type="submit"
            disabled={submitting || !amount}
            className="w-full py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:opacity-90 transition-opacity"
          >
            {submitting ? "Recording…" : "Record Withdrawal"}
          </button>
        </form>
      )}

      {/* ── Withdrawal History ────────────────────────────────────────── */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Withdrawal History</h2>
        {withdrawals.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8 border border-dashed border-border rounded-xl">
            No withdrawals recorded yet
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground">Date</th>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground">Founder</th>
                  <th className="text-right px-3 py-2 font-medium text-muted-foreground">Amount</th>
                  <th className="text-left px-3 py-2 font-medium text-muted-foreground">Note</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {withdrawals.map((w) => (
                  <tr key={w._id} className="hover:bg-muted/30">
                    <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">
                      {fmtDate(w.withdrawnOn)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {w.founderKey === "a" ? founderAName : founderBName}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap">
                      {fmtAmt(w.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground max-w-xs">
                      {w.note ?? <span className="text-muted-foreground/50">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        onClick={() => handleDelete(w._id)}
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
