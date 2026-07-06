# Studio Books — Claude Context

Internal finance tracker for a software studio. Replaces Zoho Books.

## Stack
- **Monorepo**: Turborepo + pnpm workspaces
- **Frontend**: `apps/web` — Next.js 15 App Router, Tailwind CSS, shadcn/ui, Clerk auth
- **Backend**: `packages/backend` — Convex (real-time DB + serverless functions)
- **Auth**: Clerk with `ConvexProviderWithClerk`; auth middleware is `apps/web/src/proxy.ts` (NOT middleware.ts)

## How to run
```bash
# First-time: link Convex project (interactive, run in terminal)
cd packages/backend && npx convex dev

# Daily dev (from repo root — starts Next.js + Convex watcher together)
pnpm run dev
```

## Key conventions
- **Currency**: PKR default, integer amounts (no paisas). Format: `Rs ${n.toLocaleString("en-PK")}`
- **USD milestones**: store raw USD `amount` + `exchangeRatePKR`; all totals via `toPKR()` helper: `m.currency === "USD" && m.exchangeRatePKR ? m.amount * m.exchangeRatePKR : m.amount`
- **Timezone**: Asia/Karachi (UTC+5). All month bucketing uses `KARACHI_OFFSET = 5 * 60 * 60 * 1000`
- **Timestamps**: stored as UTC milliseconds. Date inputs convert via `Date.UTC(y, m-1, d, 7, 0, 0)` (noon PKT = 07:00 UTC)
- **Cash-basis**: profit = income − salaries − expenses (sadaqah excluded unless `sadaqahDeductedFromProfit` is on)
- **noUncheckedIndexedAccess** is ON in root tsconfig — never use `arr[0]` without a null check; use `arr.at(0)` or `const x = arr[0]; if (x) ...` or split then `Number(parts[0])`
- All UI touch targets must be `min-h-[44px]`
- No comments except for non-obvious WHY
- Optional settings fields not on DEFAULT_SETTINGS type: cast `const s = settings as any` before accessing `zakatRatePct`, `hawlDurationDays`, `sadaqahDeductedFromProfit`, `usdRatePKR`, etc.

## Convex patterns
- Skip queries until auth ready: `useQuery(api.x.y, isLoaded && isSignedIn ? {} : "skip")`
- Draft expenses: `isDraft: true` on expenses table — excluded from all financial totals by default
- `expenseDrafts` table: unconfirmed monthly recurring drafts (NOT `recurringExpenseDrafts`)
- `listExpenses` accepts `includeDrafts?: boolean` — defaults to false (excludes drafts)
- Cron: monthly on day 1 at 01:00 UTC → `generateDraftsForMonthInternal` (idempotent)

## Business rules
- Default profit split: 48.75% Founder A / 48.75% Founder B / 2.5% Sadaqah
- Sadaqah is Allah's share — tracked separately, not a business expense by default
- `sadaqahDeductedFromProfit` setting: when true, sadaqah counts as expense in profit formula and `sadaqahDue` returns 0
- Milestone state machine: pending → invoiced → paid (each step reversible)
- Overdue milestones: `isOverdue = m.dueDate !== undefined && m.dueDate < Date.now()`
- Founder withdrawals are tracked separately from salaries — recorded in `founderWithdrawals` table

## Pages
| Route | Purpose |
|-------|---------|
| `/` | Dashboard: cashflow KPIs, overdue milestones (red border + OVERDUE badge), salary checklist, pending draft alert, 24-month ledger |
| `/projects` | Project list with status filter tabs |
| `/projects/[id]` | Milestone CRUD, notes (toggle edit), overdue highlights, invoice buttons, USD currency toggle in add form |
| `/team` | Pay-run, team CRUD, payment history |
| `/expenses` | Quick-add, recurring templates collapsible panel, pending draft confirmation, month-grouped list |
| `/profit` | Profit overview, founder split cards showing share/withdrawn/remaining, sadaqah log, "Withdrawals →" link |
| `/withdrawals` | Per-founder summary cards, withdrawal form, history table with delete |
| `/zakat` | Zakat calculator — nisab/hawl/rate from settings, dynamic rate display |
| `/invoices/[milestoneId]` | Print-ready invoice + jsPDF download button |
| `/settings` | Names, formulas (editable), categories, currency, zakat params, Excel export (4 sheets), audit log |
| `/onboarding` | First-run: enter founder names |
| `/sign-in` | Clerk hosted sign-in |

