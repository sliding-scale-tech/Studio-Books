"use client";

import { useEffect, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@studio-books/backend/convex/_generated/api";
import { toast } from "sonner";

function fmtAmt(n: number): string {
  return `Rs ${n.toLocaleString("en-PK")}`;
}

function tsToDateInput(ts: number): string {
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function dateInputToTs(str: string): number {
  const parts = str.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  return Date.UTC(y, m - 1, d, 7, 0, 0);
}

const DEFAULT_NISAB = 7500000; // ~silver nisab in PKR

export default function ZakatPage() {
  const settings = useQuery(api.settings.getSettings);
  const updateSettings = useMutation(api.settings.updateSettings);

  const [nisab, setNisab] = useState(String(DEFAULT_NISAB));
  const [hawlDate, setHawlDate] = useState("");
  const [assets, setAssets] = useState("");
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = settings as any;
  const zakatRatePct: number = s?.zakatRatePct ?? 2.5;
  const hawlDays: number = s?.hawlDurationDays ?? 354;

  // Initialize local form state once settings load
  useEffect(() => {
    if (settings && !initialized) {
      setNisab(String(s.zakatNisabPKR ?? DEFAULT_NISAB));
      setHawlDate(s.zakatHawlDate ? tsToDateInput(s.zakatHawlDate as number) : "");
      setAssets(String(s.zakatAssets ?? ""));
      setInitialized(true);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, initialized]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      await updateSettings({
        founderAName: settings.founderAName,
        founderBName: settings.founderBName,
        splitFounderAPct: settings.splitFounderAPct,
        splitFounderBPct: settings.splitFounderBPct,
        splitSadaqahPct: settings.splitSadaqahPct,
        expenseCategories: settings.expenseCategories,
        zakatNisabPKR: nisab ? Number(nisab) : undefined,
        zakatHawlDate: hawlDate ? dateInputToTs(hawlDate) : undefined,
        zakatAssets: assets ? Number(assets) : undefined,
      });
      toast.success("Zakat settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  // ── Computed zakat logic ──────────────────────────────────────────────────
  const nisabNum = Number(nisab) || 0;
  const assetsNum = Number(assets) || 0;
  const hawlTs = hawlDate ? dateInputToTs(hawlDate) : null;

  const hawlPassedMs = hawlDays * 24 * 60 * 60 * 1000;
  const hawlPassed = hawlTs !== null && Date.now() - hawlTs >= hawlPassedMs;
  const aboveNisab = assetsNum >= nisabNum && nisabNum > 0;
  const zakatDue = aboveNisab && hawlPassed ? assetsNum * (zakatRatePct / 100) : 0;

  let statusMessage: React.ReactNode;
  let statusColor = "text-muted-foreground";

  if (!nisab || !hawlDate || !assets) {
    statusMessage = "Enter nisab, hawl date, and zakatable assets above to calculate.";
  } else if (!aboveNisab) {
    statusMessage = "Below Nisab — no zakat due.";
    statusColor = "text-muted-foreground";
  } else if (!hawlPassed) {
    const hawlEndDate = hawlTs ? new Date(hawlTs + hawlPassedMs) : null;
    statusMessage = (
      <>
        Hawl not yet complete.{" "}
        {hawlEndDate && (
          <span className="text-muted-foreground">
            Completes around{" "}
            {hawlEndDate.toLocaleDateString("en-US", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
            .
          </span>
        )}
      </>
    );
    statusColor = "text-amber-600 dark:text-amber-400";
  } else {
    statusMessage = (
      <>
        Zakat Due:{" "}
        <span className="font-bold text-amber-600 dark:text-amber-400">
          {fmtAmt(zakatDue)}
        </span>{" "}
        <span className="text-muted-foreground">({zakatRatePct}% of zakatable assets)</span>
      </>
    );
    statusColor = "text-foreground";
  }

  const isLoading = settings === undefined;

  if (isLoading) {
    return (
      <div className="p-4 max-w-2xl mx-auto space-y-4 animate-pulse">
        <div className="h-8 bg-muted rounded w-40" />
        <div className="h-56 bg-muted rounded-xl" />
        <div className="h-40 bg-muted rounded-xl" />
      </div>
    );
  }

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Zakat Calculator</h1>

      {/* ── Section 1: Settings ─────────────────────────────────────────────── */}
      <form onSubmit={handleSave} className="border border-border rounded-xl p-5 bg-card space-y-4">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Zakat Settings
        </h2>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Nisab Value (PKR)
          </label>
          <input
            type="number"
            value={nisab}
            onChange={(e) => setNisab(e.target.value)}
            placeholder={`e.g. ${DEFAULT_NISAB.toLocaleString("en-PK")}`}
            min={0}
            className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
          <p className="text-xs text-muted-foreground">
            Silver nisab (~612g silver). Update this periodically to reflect current silver prices.
          </p>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Hawl Start Date
          </label>
          <input
            type="date"
            value={hawlDate}
            onChange={(e) => setHawlDate(e.target.value)}
            className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
          <p className="text-xs text-muted-foreground">
            The date your wealth first reached or exceeded nisab (hawl = one lunar year ≈ 354 days).
          </p>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Total Zakatable Assets (PKR)
          </label>
          <input
            type="number"
            value={assets}
            onChange={(e) => setAssets(e.target.value)}
            placeholder="e.g. 10000000"
            min={0}
            className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
          <p className="text-xs text-muted-foreground">
            Cash + savings + receivables + tradeable goods. Exclude primary home, tools of trade, personal use items.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:opacity-90 transition-opacity"
        >
          {saving ? "Saving…" : "Save Zakat Settings"}
        </button>
      </form>

      {/* ── Section 2: Calculation ──────────────────────────────────────────── */}
      <div className="border border-border rounded-xl p-5 bg-card space-y-4">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Calculation
        </h2>

        <div className="space-y-2 text-sm font-mono">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Nisab Threshold</span>
            <span className="tabular-nums">{nisabNum > 0 ? fmtAmt(nisabNum) : "—"}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Your Assets</span>
            <span
              className={`tabular-nums font-semibold ${
                aboveNisab
                  ? "text-green-600 dark:text-green-400"
                  : assetsNum > 0
                  ? "text-muted-foreground"
                  : "text-muted-foreground"
              }`}
            >
              {assetsNum > 0 ? fmtAmt(assetsNum) : "—"}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Assets &ge; Nisab?</span>
            <span
              className={
                !assets || !nisab
                  ? "text-muted-foreground"
                  : aboveNisab
                  ? "text-green-600 dark:text-green-400"
                  : "text-destructive"
              }
            >
              {!assets || !nisab ? "—" : aboveNisab ? "Yes" : "No"}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Hawl Complete?</span>
            <span
              className={
                !hawlDate
                  ? "text-muted-foreground"
                  : hawlPassed
                  ? "text-green-600 dark:text-green-400"
                  : "text-amber-600 dark:text-amber-400"
              }
            >
              {!hawlDate ? "—" : hawlPassed ? "Yes" : "Not yet"}
            </span>
          </div>
          {zakatDue > 0 && (
            <>
              <div className="h-px bg-border my-1" />
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Zakat Rate</span>
                <span className="tabular-nums">{zakatRatePct}%</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-bold text-foreground">Zakat Due</span>
                <span className="text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {fmtAmt(zakatDue)}
                </span>
              </div>
            </>
          )}
        </div>

        <div
          className={`rounded-lg px-4 py-3 text-sm border ${
            zakatDue > 0
              ? "bg-amber-50 dark:bg-amber-900/10 border-amber-300 dark:border-amber-700"
              : "bg-muted/40 border-border"
          } ${statusColor}`}
        >
          {statusMessage}
        </div>
      </div>

      {/* ── Section 3: Info ─────────────────────────────────────────────────── */}
      <div className="border border-border rounded-xl p-5 bg-muted/30 space-y-3">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          How Zakat Works
        </h2>
        <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
          <li>
            <strong className="text-foreground">Nisab</strong> — the minimum wealth threshold. If
            your net zakatable assets are below nisab, no zakat is due.
          </li>
          <li>
            <strong className="text-foreground">Hawl</strong> — one full lunar year (~354 days)
            during which your wealth must remain at or above nisab continuously.
          </li>
          <li>
            <strong className="text-foreground">Rate</strong> — {zakatRatePct}% of total zakatable assets is
            due once per hawl year ({hawlDays} days).
          </li>
          <li>
            <strong className="text-foreground">Zakatable assets</strong> include cash, savings,
            gold/silver, receivables, and tradeable inventory. They exclude your primary home,
            personal vehicle, tools of trade, and personal-use items.
          </li>
          <li>
            This calculator uses the silver nisab standard. Consult a scholar for your specific
            situation.
          </li>
        </ul>
      </div>
    </div>
  );
}
