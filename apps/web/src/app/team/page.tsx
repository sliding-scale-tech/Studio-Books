"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@studio-books/backend/convex/_generated/api";
import type { Id } from "@studio-books/backend/convex/_generated/dataModel";
import { useSearchParams } from "next/navigation";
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

function getCurrentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function fmtMonthYear(ym: string): string {
  const parts = ym.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "long",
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

export default function TeamPage() {
  const searchParams = useSearchParams();
  const urlPayId = searchParams.get("pay");

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [showHistory, setShowHistory] = useState(false);
  const [historyMemberId, setHistoryMemberId] = useState<string>("all");
  const [historyMonth, setHistoryMonth] = useState<string>("");

  // Pay form state (per member)
  const [payingId, setPayingId] = useState<Id<"teamMembers"> | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");
  const [paying, setPaying] = useState(false);

  // Add member form
  const [showAddMember, setShowAddMember] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newSalary, setNewSalary] = useState("");
  const [newJoinedOn, setNewJoinedOn] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  // Edit member state
  const [editingMemberId, setEditingMemberId] = useState<Id<"teamMembers"> | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editSalary, setEditSalary] = useState("");

  const payRunRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // ── Queries ─────────────────────────────────────────────────────────────
  const allMembers = useQuery(api.team.listTeamMembers, { includeInactive: true });
  const monthPayments = useQuery(api.salaryPayments.listSalaryPayments, {
    salaryMonth: selectedMonth,
  });
  const allPayments = useQuery(
    api.salaryPayments.listSalaryPayments,
    showHistory ? {} : "skip",
  );

  // ── Mutations ────────────────────────────────────────────────────────────
  const createSalaryPayment = useMutation(api.salaryPayments.createSalaryPayment);
  const deleteSalaryPayment = useMutation(api.salaryPayments.deleteSalaryPayment);
  const createTeamMember = useMutation(api.team.createTeamMember);
  const updateTeamMember = useMutation(api.team.updateTeamMember);
  const deactivateTeamMember = useMutation(api.team.deactivateTeamMember);

  // ── Auto-open pay form from URL param ────────────────────────────────────
  useEffect(() => {
    if (urlPayId && allMembers) {
      const found = allMembers.find((m) => m._id === urlPayId);
      if (found) {
        const payId = found._id as Id<"teamMembers">;
        setPayingId(payId);
        setPayAmount(String(found.monthlySalary));
        // scroll into view
        setTimeout(() => {
          const el = payRunRefs.current[found._id];
          if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 100);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlPayId, allMembers]);

  // ── Derived data ─────────────────────────────────────────────────────────
  const activeMembers = allMembers?.filter((m) => m.isActive) ?? [];
  const inactiveMembers = allMembers?.filter((m) => !m.isActive) ?? [];
  const paymentsByMember = new Map(
    (monthPayments ?? []).map((p) => [p.teamMemberId, p]),
  );
  const memberMap = new Map((allMembers ?? []).map((m) => [m._id, m]));

  // ── Handlers ─────────────────────────────────────────────────────────────
  function openPayForm(member: { _id: Id<"teamMembers">; monthlySalary: number }) {
    setPayingId(member._id);
    setPayAmount(String(member.monthlySalary));
    setPayNote("");
  }

  function closePayForm() {
    setPayingId(null);
    setPayAmount("");
    setPayNote("");
  }

  async function handlePay(e: React.FormEvent, memberId: Id<"teamMembers">) {
    e.preventDefault();
    const amt = parseInt(payAmount, 10);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Amount must be a positive number");
      return;
    }
    setPaying(true);
    try {
      await createSalaryPayment({
        teamMemberId: memberId,
        amount: amt,
        salaryMonth: selectedMonth,
        paidOn: Date.now(),
        note: payNote.trim() || undefined,
      });
      toast.success("Payment recorded");
      closePayForm();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to record payment";
      toast.error(msg);
    } finally {
      setPaying(false);
    }
  }

  async function handleDeletePayment(payId: Id<"salaryPayments">) {
    if (!window.confirm("Delete this payment record? This cannot be undone.")) return;
    try {
      await deleteSalaryPayment({ id: payId });
      toast.success("Payment deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete payment");
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    const salary = parseInt(newSalary, 10);
    if (isNaN(salary) || salary <= 0) {
      toast.error("Salary must be a positive number");
      return;
    }
    setAddingMember(true);
    try {
      await createTeamMember({
        name: newName.trim(),
        role: newRole.trim() || undefined,
        monthlySalary: salary,
        joinedOn: newJoinedOn ? dateInputToTs(newJoinedOn) : undefined,
      });
      toast.success("Team member added");
      setNewName("");
      setNewRole("");
      setNewSalary("");
      setNewJoinedOn("");
      setShowAddMember(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add member");
    } finally {
      setAddingMember(false);
    }
  }

  function startEditMember(m: { _id: Id<"teamMembers">; name: string; role?: string; monthlySalary: number }) {
    setEditingMemberId(m._id);
    setEditName(m.name);
    setEditRole(m.role ?? "");
    setEditSalary(String(m.monthlySalary));
  }

  async function saveEditMember(memberId: Id<"teamMembers">) {
    const salary = parseInt(editSalary, 10);
    if (isNaN(salary) || salary <= 0) {
      toast.error("Salary must be a positive number");
      return;
    }
    try {
      await updateTeamMember({
        id: memberId,
        name: editName.trim() || undefined,
        role: editRole.trim() || undefined,
        monthlySalary: salary,
      });
      toast.success("Member updated");
      setEditingMemberId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update member");
    }
  }

  async function handleDeactivate(memberId: Id<"teamMembers">, name: string) {
    if (!window.confirm(`Deactivate ${name}? They won't appear in pay runs.`)) return;
    try {
      await deactivateTeamMember({ id: memberId });
      toast.success("Member deactivated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to deactivate");
    }
  }

  async function handleReactivate(memberId: Id<"teamMembers">) {
    try {
      await updateTeamMember({ id: memberId, isActive: true });
      toast.success("Member reactivated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reactivate");
    }
  }

  // ── History filtering ────────────────────────────────────────────────────
  const filteredPayments = (allPayments ?? []).filter((p) => {
    const matchMember = historyMemberId === "all" || p.teamMemberId === historyMemberId;
    const matchMonth = !historyMonth || p.salaryMonth === historyMonth;
    return matchMember && matchMonth;
  });

  // ── Render ───────────────────────────────────────────────────────────────
  const isLoading = allMembers === undefined || monthPayments === undefined;

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Team & Salaries</h1>

      {/* ── Section A: Pay Run ─────────────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Pay Run</h2>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="border border-border rounded-md px-3 py-1.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 min-h-[36px]"
          />
        </div>
        <p className="text-sm text-muted-foreground">{fmtMonthYear(selectedMonth)}</p>

        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse bg-muted rounded-lg" />
            ))}
          </div>
        ) : activeMembers.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center border border-dashed border-border rounded-lg">
            No active team members
          </p>
        ) : (
          <div className="space-y-2">
            {activeMembers.map((member) => {
              const payment = paymentsByMember.get(member._id);
              const isPaid = !!payment;
              const isOpeningPay = payingId === member._id;

              return (
                <div
                  key={member._id}
                  ref={(el) => { payRunRefs.current[member._id] = el; }}
                  className={`border rounded-lg p-3 bg-card space-y-2 transition-colors ${
                    isOpeningPay ? "border-primary/50" : "border-border"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-foreground">{member.name}</p>
                      {member.role && (
                        <p className="text-xs text-muted-foreground">{member.role}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-foreground">
                        {fmtAmt(payment?.amount ?? member.monthlySalary)}
                      </p>
                    </div>

                    {isPaid ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 font-medium">
                          Paid
                        </span>
                        <button
                          onClick={() => handleDeletePayment(payment._id)}
                          className="text-xs text-destructive hover:underline min-h-[36px] px-1"
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          if (isOpeningPay) {
                            closePayForm();
                          } else {
                            openPayForm(member);
                          }
                        }}
                        className="px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-xs font-medium min-h-[36px] hover:bg-primary/80"
                      >
                        {isOpeningPay ? "Cancel" : "Pay"}
                      </button>
                    )}
                  </div>

                  {isPaid && payment && (
                    <p className="text-xs text-muted-foreground">
                      Paid on {fmtDate(payment.paidOn)}
                      {payment.note && ` · ${payment.note}`}
                    </p>
                  )}

                  {/* Inline pay form */}
                  {isOpeningPay && !isPaid && (
                    <form
                      onSubmit={(e) => handlePay(e, member._id)}
                      className="border-t border-border pt-2 mt-2 space-y-2"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          placeholder="Amount"
                          min={1}
                          required
                          className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                        />
                        <input
                          value={payNote}
                          onChange={(e) => setPayNote(e.target.value)}
                          placeholder="Note (optional)"
                          className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={paying}
                        className="w-full py-2 bg-green-600 text-white rounded-md text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-green-700"
                      >
                        {paying ? "Recording…" : `Confirm Pay ${fmtAmt(parseInt(payAmount || "0"))}`}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Section B: Team Members ──────────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Team Members</h2>
          <button
            onClick={() => setShowAddMember((v) => !v)}
            className="px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] hover:bg-primary/80"
          >
            {showAddMember ? "Cancel" : "Add Member"}
          </button>
        </div>

        {showAddMember && (
          <form
            onSubmit={handleAddMember}
            className="border border-border rounded-lg p-4 bg-card space-y-2"
          >
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              New Team Member
            </p>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Name *"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            <input
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="Role (optional)"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="number"
                value={newSalary}
                onChange={(e) => setNewSalary(e.target.value)}
                placeholder="Monthly salary (Rs) *"
                min={1}
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <input
                type="date"
                value={newJoinedOn}
                onChange={(e) => setNewJoinedOn(e.target.value)}
                placeholder="Joined date"
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
            </div>
            <button
              type="submit"
              disabled={addingMember}
              className="w-full py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium min-h-[44px] disabled:opacity-50 hover:bg-primary/80"
            >
              {addingMember ? "Adding…" : "Add Member"}
            </button>
          </form>
        )}

        {isLoading ? (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-16 animate-pulse bg-muted rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {[...activeMembers, ...inactiveMembers].map((member) => {
              const isEditing = editingMemberId === member._id;

              if (isEditing) {
                return (
                  <div
                    key={member._id}
                    className="border border-primary/50 rounded-lg p-3 bg-card space-y-2"
                  >
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Name"
                      className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value)}
                        placeholder="Role"
                        className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                      />
                      <input
                        type="number"
                        value={editSalary}
                        onChange={(e) => setEditSalary(e.target.value)}
                        placeholder="Salary (Rs)"
                        min={1}
                        className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => saveEditMember(member._id)}
                        className="px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-xs font-medium min-h-[36px] hover:bg-primary/80"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingMemberId(null)}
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
                  key={member._id}
                  className={`border border-border rounded-lg p-3 bg-card ${!member.isActive ? "opacity-60" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm text-foreground">{member.name}</p>
                        {!member.isActive && (
                          <span className="text-xs px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                            Inactive
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {member.role && `${member.role} · `}
                        {fmtAmt(member.monthlySalary)}/month
                      </p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => startEditMember(member)}
                        className="px-2.5 py-1.5 bg-muted text-muted-foreground rounded-md text-xs font-medium min-h-[36px] hover:text-foreground"
                      >
                        Edit
                      </button>
                      {member.isActive ? (
                        <button
                          onClick={() => handleDeactivate(member._id, member.name)}
                          className="px-2.5 py-1.5 bg-destructive/10 text-destructive rounded-md text-xs font-medium min-h-[36px] hover:bg-destructive/20"
                        >
                          Deactivate
                        </button>
                      ) : (
                        <button
                          onClick={() => handleReactivate(member._id)}
                          className="px-2.5 py-1.5 bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400 rounded-md text-xs font-medium min-h-[36px] hover:bg-green-100"
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {allMembers?.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-6 border border-dashed border-border rounded-lg">
                No team members — add one above
              </p>
            )}
          </div>
        )}
      </section>

      {/* ── Section C: Payment History ────────────────────────────────────────── */}
      <section className="space-y-3">
        <button
          onClick={() => setShowHistory((v) => !v)}
          className="flex items-center gap-2 text-lg font-semibold hover:text-muted-foreground transition-colors min-h-[44px]"
        >
          Payment History
          <span className="text-sm font-normal text-muted-foreground">
            {showHistory ? "▲ hide" : "▼ show"}
          </span>
        </button>

        {showHistory && (
          <>
            {/* History Filters */}
            <div className="flex flex-wrap gap-2">
              <select
                value={historyMemberId}
                onChange={(e) => setHistoryMemberId(e.target.value)}
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 min-h-[44px]"
              >
                <option value="all">All Members</option>
                {(allMembers ?? []).map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <input
                type="month"
                value={historyMonth}
                onChange={(e) => setHistoryMonth(e.target.value)}
                placeholder="All months"
                className="border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 min-h-[44px]"
              />
              {(historyMemberId !== "all" || historyMonth) && (
                <button
                  onClick={() => { setHistoryMemberId("all"); setHistoryMonth(""); }}
                  className="px-3 py-2 bg-muted text-muted-foreground rounded-md text-sm min-h-[44px] hover:text-foreground"
                >
                  Clear
                </button>
              )}
            </div>

            {allPayments === undefined ? (
              <div className="h-24 animate-pulse bg-muted rounded-lg" />
            ) : filteredPayments.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                No payments found
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Member</th>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Month</th>
                      <th className="text-right px-3 py-2 font-medium text-muted-foreground">Amount</th>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Paid On</th>
                      <th className="text-left px-3 py-2 font-medium text-muted-foreground">Note</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredPayments.map((p) => {
                      const member = memberMap.get(p.teamMemberId);
                      return (
                        <tr key={p._id} className="hover:bg-muted/30">
                          <td className="px-3 py-2 text-foreground">{member?.name ?? "—"}</td>
                          <td className="px-3 py-2 text-muted-foreground">{fmtMonthYear(p.salaryMonth)}</td>
                          <td className="px-3 py-2 text-right text-foreground tabular-nums">
                            {fmtAmt(p.amount)}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">
                            {fmtDate(p.paidOn)}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground max-w-xs truncate">
                            {p.note ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              onClick={() => handleDeletePayment(p._id)}
                              className="text-xs text-destructive hover:underline min-h-[32px] px-1"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