## Settings / Formulas (all configurable, stored in `settings` table)
- `splitFounderAPct`, `splitFounderBPct`, `splitSadaqahPct` — must sum to 100
- `zakatRatePct` — default 2.5 (editable in settings Formulas section)
- `hawlDurationDays` — default 354 lunar / 365 solar (editable)
- `sadaqahDeductedFromProfit` — boolean, default false (checkbox in settings)
- `usdRatePKR` — USD exchange rate (editable in settings)
- `zakatNisabPKR`, `zakatHawlDate`, `zakatAssets` — stored in settings, edited on /zakat page
- Settings page shows live formula: `Profit = Income − Salaries − Expenses [− Sadaqah]` with split preview

## Backend files
| File | Purpose |
|------|---------|
| `convex/schema.ts` | 11 tables: projects, milestones, teamMembers, salaryPayments, expenses, sadaqahPayments, settings, auditLog, recurringTemplates, expenseDrafts, founderWithdrawals |
| `convex/dashboard.ts` | `getSummary` — all KPIs in one query; returns `pendingDraftCount`, `founderAWithdrawn`, `founderBWithdrawn`, `isOverdue` per milestone |
| `convex/expenses.ts` | `listExpenses(month?, includeDrafts?)` — drafts excluded by default |
| `convex/milestones.ts` | `createMilestone`/`updateMilestone` accept `currency?`, `exchangeRatePKR?`; `getMilestone` joins parent project |
| `convex/projects.ts` | `updateProject` accepts `notes?: string` |
| `convex/recurringTemplates.ts` | listTemplates, createTemplate, updateTemplate, deleteTemplate, listDrafts, generateDraftsForMonth (public, idempotent), generateDraftsForMonthInternal (internalMutation for cron), confirmDraft, dismissDraft |
| `convex/founderWithdrawals.ts` | listWithdrawals, getWithdrawalSummary (respects sadaqahDeductedFromProfit), createWithdrawal, deleteWithdrawal |
| `convex/settings.ts` | `updateSettings` persists all settings fields including zakatRatePct, hawlDurationDays, defaultCurrency, usdRatePKR, sadaqahDeductedFromProfit |
| `convex/crons.ts` | Monthly cron day 1 01:00 UTC — calls generateDraftsForMonthInternal |

## Important files
- `packages/backend/convex/schema.ts` — 11 tables with all recent additions
- `packages/backend/convex/dashboard.ts` — main KPI query (getSummary)
- `apps/web/src/components/app-shell.tsx` — nav shell: desktop sidebar + mobile header + mobile bottom nav; Withdrawals + Zakat in SIDEBAR_EXTRA_ITEMS
- `apps/web/src/app/layout.tsx` — ClerkProvider → Providers → AppShell
- `apps/web/.env` — real Convex + Clerk keys (do NOT log)

## Installed packages (web)
- `xlsx` — Excel export via dynamic import in settings page (4 sheets: Income, Expenses, Salaries, Sadaqah)
- `jspdf` — PDF invoice via dynamic import in invoice page
- `sonner` — toast notifications
- `lucide-react` — icons

## Known gotchas
- `expenseDrafts` is the correct table name — NOT `recurringExpenseDrafts`
- Invoice page Link href: use `project?._id ? \`/projects/\${project._id}\` : "/projects"` — never `"/projects/"` (trailing slash fails Next.js strict routing)
- Backend has no `tsconfig.json` — Convex manages types. Don't run `tsc` from `packages/backend`
- `as any` cast needed for settings fields added after DEFAULT_SETTINGS type was defined: `zakatRatePct`, `hawlDurationDays`, `sadaqahDeductedFromProfit`, `usdRatePKR`, `zakatNisabPKR`, `zakatHawlDate`, `zakatAssets`
- `noUncheckedIndexedAccess`: `const parts = str.split("-"); const y = Number(parts[0]); const m = Number(parts[1]);` — safe because split always returns at least 1 element but index access gives `string | undefined`, so always `Number(...)` coerces undefined to NaN gracefully
