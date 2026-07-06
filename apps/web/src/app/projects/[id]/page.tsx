"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "@studio-books/backend/convex/_generated/api";
import type { Id } from "@studio-books/backend/convex/_generated/dataModel";
import { toast } from "sonner";
import Link from "next/link";
import { Pencil, AlertCircle, FileText } from "lucide-react";

type MilestoneStatus = "pending" | "invoiced" | "paid";
type ProjectStatus = "active" | "completed" | "archived";

const STATUS_PILL: Record<MilestoneStatus, string> = {
  pending: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
  invoiced: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  paid: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
};

function fmtAmt(n: number): string {
  return `Rs ${n.toLocaleString("en-PK")}`;
}

function fmtMilestoneAmt(m: {
  amount: number;
  currency?: string;
  exchangeRatePKR?: number;
}): string {
  if (m.currency === "USD" && m.exchangeRatePKR) {
    const pkr = Math.round(m.amount * m.exchangeRatePKR);
    return `Rs ${pkr.toLocaleString("en-PK")}`;
  }
  return `Rs ${m.amount.toLocaleString("en-PK")}`;
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function DueDateTag({
  status,
  daysUntilDue,
}: {
  status: "overdue" | "due_today" | "due_soon" | "upcoming" | null;
  daysUntilDue: number | null;
}) {
  if (!status || status === "upcoming") return null;
  if (status === "overdue") {
    const d = daysUntilDue !== null ? Math.abs(daysUntilDue) : null;
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full font-semibold bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
        Overdue{d !== null ? ` ${d}d` : ""}
      </span>
    );
  }
  if (status === "due_today") {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
        Due today
      </span>
    );
  }
  if (status === "due_soon") {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full font-semibold bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">
        Due in {daysUntilDue}d
      </span>
    );
  }
  return null;
}

function tsToDateInput(ts: number): string {
  return new Date(ts).toISOString().split("T")[0] ?? "";
}

function dateInputToTs(str: string): number {
  // Store as noon PKT (07:00 UTC) to stay safely within the intended date
  const parts = str.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  return Date.UTC(y, m - 1, d, 7, 0, 0);
}

function undoTarget(milestone: {
  status: MilestoneStatus;
  invoicedAt?: number;
}): MilestoneStatus {
  if (milestone.status === "paid") {
    return milestone.invoicedAt !== undefined ? "invoiced" : "pending";
  }
  return "pending";
}

