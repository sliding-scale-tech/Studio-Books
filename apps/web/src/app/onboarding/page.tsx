"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "@studio-books/backend/convex/_generated/api";

const DEFAULT_EXPENSE_CATEGORIES = [
  "Team lunch",
  "Internet",
  "Electricity",
  "Rent",
  "Software & tools",
  "Hardware",
  "Marketing",
  "Travel",
  "Misc",
];

export default function OnboardingPage() {
  const router = useRouter();
  const updateSettings = useMutation(api.settings.updateSettings);

  const [founderAName, setFounderAName] = useState("");
  const [founderAEmail, setFounderAEmail] = useState("");
  const [founderBName, setFounderBName] = useState("");
  const [founderBEmail, setFounderBEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!founderAName.trim()) { setError("Founder A name is required."); return; }
    if (!founderAEmail.trim()) { setError("Founder A email is required."); return; }
    if (!founderBName.trim()) { setError("Founder B name is required."); return; }
    if (!founderBEmail.trim()) { setError("Founder B email is required."); return; }

    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(founderAEmail)) { setError("Founder A email is invalid."); return; }
    if (!emailRe.test(founderBEmail)) { setError("Founder B email is invalid."); return; }
    if (founderAEmail.toLowerCase() === founderBEmail.toLowerCase()) {
      setError("Both founders must have different email addresses.");
      return;
    }

    setIsSubmitting(true);
    try {
      await updateSettings({
        founderAName: founderAName.trim(),
        founderBName: founderBName.trim(),
        founderAEmail: founderAEmail.trim(),
        founderBEmail: founderBEmail.trim(),
        splitFounderAPct: 48.75,
        splitFounderBPct: 48.75,
        splitSadaqahPct: 2.5,
        expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
      });
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-2xl">
            <span className="font-mono font-bold text-white text-xl">SB</span>
          </div>
          <h1 className="text-[26px] font-bold tracking-tight text-foreground">
            Welcome to Studio Books
          </h1>
          <p className="mt-2 text-[13.5px] text-muted-foreground">
            Set up your workspace — this only happens once. The second founder can log in after this.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Two-column founder cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Founder A */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">A</div>
                <span className="text-sm font-semibold text-foreground">Founder A</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Full name <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={founderAName}
                  onChange={(e) => setFounderAName(e.target.value)}
                  placeholder="e.g. Ahmed Khan"
                  autoFocus
                  required
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50 placeholder:text-muted-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Login email <span className="text-destructive">*</span>
                </label>
                <input
                  type="email"
                  value={founderAEmail}
                  onChange={(e) => setFounderAEmail(e.target.value)}
                  placeholder="ahmed@studio.com"
                  required
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50 placeholder:text-muted-foreground"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  The Clerk account email this founder will use to sign in
                </p>
              </div>
            </div>

            {/* Founder B */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-8 h-8 rounded-full bg-[#7C3AED]/10 flex items-center justify-center text-xs font-bold text-[#7C3AED]">B</div>
                <span className="text-sm font-semibold text-foreground">Founder B</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Full name <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={founderBName}
                  onChange={(e) => setFounderBName(e.target.value)}
                  placeholder="e.g. Bilal Noor"
                  required
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50 placeholder:text-muted-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Login email <span className="text-destructive">*</span>
                </label>
                <input
                  type="email"
                  value={founderBEmail}
                  onChange={(e) => setFounderBEmail(e.target.value)}
                  placeholder="bilal@studio.com"
                  required
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground min-h-[44px] focus:outline-none focus:ring-2 focus:ring-ring/50 placeholder:text-muted-foreground"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  The Clerk account email this founder will use to sign in
                </p>
              </div>
            </div>
          </div>

          {/* Profit split info */}
          <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 px-4 py-3">
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 mb-0.5">Default Profit Split</p>
            <p className="text-xs text-amber-700 dark:text-amber-400">
              <strong>Founder A 48.75%</strong> · <strong>Founder B 48.75%</strong> · <strong>Sadaqah 2.5%</strong>
              <span className="ml-1 opacity-75">— adjustable later in Settings</span>
            </p>
          </div>

          {/* What the second founder sees */}
          <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
            <p className="text-xs font-semibold text-foreground mb-1">How it works</p>
            <ul className="text-[11.5px] text-muted-foreground space-y-0.5 list-disc list-inside">
              <li>The founder who completes this form signs in first</li>
              <li>The second founder signs up at the same URL with their email above</li>
              <li>Both founders see all shared business data (projects, expenses, profit)</li>
              <li>The app recognises each founder by their login email</li>
            </ul>
          </div>

          {error && (
            <p className="rounded-lg bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 min-h-[48px]"
          >
            {isSubmitting ? "Setting up workspace…" : "Launch Studio Books →"}
          </button>
        </form>
      </div>
    </div>
  );
}
