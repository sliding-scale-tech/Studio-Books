"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@studio-books/backend/convex/_generated/api";
import { toast } from "sonner";

function fmtDateTime(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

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

// ── CSV export helpers ────────────────────────────────────────────────────────

function downloadCSV(filename: string, rows: string[][]): void {
  const csv = rows
    .map((row) =>
      row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","),
    )
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function SettingsPage() {
  const settings = useQuery(api.settings.getSettings);
  const updateSettings = useMutation(api.settings.updateSettings);

  // ── Section A state ────────────────────────────────────────────────────────
  const [founderA, setFounderA] = useState("");
  const [founderB, setFounderB] = useState("");
  const [founderAEmail, setFounderAEmail] = useState("");
  const [founderBEmail, setFounderBEmail] = useState("");
  const [splitA, setSplitA] = useState("");
  const [splitB, setSplitB] = useState("");
  const [splitS, setSplitS] = useState("");
  const [savingFounders, setSavingFounders] = useState(false);
  const [splitError, setSplitError] = useState("");

  // ── Section B state ────────────────────────────────────────────────────────
  const [categories, setCategories] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState("");
  const [savingCats, setSavingCats] = useState(false);

  // ── USD Rate state ─────────────────────────────────────────────────────────
  const [usdRateStr, setUsdRateStr] = useState("");
  const [savingUsdRate, setSavingUsdRate] = useState(false);

  // ── Zakat state ────────────────────────────────────────────────────────────
  const [zakatNisabStr, setZakatNisabStr] = useState("");
  const [zakatHawlDateStr, setZakatHawlDateStr] = useState("");
  const [zakatAssetsStr, setZakatAssetsStr] = useState("");
  const [savingZakat, setSavingZakat] = useState(false);

  // ── Formula state ──────────────────────────────────────────────────────────
  const [zakatRateStr, setZakatRateStr] = useState("2.5");
  const [hawlDaysStr, setHawlDaysStr] = useState("354");
  const [sadaqahDeducted, setSadaqahDeducted] = useState(false);
  const [savingFormulas, setSavingFormulas] = useState(false);

  // Initialise from settings
  useEffect(() => {
    if (settings) {
      setFounderA(settings.founderAName);
      setFounderB(settings.founderBName);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sAny = settings as any;
      if (sAny.founderAEmail) setFounderAEmail(sAny.founderAEmail);
      if (sAny.founderBEmail) setFounderBEmail(sAny.founderBEmail);
      setSplitA(String(settings.splitFounderAPct));
      setSplitB(String(settings.splitFounderBPct));
      setSplitS(String(settings.splitSadaqahPct));
      setCategories(settings.expenseCategories);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = settings as any;
      if (s.usdRatePKR != null) setUsdRateStr(String(s.usdRatePKR));
      if (s.zakatNisabPKR != null) setZakatNisabStr(String(s.zakatNisabPKR));
      if (s.zakatHawlDate != null) setZakatHawlDateStr(tsToDateInput(s.zakatHawlDate as number));
      if (s.zakatAssets != null) setZakatAssetsStr(String(s.zakatAssets));
      if (s.zakatRatePct != null) setZakatRateStr(String(s.zakatRatePct));
      if (s.hawlDurationDays != null) setHawlDaysStr(String(s.hawlDurationDays));
      if (s.sadaqahDeductedFromProfit != null) setSadaqahDeducted(Boolean(s.sadaqahDeductedFromProfit));
    }
  }, [settings]);

  // ── Audit log ─────────────────────────────────────────────────────────────
  const { results: auditEntries, status: auditStatus, loadMore } = usePaginatedQuery(
    api.auditLog.listAuditLog,
    {},
    { initialNumItems: 50 },
  );

  // ── Export data queries ────────────────────────────────────────────────────
  const allProjects = useQuery(api.projects.listProjects, {});
  const allExpenses = useQuery(api.expenses.listExpenses, {});
  const allPayments = useQuery(api.salaryPayments.listSalaryPayments, {});
  const allMembers = useQuery(api.team.listTeamMembers, { includeInactive: true });

  // ── Helper: base args for updateSettings ──────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function baseArgs(): Record<string, any> {
    if (!settings) return {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = settings as any;
    return {
      founderAName: settings.founderAName,
      founderBName: settings.founderBName,
      splitFounderAPct: settings.splitFounderAPct,
      splitFounderBPct: settings.splitFounderBPct,
      splitSadaqahPct: settings.splitSadaqahPct,
      expenseCategories: categories,
      ...(s.usdRatePKR != null ? { usdRatePKR: s.usdRatePKR } : {}),
      ...(s.zakatNisabPKR != null ? { zakatNisabPKR: s.zakatNisabPKR } : {}),
      ...(s.zakatHawlDate != null ? { zakatHawlDate: s.zakatHawlDate } : {}),
      ...(s.zakatAssets != null ? { zakatAssets: s.zakatAssets } : {}),
      ...(s.founderAEmail ? { founderAEmail: s.founderAEmail } : {}),
      ...(s.founderBEmail ? { founderBEmail: s.founderBEmail } : {}),
    };
  }

  // ── Handlers ───────────────────────────────────────────────────────────────
  function validateSplit(): boolean {
    const a = parseFloat(splitA);
    const b = parseFloat(splitB);
    const s = parseFloat(splitS);
    if (isNaN(a) || isNaN(b) || isNaN(s)) {
      setSplitError("All percentages must be valid numbers");
      return false;
    }
    if (Math.abs(a + b + s - 100) > 0.01) {
      setSplitError(`Percentages must sum to 100 (currently ${(a + b + s).toFixed(2)})`);
      return false;
    }
    setSplitError("");
    return true;
  }

  async function handleSaveFounders(e: React.FormEvent) {
    e.preventDefault();
    if (!validateSplit()) return;
    setSavingFounders(true);
    try {
      await (updateSettings as any)({
        ...baseArgs(),
        founderAName: founderA.trim(),
        founderBName: founderB.trim(),
        splitFounderAPct: parseFloat(splitA),
        splitFounderBPct: parseFloat(splitB),
        splitSadaqahPct: parseFloat(splitS),
        ...(founderAEmail.trim() ? { founderAEmail: founderAEmail.trim() } : {}),
        ...(founderBEmail.trim() ? { founderBEmail: founderBEmail.trim() } : {}),
      });
      toast.success("Settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSavingFounders(false);
    }
  }

  function addCategory() {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (categories.includes(trimmed)) {
      toast.error("Category already exists");
      return;
    }
    setCategories((prev) => [...prev, trimmed]);
    setNewCategory("");
  }

  function removeCategory(cat: string) {
    setCategories((prev) => prev.filter((c) => c !== cat));
  }

  async function handleSaveCategories() {
    if (categories.length === 0) {
      toast.error("At least one expense category is required");
      return;
    }
    if (!settings) return;
    setSavingCats(true);
    try {
      await (updateSettings as any)({
        ...baseArgs(),
        expenseCategories: categories,
      });
      toast.success("Categories saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save categories");
    } finally {
      setSavingCats(false);
    }
  }

  async function handleSaveUsdRate() {
    if (!settings) return;
    const rate = parseFloat(usdRateStr);
    if (isNaN(rate) || rate <= 0) {
      toast.error("Enter a valid positive exchange rate");
      return;
    }
    setSavingUsdRate(true);
    try {
      await (updateSettings as any)({
        ...baseArgs(),
        usdRatePKR: rate,
      });
      toast.success("USD rate saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save USD rate");
    } finally {
      setSavingUsdRate(false);
    }
  }

  async function handleSaveZakat() {
    if (!settings) return;
    setSavingZakat(true);
    try {
      await (updateSettings as any)({
        ...baseArgs(),
        ...(zakatNisabStr ? { zakatNisabPKR: parseFloat(zakatNisabStr) } : {}),
        ...(zakatHawlDateStr ? { zakatHawlDate: dateInputToTs(zakatHawlDateStr) } : {}),
        ...(zakatAssetsStr ? { zakatAssets: parseFloat(zakatAssetsStr) } : {}),
      });
      toast.success("Zakat settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save Zakat settings");
    } finally {
      setSavingZakat(false);
    }
  }

  async function handleSaveFormulas() {
    if (!settings) return;
    const rate = parseFloat(zakatRateStr);
    const days = parseInt(hawlDaysStr, 10);
    if (isNaN(rate) || rate <= 0 || rate > 100) {
      toast.error("Zakat rate must be between 0 and 100");
      return;
    }
    if (isNaN(days) || days <= 0) {
      toast.error("Hawl duration must be a positive number");
      return;
    }
    setSavingFormulas(true);
    try {
      await (updateSettings as any)({
        ...baseArgs(),
        zakatRatePct: rate,
        hawlDurationDays: days,
        sadaqahDeductedFromProfit: sadaqahDeducted,
      });
      toast.success("Formulas saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save formulas");
    } finally {
      setSavingFormulas(false);
    }
  }

  // ── Export functions ───────────────────────────────────────────────────────
  function exportProjectsCSV() {
    if (!allProjects) { toast.error("Projects not loaded yet"); return; }
    const rows: string[][] = [["ID", "Name", "Client", "Status", "Created At"]];
    for (const p of allProjects) {
      rows.push([
        p._id,
        p.name,
        p.clientName ?? "",
        p.status,
        new Date(p.createdAt).toISOString(),
      ]);
    }
    downloadCSV("studio-books-projects.csv", rows);
    toast.success("Projects CSV downloaded");
  }

  function exportExpensesCSV() {
    if (!allExpenses) { toast.error("Expenses not loaded yet"); return; }
    const rows: string[][] = [["ID", "Category", "Description", "Amount", "Date"]];
    for (const e of allExpenses) {
      rows.push([
        e._id,
        e.category,
        e.description ?? "",
        String(e.amount),
        new Date(e.spentOn).toISOString().split("T")[0],
      ]);
    }
    downloadCSV("studio-books-expenses.csv", rows);
    toast.success("Expenses CSV downloaded");
  }

  function exportSalaryPaymentsCSV() {
    if (!allPayments || !allMembers) { toast.error("Data not loaded yet"); return; }
    const memberMap = new Map(allMembers.map((m) => [m._id, m.name]));
    const rows: string[][] = [["ID", "Member", "Month", "Amount", "Paid On", "Note"]];
    for (const p of allPayments) {
      rows.push([
        p._id,
        memberMap.get(p.teamMemberId) ?? p.teamMemberId,
        p.salaryMonth,
        String(p.amount),
        new Date(p.paidOn).toISOString().split("T")[0],
        p.note ?? "",
      ]);
    }
    downloadCSV("studio-books-salary-payments.csv", rows);
    toast.success("Salary payments CSV downloaded");
  }

  function exportAllJSON() {
    const data = {
      projects: allProjects ?? [],
      expenses: allExpenses ?? [],
      salaryPayments: allPayments ?? [],
      teamMembers: allMembers ?? [],
      settings: settings ?? {},
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "studio-books-all-data.json";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Full data JSON downloaded");
  }

  async function exportToExcel() {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();

    // Expenses sheet
    const expenseRows: (string | number)[][] = [["Date", "Category", "Description", "Amount"]];
    for (const e of allExpenses ?? []) {
      expenseRows.push([
        new Date(e.spentOn).toISOString().split("T")[0],
        e.category,
        e.description ?? "",
        e.amount,
      ]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(expenseRows), "Expenses");

    // Projects sheet
    const projectRows: (string | number)[][] = [["Name", "Client", "Status", "Created"]];
    for (const p of allProjects ?? []) {
      projectRows.push([
        p.name,
        p.clientName ?? "",
        p.status,
        new Date(p.createdAt).toISOString().split("T")[0],
      ]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(projectRows), "Projects");

    // Audit Log sheet
    const auditRows: string[][] = [["Table", "Action", "Timestamp", "User", "OldValue", "NewValue"]];
    for (const entry of auditEntries) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const e = entry as any;
      auditRows.push([
        entry.tableName,
        entry.action,
        fmtDateTime(entry.timestamp),
        entry.userId,
        e.oldValue != null ? JSON.stringify(e.oldValue) : "",
        e.newValue != null ? JSON.stringify(e.newValue) : "",
      ]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(auditRows), "Audit Log");

    XLSX.writeFile(wb, "studio-books-export.xlsx");
    toast.success("Excel workbook downloaded");
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  if (!settings) {
    return (
      <div className="p-4 max-w-2xl mx-auto space-y-4 animate-pulse">
        <div className="h-8 bg-muted rounded w-32" />
        {[0, 1, 2].map((i) => <div key={i} className="h-40 bg-muted rounded-xl" />)}
      </div>
    );
  }

  const splitSum = parseFloat(splitA || "0") + parseFloat(splitB || "0") + parseFloat(splitS || "0");
  const splitOk = Math.abs(splitSum - 100) < 0.01;

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      {/* ── Section A: Founder Names & Split ───────────────────────────────── */}
      <section className="border border-border rounded-xl p-5 bg-card space-y-4">
        <h2 className="text-lg font-semibold">Founder Names & Split</h2>
        <form onSubmit={handleSaveFounders} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Founder A Name</label>
              <input
                required
                value={founderA}
                onChange={(e) => setFounderA(e.target.value)}
                placeholder="e.g. Ahmed"
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <label className="text-xs font-medium text-muted-foreground">Founder A Login Email</label>
              <input
                type="email"
                value={founderAEmail}
                onChange={(e) => setFounderAEmail(e.target.value)}
                placeholder="ahmed@studio.com"
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Founder B Name</label>
              <input
                required
                value={founderB}
                onChange={(e) => setFounderB(e.target.value)}
                placeholder="e.g. Aleem"
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <label className="text-xs font-medium text-muted-foreground">Founder B Login Email</label>
              <input
                type="email"
                value={founderBEmail}
                onChange={(e) => setFounderBEmail(e.target.value)}
                placeholder="bilal@studio.com"
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Profit Split — must sum to 100%{" "}
              <span className={splitOk ? "text-green-600 dark:text-green-400" : "text-destructive"}>
                (currently {splitSum.toFixed(2)}%)
              </span>
            </p>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">{founderA || "Founder A"} %</label>
                <input
                  type="number"
                  step="0.01"
                  value={splitA}
                  onChange={(e) => { setSplitA(e.target.value); setSplitError(""); }}
                  className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">{founderB || "Founder B"} %</label>
                <input
                  type="number"
                  step="0.01"
                  value={splitB}
                  onChange={(e) => { setSplitB(e.target.value); setSplitError(""); }}
                  className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Sadaqah %</label>
                <input
                  type="number"
                  step="0.01"
                  value={splitS}
                  onChange={(e) => { setSplitS(e.target.value); setSplitError(""); }}
                  className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                />
              </div>
            </div>
            {splitError && (
              <p className="text-xs text-destructive">{splitError}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={savingFounders || !splitOk}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80 transition-colors"
          >
            {savingFounders ? "Saving…" : "Save Settings"}
          </button>
        </form>
      </section>

      {/* ── USD Exchange Rate ────────────────────────────────────────────────── */}
      <section className="border border-border rounded-xl p-5 bg-card space-y-4">
        <h2 className="text-lg font-semibold">USD Exchange Rate</h2>
        <div className="flex items-end gap-3">
          <div className="flex-1 space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              USD Exchange Rate (Rs/USD)
            </label>
            <input
              type="number"
              step="0.01"
              min={1}
              value={usdRateStr}
              onChange={(e) => setUsdRateStr(e.target.value)}
              placeholder="e.g. 280"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveUsdRate}
            disabled={savingUsdRate || !usdRateStr}
            className="px-5 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80 transition-colors"
          >
            {savingUsdRate ? "Saving…" : "Save Rate"}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Used to display USD equivalent amounts throughout the app.
        </p>
      </section>

      {/* ── Section B: Formulas ─────────────────────────────────────────────── */}
      <section className="border border-border rounded-xl p-5 bg-card space-y-5">
        <div>
          <h2 className="text-lg font-semibold">Formulas</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Control how profit, shares, and zakat are calculated across the app.
          </p>
        </div>

        {/* Profit formula */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Profit Formula</p>
          <div className="rounded-lg bg-muted/50 px-4 py-3 font-mono text-sm text-foreground">
            Profit = Income − Salaries − Expenses
            {sadaqahDeducted && (
              <span className="text-amber-600 dark:text-amber-400"> − Sadaqah</span>
            )}
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={sadaqahDeducted}
              onChange={(e) => setSadaqahDeducted(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span className="text-sm text-foreground">
              Deduct sadaqah from profit
              <span className="ml-1 text-xs text-muted-foreground">
                (when on, sadaqah is an expense — no separate sadaqah "due" calculation)
              </span>
            </span>
          </label>
        </div>

        <div className="h-px bg-border" />

        {/* Profit split formula */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Profit Split Formula</p>
          <div className="rounded-lg bg-muted/50 px-4 py-3 font-mono text-sm space-y-1">
            <div>
              <span className="text-muted-foreground">{founderA || "Founder A"} Share</span>
              {" = Profit × "}<span className="text-primary">{splitA || "48.75"}%</span>
            </div>
            <div>
              <span className="text-muted-foreground">{founderB || "Founder B"} Share</span>
              {" = Profit × "}<span className="text-primary">{splitB || "48.75"}%</span>
            </div>
            {!sadaqahDeducted && (
              <div>
                <span className="text-muted-foreground">Sadaqah Due</span>
                {" = Profit × "}<span className="text-amber-600 dark:text-amber-400">{splitS || "2.5"}%</span>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Edit percentages in the "Founder Names & Split" section above. Must sum to 100%.
          </p>
        </div>

        <div className="h-px bg-border" />

        {/* Zakat formula */}
        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Zakat Formula</p>
          <div className="rounded-lg bg-muted/50 px-4 py-3 font-mono text-sm space-y-1">
            <div>
              Zakat Due = Zakatable Assets × <span className="text-amber-600 dark:text-amber-400">{zakatRateStr || "2.5"}%</span>
            </div>
            <div className="text-xs text-muted-foreground">
              (only when assets ≥ nisab AND hawl of {hawlDaysStr || "354"} days has passed)
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Zakat Rate (%)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={100}
                value={zakatRateStr}
                onChange={(e) => setZakatRateStr(e.target.value)}
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <p className="text-xs text-muted-foreground">Standard is 2.5%</p>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Hawl Duration (days)</label>
              <input
                type="number"
                min={1}
                value={hawlDaysStr}
                onChange={(e) => setHawlDaysStr(e.target.value)}
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <p className="text-xs text-muted-foreground">Lunar year = 354, Solar = 365</p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveFormulas}
          disabled={savingFormulas}
          className="px-6 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80 transition-colors"
        >
          {savingFormulas ? "Saving…" : "Save Formulas"}
        </button>
      </section>

      {/* ── Section C: Expense Categories ───────────────────────────────────── */}
      <section className="border border-border rounded-xl p-5 bg-card space-y-4">
        <h2 className="text-lg font-semibold">Expense Categories</h2>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <span
              key={cat}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-muted rounded-full text-sm text-foreground"
            >
              {cat}
              <button
                type="button"
                onClick={() => removeCategory(cat)}
                aria-label={`Remove ${cat}`}
                className="text-muted-foreground hover:text-destructive transition-colors text-base leading-none"
              >
                ×
              </button>
            </span>
          ))}
          {categories.length === 0 && (
            <p className="text-sm text-muted-foreground">No categories — add one below</p>
          )}
        </div>

        <div className="flex gap-2">
          <input
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCategory())}
            placeholder="New category name"
            className="flex-1 border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
          <button
            type="button"
            onClick={addCategory}
            disabled={!newCategory.trim()}
            className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-secondary/80"
          >
            Add
          </button>
        </div>

        <button
          type="button"
          onClick={handleSaveCategories}
          disabled={savingCats || categories.length === 0}
          className="px-6 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80 transition-colors"
        >
          {savingCats ? "Saving…" : "Save Categories"}
        </button>
      </section>

      {/* ── Zakat Settings ───────────────────────────────────────────────────── */}
      <section className="border border-border rounded-xl p-5 bg-card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Zakat Settings</h2>
          <Link
            href="/zakat"
            className="text-sm text-primary hover:underline flex items-center min-h-[44px]"
          >
            View Calculator →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Nisab (Rs)</label>
            <input
              type="number"
              min={0}
              step={1}
              value={zakatNisabStr}
              onChange={(e) => setZakatNisabStr(e.target.value)}
              placeholder="e.g. 100000"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Hawl Date</label>
            <input
              type="date"
              value={zakatHawlDateStr}
              onChange={(e) => setZakatHawlDateStr(e.target.value)}
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">Total Assets (Rs)</label>
            <input
              type="number"
              min={0}
              step={1}
              value={zakatAssetsStr}
              onChange={(e) => setZakatAssetsStr(e.target.value)}
              placeholder="e.g. 500000"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveZakat}
          disabled={savingZakat}
          className="px-6 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80 transition-colors"
        >
          {savingZakat ? "Saving…" : "Save Zakat Settings"}
        </button>
      </section>

      {/* ── Section C: Export ────────────────────────────────────────────────── */}
      <section className="border border-border rounded-xl p-5 bg-card space-y-4">
        <h2 className="text-lg font-semibold">Export</h2>
        <p className="text-sm text-muted-foreground">
          Download your studio data as CSV, Excel, or JSON for use in spreadsheet tools.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportToExcel}
            className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium min-h-[44px] hover:bg-green-700 transition-colors"
          >
            Export Excel
          </button>
          <button
            onClick={exportAllJSON}
            className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium min-h-[44px] hover:bg-secondary/80 transition-colors"
          >
            Export All Data (JSON)
          </button>
          <button
            onClick={exportProjectsCSV}
            className="px-4 py-2 bg-muted text-foreground rounded-lg text-sm font-medium min-h-[44px] hover:bg-muted/80 transition-colors"
          >
            Export Projects CSV
          </button>
          <button
            onClick={exportExpensesCSV}
            className="px-4 py-2 bg-muted text-foreground rounded-lg text-sm font-medium min-h-[44px] hover:bg-muted/80 transition-colors"
          >
            Export Expenses CSV
          </button>
          <button
            onClick={exportSalaryPaymentsCSV}
            className="px-4 py-2 bg-muted text-foreground rounded-lg text-sm font-medium min-h-[44px] hover:bg-muted/80 transition-colors"
          >
            Export Salary Payments CSV
          </button>
        </div>
      </section>

      {/* ── Section D: Audit Log ─────────────────────────────────────────────── */}
      <section className="border border-border rounded-xl p-5 bg-card space-y-4">
        <h2 className="text-lg font-semibold">Audit Log</h2>

        {auditStatus === "LoadingFirstPage" ? (
          <div className="space-y-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-8 animate-pulse bg-muted rounded" />
            ))}
          </div>
        ) : auditEntries.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            No audit entries yet
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">
                      Timestamp
                    </th>
                    <th className="text-left px-3 py-2 font-medium text-muted-foreground">Table</th>
                    <th className="text-left px-3 py-2 font-medium text-muted-foreground">Action</th>
                    <th className="text-left px-3 py-2 font-medium text-muted-foreground">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {auditEntries.map((entry) => (
                    <tr key={entry._id} className="hover:bg-muted/30">
                      <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">
                        {fmtDateTime(entry.timestamp)}
                      </td>
                      <td className="px-3 py-2 text-foreground">{entry.tableName}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                            entry.action === "create"
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : entry.action === "delete"
                                ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                          }`}
                        >
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground max-w-[160px] truncate">
                        {entry.userId.length > 20
                          ? `…${entry.userId.slice(-12)}`
                          : entry.userId}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {auditStatus === "CanLoadMore" && (
              <button
                onClick={() => loadMore(50)}
                className="w-full py-2 text-sm text-muted-foreground hover:text-foreground border border-dashed border-border rounded-lg min-h-[44px]"
              >
                Load more
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