interface EditState {
  title: string;
  amount: string;
  dueDate: string;
}

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const id = rawId as Id<"projects">;

  const full = useQuery(api.projects.getProject, { id });

  // Mutations
  const updateProject = useMutation(api.projects.updateProject);
  const archiveProject = useMutation(api.projects.archiveProject);
  const deleteProject = useMutation(api.projects.deleteProject);
  const createMilestone = useMutation(api.milestones.createMilestone);
  const updateMilestone = useMutation(api.milestones.updateMilestone);
  const updateMilestoneStatus = useMutation(api.milestones.updateMilestoneStatus);
  const deleteMilestone = useMutation(api.milestones.deleteMilestone);

  // Project name editing
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState("");
  const [clientValue, setClientValue] = useState("");

  // Notes editing
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesValue, setNotesValue] = useState("");

  // Milestone editing
  const [editingMilestoneId, setEditingMilestoneId] = useState<Id<"milestones"> | null>(null);
  const [editState, setEditState] = useState<EditState>({ title: "", amount: "", dueDate: "" });

  // Add milestone form
  const [showAddForm, setShowAddForm] = useState(false);
  const [addTitle, setAddTitle] = useState("");
  const [addAmount, setAddAmount] = useState("");
  const [addDueDate, setAddDueDate] = useState("");
  const [addCurrency, setAddCurrency] = useState<"PKR" | "USD">("PKR");
  const [addExchangeRate, setAddExchangeRate] = useState("");
  const [adding, setAdding] = useState(false);

  // ── Loading / not found ─────────────────────────────────────────────────
  if (full === undefined) {
    return (
      <div className="p-4 max-w-2xl mx-auto space-y-4 animate-pulse">
        <div className="h-8 bg-muted rounded w-32" />
        <div className="h-12 bg-muted rounded" />
        <div className="h-24 bg-muted rounded" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 bg-muted rounded" />
        ))}
      </div>
    );
  }

  if (full === null) {
    return (
      <div className="p-4 max-w-2xl mx-auto text-center py-16">
        <p className="text-muted-foreground mb-4">Project not found.</p>
        <Link href="/projects" className="text-primary underline text-sm">
          Back to Projects
        </Link>
      </div>
    );
  }

  const project = full;
  const milestones = full.milestones ?? [];
  function toPKR(m: { amount: number; currency?: string; exchangeRatePKR?: number }) {
    return m.currency === "USD" && m.exchangeRatePKR ? Math.round(m.amount * m.exchangeRatePKR) : m.amount;
  }
  const totalValue = milestones.reduce((s, m) => s + toPKR(m), 0);
  const received = milestones
    .filter((m) => m.status === "paid")
    .reduce((s, m) => s + toPKR(m), 0);
  const outstanding = totalValue - received;
  const progress = totalValue > 0 ? (received / totalValue) * 100 : 0;
  const maxSortOrder = milestones.length > 0
    ? Math.max(...milestones.map((m) => m.sortOrder))
    : 0;

  // ── Handlers ────────────────────────────────────────────────────────────
  async function handleStatusChange(newStatus: ProjectStatus) {
    try {
      await updateProject({ id, status: newStatus });
      toast.success("Project status updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  function startEditName() {
    setNameValue(project.name);
    setClientValue(project.clientName ?? "");
    setEditingName(true);
  }

  async function saveEditName() {
    try {
      await updateProject({
        id,
        name: nameValue.trim() || project.name,
        clientName: clientValue.trim() || undefined,
      });
      toast.success("Project updated");
      setEditingName(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update");
    }
  }

  function startEditNotes() {
    setNotesValue(project.notes ?? "");
    setEditingNotes(true);
  }

  async function saveNotes() {
    try {
      await updateProject({ id, notes: notesValue });
      toast.success("Notes saved");
      setEditingNotes(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save notes");
    }
  }

  async function handleArchive() {
    if (!window.confirm(`Archive "${project.name}"? It will no longer appear as active.`)) return;
    try {
      await archiveProject({ id });
      toast.success("Project archived");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to archive");
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Permanently delete "${project.name}"? This cannot be undone.`)) return;
    try {
      await deleteProject({ id });
      toast.success("Project deleted");
      router.push("/projects");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete project");
    }
  }

  async function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!addTitle.trim() || !addAmount) return;
    const amt = parseInt(addAmount, 10);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Amount must be a positive number");
      return;
    }
    let exchangeRate: number | undefined = undefined;
    if (addCurrency === "USD") {
      const rate = parseFloat(addExchangeRate);
      if (isNaN(rate) || rate <= 0) {
        toast.error("Please enter a valid exchange rate");
        return;
      }
      exchangeRate = rate;
    }
    setAdding(true);
    try {
      await createMilestone({
        projectId: id,
        title: addTitle.trim(),
        amount: amt,
        dueDate: addDueDate ? dateInputToTs(addDueDate) : undefined,
        sortOrder: maxSortOrder + 1,
        currency: addCurrency === "USD" ? "USD" : undefined,
        exchangeRatePKR: exchangeRate,
      });
      toast.success("Milestone added");
      setAddTitle("");
      setAddAmount("");
      setAddDueDate("");
      setAddCurrency("PKR");
      setAddExchangeRate("");
      setShowAddForm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add milestone");
    } finally {
      setAdding(false);
    }
  }

  function startEditMilestone(m: (typeof milestones)[number]) {
    setEditingMilestoneId(m._id);
    setEditState({
      title: m.title,
      amount: String(m.amount),
      dueDate: m.dueDate ? tsToDateInput(m.dueDate) : "",
    });
  }

  async function saveEditMilestone(mId: Id<"milestones">) {
    const amt = parseInt(editState.amount, 10);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Amount must be a positive number");
      return;
    }
    try {
      await updateMilestone({
        id: mId,
        title: editState.title.trim() || undefined,
        amount: amt,
        dueDate: editState.dueDate ? dateInputToTs(editState.dueDate) : undefined,
      });
      toast.success("Milestone updated");
      setEditingMilestoneId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update milestone");
    }
  }

  async function handleMilestoneStatus(mId: Id<"milestones">, status: MilestoneStatus) {
    try {
      await updateMilestoneStatus({ id: mId, status });
      toast.success(`Marked ${status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  async function handleDeleteMilestone(mId: Id<"milestones">, title: string) {
    if (!window.confirm(`Delete milestone "${title}"? This cannot be undone.`)) return;
    try {
      await deleteMilestone({ id: mId });
      toast.success("Milestone deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete milestone");
    }
  }

  const projectStatusOptions: ProjectStatus[] = ["active", "completed", "archived"];
  const now = Date.now();

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-5">
      {/* Back */}
      <Link
        href="/projects"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        ← Projects
      </Link>

      {/* Project Header */}
      <div className="border border-border rounded-lg p-4 bg-card space-y-3">
        {editingName ? (
          <div className="space-y-2">
            <input
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              placeholder="Project name"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            <input
              value={clientValue}
              onChange={(e) => setClientValue(e.target.value)}
              placeholder="Client name (optional)"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            <div className="flex gap-2">
              <button
                onClick={saveEditName}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] hover:bg-primary/80"
              >
                Save
              </button>
              <button
                onClick={() => setEditingName(false)}
                className="px-4 py-2 bg-muted text-foreground rounded-lg text-sm font-medium min-h-[44px] hover:bg-muted/80"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-foreground truncate">{project.name}</h1>
              {project.clientName && (
                <p className="text-sm text-muted-foreground">{project.clientName}</p>
              )}
            </div>
            <button
              onClick={startEditName}
              className="shrink-0 text-xs px-2 py-1 bg-muted rounded hover:bg-muted/80 min-h-[32px]"
            >
              Edit
            </button>
          </div>
        )}

        {/* Status dropdown */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Status:</span>
          <select
            value={project.status}
            onChange={(e) => handleStatusChange(e.target.value as ProjectStatus)}
            className="border border-border rounded-md px-2 py-1.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 min-h-[36px]"
          >
            {projectStatusOptions.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Notes */}
      <div className="border border-border rounded-lg p-4 bg-card">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Notes
          </h2>
          {!editingNotes && (
            <button
              onClick={startEditNotes}
              className="text-muted-foreground hover:text-foreground p-1 rounded"
              aria-label="Edit notes"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
        </div>
        {editingNotes ? (
          <div className="space-y-2">
            <textarea
              value={notesValue}
              onChange={(e) => setNotesValue(e.target.value)}
              placeholder="Add project notes…"
              rows={4}
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 resize-y"
            />
            <div className="flex gap-2">
              <button
                onClick={saveNotes}
                className="px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-xs font-medium min-h-[36px] hover:bg-primary/80"
              >
                Save
              </button>
              <button
                onClick={() => setEditingNotes(false)}
                className="px-3 py-1.5 bg-muted text-foreground rounded-md text-xs font-medium min-h-[36px] hover:bg-muted/80"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            {project.notes ? (
              <pre className="text-sm text-foreground whitespace-pre-wrap font-sans leading-relaxed">
                {project.notes}
              </pre>
            ) : (
              <p className="text-sm text-muted-foreground italic">No notes</p>
            )}
          </>
        )}
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Total Value", value: fmtAmt(totalValue) },
          { label: "Received", value: fmtAmt(received) },
          { label: "Outstanding", value: fmtAmt(outstanding) },
        ].map((stat) => (
          <div
            key={stat.label}
            className="border border-border rounded-lg p-3 bg-card text-center"
          >
            <p className="text-xs text-muted-foreground mb-1">{stat.label}</p>
            <p className="text-sm font-semibold text-foreground break-all">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Progress Bar */}
      <div>
        <div className="flex justify-between text-xs text-muted-foreground mb-1">
          <span>Progress</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="w-full bg-muted rounded-full h-2.5">
          <div
            className="bg-green-500 h-2.5 rounded-full transition-all duration-300"
            style={{ width: `${Math.min(progress, 100)}%` }}
          />
        </div>
      </div>

      {/* Milestones */}
      <div className="space-y-2">
        <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
          Milestones
        </h2>

        {milestones.length === 0 && (
          <p className="text-sm text-muted-foreground py-4 text-center border border-dashed border-border rounded-lg">
            No milestones yet — add one below
          </p>
        )}

        {milestones.map((m) => {
          const isEditing = editingMilestoneId === m._id;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const ds = (m as any).dueDateStatus as "overdue" | "due_today" | "due_soon" | "upcoming" | null;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const daysUntilDue = (m as any).daysUntilDue as number | null;
          const isOverdue = ds === "overdue";

          if (isEditing) {
            return (
              <div
                key={m._id}
                className="border border-primary/50 rounded-lg p-3 bg-card space-y-2"
              >
                <input
                  value={editState.title}
                  onChange={(e) => setEditState((s) => ({ ...s, title: e.target.value }))}
                  placeholder="Milestone title"
                  className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={editState.amount}
                    onChange={(e) => setEditState((s) => ({ ...s, amount: e.target.value }))}
                    placeholder="Amount"
                    className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                  />
                  <input
                    type="date"
                    value={editState.dueDate}
                    onChange={(e) => setEditState((s) => ({ ...s, dueDate: e.target.value }))}
                    className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => saveEditMilestone(m._id)}
                    className="px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-xs font-medium min-h-[36px] hover:bg-primary/80"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setEditingMilestoneId(null)}
                    className="px-3 py-1.5 bg-muted text-foreground rounded-md text-xs font-medium min-h-[36px] hover:bg-muted/80"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={m._id}
              className={`border border-border rounded-lg p-3 bg-card ${
                isOverdue ? "border-l-4 border-l-red-500" : ""
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    {isOverdue && (
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                    )}
                    <span className="font-medium text-sm text-foreground">{m.title}</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${STATUS_PILL[m.status]}`}
                    >
                      {m.status}
                    </span>
                    <DueDateTag status={ds} daysUntilDue={daysUntilDue} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground tabular-nums">{fmtMilestoneAmt(m)}</span>
                    {m.dueDate && (
                      <span className={isOverdue ? "text-red-500" : ds === "due_today" ? "text-amber-600" : ds === "due_soon" ? "text-amber-500" : ""}>
                        Due {fmtDate(m.dueDate)}
                      </span>
                    )}
                    {m.paidAt && <span>Paid {fmtDate(m.paidAt)}</span>}
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-1.5 mt-3">
                {m.status === "pending" && (
                  <button
                    onClick={() => handleMilestoneStatus(m._id, "invoiced")}
                    className="px-2.5 py-1.5 bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400 rounded-md text-xs font-medium min-h-[36px] hover:bg-blue-100 dark:hover:bg-blue-900/30"
                  >
                    Mark Invoiced
                  </button>
                )}
                {(m.status === "pending" || m.status === "invoiced") && (
                  <button
                    onClick={() => handleMilestoneStatus(m._id, "paid")}
                    className="px-2.5 py-1.5 bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400 rounded-md text-xs font-medium min-h-[36px] hover:bg-green-100 dark:hover:bg-green-900/30"
                  >
                    Mark Paid
                  </button>
                )}
                {m.status !== "pending" && (
                  <button
                    onClick={() => handleMilestoneStatus(m._id, undoTarget(m))}
                    className="px-2.5 py-1.5 bg-muted text-muted-foreground rounded-md text-xs font-medium min-h-[36px] hover:text-foreground"
                  >
                    Undo
                  </button>
                )}
                {(m.status === "invoiced" || m.status === "paid") && (
                  <Link
                    href={`/invoices/${m._id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-muted text-muted-foreground rounded-md text-xs font-medium min-h-[36px] hover:text-foreground"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Invoice
                  </Link>
                )}
                <button
                  onClick={() => startEditMilestone(m)}
                  className="px-2.5 py-1.5 bg-muted text-muted-foreground rounded-md text-xs font-medium min-h-[36px] hover:text-foreground"
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDeleteMilestone(m._id, m.title)}
                  className="px-2.5 py-1.5 bg-destructive/10 text-destructive rounded-md text-xs font-medium min-h-[36px] hover:bg-destructive/20"
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}

        {/* Add Milestone Form */}
        {showAddForm ? (
          <form
            onSubmit={handleAddMilestone}
            className="border border-border rounded-lg p-3 bg-card space-y-2"
          >
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Add Milestone
            </p>
            <input
              required
              value={addTitle}
              onChange={(e) => setAddTitle(e.target.value)}
              placeholder="Title *"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            {/* Currency toggle */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAddCurrency("PKR")}
                className={`px-3 py-1.5 rounded-md text-xs font-medium min-h-[36px] border transition-colors ${
                  addCurrency === "PKR"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                PKR
              </button>
              <button
                type="button"
                onClick={() => setAddCurrency("USD")}
                className={`px-3 py-1.5 rounded-md text-xs font-medium min-h-[36px] border transition-colors ${
                  addCurrency === "USD"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                USD
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="number"
                value={addAmount}
                onChange={(e) => setAddAmount(e.target.value)}
                placeholder={addCurrency === "USD" ? "Amount (USD) *" : "Amount (Rs) *"}
                min={1}
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <input
                type="date"
                value={addDueDate}
                onChange={(e) => setAddDueDate(e.target.value)}
                placeholder="Due date (optional)"
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
            </div>
            {addCurrency === "USD" && (
              <input
                required
                type="number"
                value={addExchangeRate}
                onChange={(e) => setAddExchangeRate(e.target.value)}
                placeholder="Exchange rate (1 USD = ? PKR) *"
                min={1}
                step="0.01"
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={
                  adding ||
                  !addTitle.trim() ||
                  !addAmount ||
                  (addCurrency === "USD" && !addExchangeRate)
                }
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80"
              >
                {adding ? "Adding…" : "Add Milestone"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setAddTitle("");
                  setAddAmount("");
                  setAddDueDate("");
                  setAddCurrency("PKR");
                  setAddExchangeRate("");
                }}
                className="px-4 py-2 bg-muted text-foreground rounded-lg text-sm font-medium min-h-[44px] hover:bg-muted/80"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setShowAddForm(true)}
            className="w-full py-2 border border-dashed border-border rounded-lg text-sm text-muted-foreground hover:text-foreground hover:border-border/80 min-h-[44px] transition-colors"
          >
            + Add Milestone
          </button>
        )}
      </div>

      {/* Danger Zone */}
      <div className="border border-destructive/30 rounded-lg p-4 space-y-2">
        <h2 className="text-sm font-semibold text-destructive">Danger Zone</h2>
        <div className="flex flex-wrap gap-2">
          {project.status === "active" && milestones.length > 0 && (
            <button
              onClick={handleArchive}
              className="px-4 py-2 border border-destructive/40 text-destructive rounded-lg text-sm font-medium min-h-[44px] hover:bg-destructive/10"
            >
              Archive Project
            </button>
          )}
          {milestones.length === 0 && (
            <button
              onClick={handleDelete}
              className="px-4 py-2 bg-destructive/10 text-destructive rounded-lg text-sm font-medium min-h-[44px] hover:bg-destructive/20"
            >
              Delete Project
            </button>
          )}
        </div>
        {milestones.length > 0 && project.status !== "active" && (
          <p className="text-xs text-muted-foreground">
            Project has milestones. Delete is disabled — archive instead.
          </p>
        )}
      </div>
    </div>
  );
}
