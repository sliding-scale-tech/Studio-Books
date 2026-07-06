"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@studio-books/backend/convex/_generated/api";
import type { Id } from "@studio-books/backend/convex/_generated/dataModel";
import { toast } from "sonner";
import { ChevronDown, ChevronUp } from "lucide-react";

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

const PKT_OFFSET = 5 * 60 * 60 * 1000;

function tsToYearMonth(ts: number): string {
  const d = new Date(ts + PKT_OFFSET);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function fmtMonthYear(ym: string): string {
  const parts = ym.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
}

function dateInputToTs(str: string): number {
  const parts = str.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  // Store at noon PKT (07:00 UTC) to remain safely within the PKT date
  return Date.UTC(y, m - 1, d, 7, 0, 0);
}

function todayInputValue(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const CATEGORY_COLORS: Record<string, string> = {
  "Team lunch": "bg-orange-100 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400",
  "Internet": "bg-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400",
  "Electricity": "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-400",
  "Rent": "bg-purple-100 text-purple-700 dark:bg-purple-900/20 dark:text-purple-400",
  "Software & tools": "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/20 dark:text-cyan-400",
  "Hardware": "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/20 dark:text-indigo-400",
  "Marketing": "bg-pink-100 text-pink-700 dark:bg-pink-900/20 dark:text-pink-400",
  "Travel": "bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400",
  "Misc": "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

function getCategoryColor(cat: string): string {
  return CATEGORY_COLORS[cat] ?? "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400";
}

export default function ExpensesPage() {
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayInputValue());
  const [adding, setAdding] = useState(false);

  // Recurring templates state
  const [showTemplates, setShowTemplates] = useState(false);
  const [newTmplCategory, setNewTmplCategory] = useState("");
  const [newTmplDesc, setNewTmplDesc] = useState("");
  const [newTmplAmount, setNewTmplAmount] = useState("");
  const [addingTemplate, setAddingTemplate] = useState(false);

  // Draft amounts (editable per draft)
  const [draftAmounts, setDraftAmounts] = useState<Record<string, string>>({});

  const expenses = useQuery(api.expenses.listExpenses, {});
  const settings = useQuery(api.settings.getSettings);
  const createExpense = useMutation(api.expenses.createExpense);
  const deleteExpense = useMutation(api.expenses.deleteExpense);

  // Recurring templates queries/mutations
  const templates = useQuery(api.recurringTemplates.listTemplates, {});
  const createTemplate = useMutation(api.recurringTemplates.createTemplate);
  const updateTemplate = useMutation(api.recurringTemplates.updateTemplate);
  const deleteTemplate = useMutation(api.recurringTemplates.deleteTemplate);

  // Drafts queries/mutations
  const currentMonth = tsToYearMonth(Date.now());
  const drafts = useQuery(api.recurringTemplates.listDrafts, { month: currentMonth });
  const confirmDraft = useMutation(api.recurringTemplates.confirmDraft);
  const dismissDraft = useMutation(api.recurringTemplates.dismissDraft);
  const generateDrafts = useMutation(api.recurringTemplates.generateDraftsForMonth);

  const pendingDrafts = drafts?.filter((d) => !d.isConfirmed) ?? [];

  const categories = settings?.expenseCategories ?? [];
  const effectiveTmplCategory = newTmplCategory || categories[0] || "";

  // Initialize category from first available category
  const effectiveCategory = category || categories[0] || "";

  async function handleAddTemplate(e: React.FormEvent) {
    e.preventDefault();
    const amt = parseInt(newTmplAmount, 10);
    if (!effectiveTmplCategory) {
      toast.error("Please select a category");
      return;
    }
    if (isNaN(amt) || amt <= 0) {
      toast.error("Amount must be a positive number");
      return;
    }
    setAddingTemplate(true);
    try {
      await createTemplate({
        category: effectiveTmplCategory,
        description: newTmplDesc.trim() || undefined,
        defaultAmount: amt,
      });
      toast.success("Template added");
      setNewTmplAmount("");
      setNewTmplDesc("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add template");
    } finally {
      setAddingTemplate(false);
    }
  }

  async function handleToggleTemplate(id: Id<"recurringTemplates">, isActive: boolean) {
    try {
      await updateTemplate({ id, isActive: !isActive });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update template");
    }
  }

  async function handleDeleteTemplate(id: Id<"recurringTemplates">) {
    if (!window.confirm("Delete this recurring template?")) return;
    try {
      await deleteTemplate({ id });
      toast.success("Template deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete template");
    }
  }

  async function handleConfirmDraft(draftId: Id<"expenseDrafts">) {
    const rawAmt = draftAmounts[draftId];
    const amt = rawAmt !== undefined ? parseInt(rawAmt, 10) : NaN;
    if (isNaN(amt) || amt <= 0) {
      toast.error("Enter a valid amount before confirming");
      return;
    }
    try {
      await confirmDraft({ draftId, confirmedAmount: amt });
      toast.success("Draft confirmed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to confirm draft");
    }
  }

  async function handleDismissDraft(id: Id<"expenseDrafts">) {
    try {
      await dismissDraft({ id });
      toast.success("Draft dismissed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to dismiss draft");
    }
  }

  async function handleGenerateDrafts() {
    try {
      await generateDrafts({ month: currentMonth });
      toast.success(`Drafts generated for ${currentMonth}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate drafts");
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const amt = parseInt(amount, 10);
    if (!effectiveCategory) {
      toast.error("Please select a category");
      return;
    }
    if (isNaN(amt) || amt <= 0) {
      toast.error("Amount must be a positive number");
      return;
    }
    setAdding(true);
    try {
      await createExpense({
        category: effectiveCategory,
        description: description.trim() || undefined,
        amount: amt,
        spentOn: dateInputToTs(date),
        isRecurringTemplate: false,
      });
      toast.success("Expense added");
      setAmount("");
      setDescription("");
      setDate(todayInputValue());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add expense");
    } finally {
      setAdding(false);
    }
  }

  async function handleDelete(expId: Id<"expenses">, cat: string) {
    if (!window.confirm(`Delete this ${cat} expense? This cannot be undone.`)) return;
    try {
      await deleteExpense({ id: expId });
      toast.success("Expense deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete expense");
    }
  }

  // ── Group by month (newest first) ───────────────────────────────────────
  type Expense = {
    _id: Id<"expenses">;
    category: string;
    description?: string;
    amount: number;
    spentOn: number;
    isRecurringTemplate: boolean;
  };

  const grouped = new Map<string, Expense[]>();
  for (const exp of (expenses ?? []) as Expense[]) {
    const ym = tsToYearMonth(exp.spentOn);
    if (!grouped.has(ym)) grouped.set(ym, []);
    grouped.get(ym)!.push(exp);
  }
  const sortedMonths = Array.from(grouped.keys()).sort((a, b) => b.localeCompare(a));

  const isLoading = expenses === undefined || settings === undefined;

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-5">
      <h1 className="text-2xl font-bold">Expenses</h1>

      {/* ── Quick Add Form ──────────────────────────────────────────────────── */}
      <form
        onSubmit={handleAdd}
        className="border border-border rounded-lg p-4 bg-card space-y-3"
      >
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Quick Add Expense
        </h2>

        {isLoading ? (
          <div className="h-10 animate-pulse bg-muted rounded" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={effectiveCategory}
                onChange={(e) => setCategory(e.target.value)}
                required
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 min-h-[44px]"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount (Rs) *"
                min={1}
                required
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description (optional)"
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
            <button
              type="submit"
              disabled={adding || !amount || !effectiveCategory}
              className="w-full py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80 transition-colors"
            >
              {adding ? "Adding…" : "Add Expense"}
            </button>
          </>
        )}
      </form>

      {/* ── Recurring Templates ─────────────────────────────────────────────── */}
      <div className="border border-border rounded-lg bg-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTemplates((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide hover:bg-muted/30 transition-colors min-h-[44px]"
        >
          <span>Recurring Templates</span>
          {showTemplates ? (
            <ChevronUp className="h-4 w-4 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0" />
          )}
        </button>

        {showTemplates && (
          <div className="border-t border-border px-4 pb-4 pt-3 space-y-3">
            {/* Template list */}
            {templates === undefined ? (
              <div className="space-y-2">
                {[0, 1].map((i) => (
                  <div key={i} className="h-10 bg-muted rounded animate-pulse" />
                ))}
              </div>
            ) : templates.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-2">
                No recurring templates yet
              </p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                {templates.map((tmpl) => (
                  <div
                    key={tmpl._id}
                    className="flex items-center gap-2 px-3 py-2.5 hover:bg-muted/20"
                  >
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${getCategoryColor(tmpl.category)}`}
                    >
                      {tmpl.category}
                    </span>
                    {tmpl.description && (
                      <span className="text-sm text-muted-foreground truncate flex-1">
                        {tmpl.description}
                      </span>
                    )}
                    <span className="text-sm font-medium text-foreground tabular-nums whitespace-nowrap ml-auto">
                      {fmtAmt(tmpl.defaultAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleTemplate(tmpl._id as Id<"recurringTemplates">, tmpl.isActive)}
                      className={`text-xs px-2 py-1 rounded-md border min-h-[32px] transition-colors shrink-0 ${
                        tmpl.isActive
                          ? "border-green-500 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20"
                          : "border-border text-muted-foreground hover:bg-muted/30"
                      }`}
                    >
                      {tmpl.isActive ? "Active" : "Inactive"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tmpl._id as Id<"recurringTemplates">)}
                      className="text-xs text-destructive hover:underline min-h-[32px] px-1 shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add template form */}
            <form onSubmit={handleAddTemplate} className="space-y-2 pt-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Add Template
              </p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={effectiveTmplCategory}
                  onChange={(e) => setNewTmplCategory(e.target.value)}
                  required
                  className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 min-h-[44px]"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={newTmplAmount}
                  onChange={(e) => setNewTmplAmount(e.target.value)}
                  placeholder="Default amount (Rs) *"
                  min={1}
                  required
                  className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                />
              </div>
              <input
                value={newTmplDesc}
                onChange={(e) => setNewTmplDesc(e.target.value)}
                placeholder="Description (optional)"
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <button
                type="submit"
                disabled={addingTemplate || !newTmplAmount || !effectiveTmplCategory}
                className="w-full py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80 transition-colors"
              >
                {addingTemplate ? "Saving…" : "Save Template"}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* ── Pending Drafts ───────────────────────────────────────────────────── */}
      {pendingDrafts.length > 0 && (
        <div className="border border-amber-300 dark:border-amber-700 rounded-lg bg-amber-50 dark:bg-amber-900/10 overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-amber-200 dark:border-amber-700">
            <h2 className="text-sm font-semibold text-amber-800 dark:text-amber-300">
              Pending Recurring Expenses — {currentMonth}
            </h2>
            <button
              type="button"
              onClick={handleGenerateDrafts}
              className="text-xs px-3 py-1.5 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-600 rounded-md hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-colors min-h-[36px] shrink-0"
            >
              Generate Drafts
            </button>
          </div>
          <div className="divide-y divide-amber-200 dark:divide-amber-800">
            {pendingDrafts.map((draft) => {
              const draftKey = draft._id as string;
              const displayAmt =
                draftAmounts[draftKey] !== undefined
                  ? draftAmounts[draftKey]
                  : String(draft.suggestedAmount ?? "");
              return (
                <div
                  key={draft._id}
                  className="flex flex-wrap items-center gap-2 px-4 py-3"
                >
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${getCategoryColor(draft.category)}`}
                  >
                    {draft.category}
                  </span>
                  <input
                    type="number"
                    value={displayAmt}
                    onChange={(e) =>
                      setDraftAmounts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                    }
                    min={1}
                    placeholder="Amount (Rs)"
                    className="w-36 border border-border rounded-md px-3 py-1.5 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                  />
                  <button
                    type="button"
                    onClick={() => handleConfirmDraft(draft._id as Id<"expenseDrafts">)}
                    className="text-sm px-3 py-1.5 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors min-h-[44px] shrink-0"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDismissDraft(draft._id as Id<"expenseDrafts">)}
                    className="text-sm px-3 py-1.5 border border-border text-muted-foreground rounded-md hover:bg-muted/30 transition-colors min-h-[44px] shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Month-Grouped List ───────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-2">
              <div className="h-6 bg-muted rounded w-40 animate-pulse" />
              {[0, 1, 2].map((j) => (
                <div key={j} className="h-12 bg-muted rounded animate-pulse" />
              ))}
            </div>
          ))}
        </div>
      ) : sortedMonths.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          No expenses yet — add your first one above
        </div>
      ) : (
        <div className="space-y-6">
          {sortedMonths.map((ym) => {
            const monthExpenses = grouped.get(ym) ?? [];
            const monthTotal = monthExpenses.reduce((s, e) => s + e.amount, 0);

            // Per-category subtotals
            const catTotals = new Map<string, number>();
            for (const exp of monthExpenses) {
              catTotals.set(exp.category, (catTotals.get(exp.category) ?? 0) + exp.amount);
            }

            return (
              <div key={ym} className="space-y-2">
                {/* Month header */}
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-foreground">
                    {fmtMonthYear(ym)}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                      — {fmtAmt(monthTotal)} total
                    </span>
                  </h3>
                </div>

                {/* Category badges */}
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(catTotals.entries()).map(([cat, total]) => (
                    <span
                      key={cat}
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${getCategoryColor(cat)}`}
                    >
                      {cat}: {fmtAmt(total)}
                    </span>
                  ))}
                </div>

                {/* Expense rows */}
                <div className="border border-border rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <tbody className="divide-y divide-border">
                        {monthExpenses.map((exp) => (
                          <tr key={exp._id} className="hover:bg-muted/30">
                            <td className="px-3 py-2.5">
                              <span
                                className={`text-xs px-2 py-0.5 rounded-full font-medium ${getCategoryColor(exp.category)}`}
                              >
                                {exp.category}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground max-w-xs">
                              {exp.description || <span className="text-muted-foreground/50">—</span>}
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap text-xs">
                              {fmtDate(exp.spentOn)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-medium text-foreground tabular-nums whitespace-nowrap">
                              {fmtAmt(exp.amount)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                onClick={() => handleDelete(exp._id, exp.category)}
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
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
