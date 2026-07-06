"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@studio-books/backend/convex/_generated/api";
import type { Id } from "@studio-books/backend/convex/_generated/dataModel";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type StatusFilter = "all" | "active" | "completed" | "archived";
type ProjectStatus = "active" | "completed" | "archived";

const STATUS_PILL: Record<ProjectStatus, string> = {
  active: "bg-green-100 text-green-700",
  completed: "bg-blue-100 text-blue-700",
  archived: "bg-muted text-muted-foreground",
};

function fmtAmt(n: number): string {
  return `Rs ${n.toLocaleString("en-PK")}`;
}

interface ProjectSummary {
  _id: Id<"projects">;
  name: string;
  clientName?: string;
  status: ProjectStatus;
}

function ProjectCard({ project }: { project: ProjectSummary }) {
  const router = useRouter();
  const full = useQuery(api.projects.getProject, { id: project._id });

  const milestones = full?.milestones ?? [];
  function toPKR(m: { amount: number; currency?: string; exchangeRatePKR?: number }) {
    return m.currency === "USD" && m.exchangeRatePKR ? Math.round(m.amount * m.exchangeRatePKR) : m.amount;
  }
  const total = milestones.reduce((s, m) => s + toPKR(m), 0);
  const received = milestones
    .filter((m) => m.status === "paid")
    .reduce((s, m) => s + toPKR(m), 0);
  const outstanding = total - received;
  const progress = total > 0 ? (received / total) * 100 : 0;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => router.push(`/projects/${project._id}`)}
      onKeyDown={(e) => e.key === "Enter" && router.push(`/projects/${project._id}`)}
      className="cursor-pointer border border-border rounded-xl p-[18px] bg-card hover:shadow-md transition-all text-left w-full"
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-foreground truncate">{project.name}</h3>
          {project.clientName && (
            <p className="text-xs text-muted-foreground mt-0.5">{project.clientName}</p>
          )}
        </div>
        <span
          className={`shrink-0 text-xs px-2 py-0.5 rounded-full font-medium capitalize ${STATUS_PILL[project.status]}`}
        >
          {project.status}
        </span>
      </div>

      {full === undefined ? (
        <div className="space-y-2">
          <div className="h-2 animate-pulse bg-muted rounded-full" />
          <div className="h-4 animate-pulse bg-muted rounded w-3/4" />
        </div>
      ) : (
        <>
          <div className="w-full bg-muted rounded-full h-2 mb-2">
            <div
              className="bg-green-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              {fmtAmt(received)} received of {fmtAmt(total)} total
            </span>
            <span className="text-foreground font-medium">
              {fmtAmt(outstanding)} outstanding
            </span>
          </div>
        </>
      )}
    </div>
  );
}

export default function ProjectsPage() {
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newClient, setNewClient] = useState("");
  const [creating, setCreating] = useState(false);

  const projects = useQuery(
    api.projects.listProjects,
    filter === "all" ? {} : { status: filter as ProjectStatus },
  );

  const createProject = useMutation(api.projects.createProject);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await createProject({
        name: newName.trim(),
        clientName: newClient.trim() || undefined,
      });
      toast.success("Project created");
      setNewName("");
      setNewClient("");
      setShowForm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setCreating(false);
    }
  }

  const tabs: { label: string; value: StatusFilter }[] = [
    { label: "All", value: "all" },
    { label: "Active", value: "active" },
    { label: "Completed", value: "completed" },
    { label: "Archived", value: "archived" },
  ];

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold text-foreground">Projects</h1>
          {projects !== undefined && (
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {projects.filter((p) => (p as ProjectSummary).status === "active").length} active ·{" "}
              {projects.filter((p) => (p as ProjectSummary).status === "completed").length} completed ·{" "}
              {projects.filter((p) => (p as ProjectSummary).status === "archived").length} archived
            </p>
          )}
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-[12.5px] font-medium min-h-[44px] hover:bg-primary/80 transition-colors"
        >
          {showForm ? "Cancel" : "+ New Project"}
        </button>
      </div>

      {/* New Project Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="border border-border rounded-lg p-4 bg-card space-y-3"
        >
          <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
            New Project
          </h2>
          <input
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Project name *"
            className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
          <input
            value={newClient}
            onChange={(e) => setNewClient(e.target.value)}
            placeholder="Client name (optional)"
            className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
          <button
            type="submit"
            disabled={creating || !newName.trim()}
            className="w-full sm:w-auto px-6 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium disabled:opacity-50 min-h-[44px] hover:bg-primary/80 transition-colors"
          >
            {creating ? "Creating…" : "Create Project"}
          </button>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex gap-1 flex-wrap">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setFilter(tab.value)}
            className={`px-4 py-1.5 rounded-md text-[12.5px] font-medium transition-colors min-h-[36px] ${
              filter === tab.value
                ? "bg-foreground text-background"
                : "bg-card border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Project Grid */}
      {projects === undefined ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse bg-muted rounded-xl" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          No projects yet — add your first one above
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(projects as ProjectSummary[]).map((project) => (
            <ProjectCard key={project._id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}
