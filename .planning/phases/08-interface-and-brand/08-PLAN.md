# Phase 8 · Implementation Plan — Interface and Brand

**Reviewed against:** [ROADMAP.md](../../ROADMAP.md#phase-8-interface-and-brand), [PRD.md](../../PRD.md), [ARCHITECTURE.md](../../ARCHITECTURE.md), [08-CONTEXT.md](08-CONTEXT.md), and [08-RESEARCH.md](08-RESEARCH.md).  
**Authorised scope:** `UX-01`, `UX-02`, `DASH-01`, `DASH-02` only. Phase 9 and `experiments/phase1/` remain untouched.

## 1. Requirement Traceability

| Requirement | Components & Modules | Verification Plan |
|---|---|---|
| **UX-01** | `public/icon.svg`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`, `public/manifest.webmanifest`, `public/sw.js`, `src/app/components/MrBuckBrand.tsx`, `src/app/styles/tokens.css`, `src/app/styles/app.css` | Render & screenshot brand mark at **32, 64, 192 px**; responsive Playwright layout & overflow audit at **360, 768, 1440 px**; keyboard tab/focus/Escape traversal + `axe-core` WCAG 2.2 AA check; verify mascot absent from dense transaction tables & shortfall messages. |
| **UX-02** | `src/domain/presentation.ts` (contrast math, low-contrast outline logic, deterministic symbol/pattern, starter defaults), `src/app/components/CategoryBadge.tsx`, `src/app/components/CategoryColourEditor.tsx`, `src/app/views/BudgetReviewView.tsx`, `src/app/views/CashFlowView.tsx` | Unit tests for WCAG luminance/contrast, low-contrast outline trigger, identical-colour disambiguation, starter/custom colour reset. Browser E2E tests editing & resetting colours across **Budget Review**, **Inflows**, and **Outflows** after **reload**, **encrypted backup/restore**, and **device replication sync**; test identical colours (`#FFD65A` on two categories) and near-white low-contrast choice (`#F6FAFD` / `#FFFFF0`). |
| **DASH-01** | `src/domain/presentation.ts` (widget config, dashboard summary), `src/adapters/storage/ui-prefs-vault.ts`, `src/app/views/DashboardView.tsx`, `src/app/components/QuickEntryDialog.tsx`, `src/app/views/BudgetReviewView.tsx`, `src/app/views/CashFlowView.tsx`, `src/app/views/GoalsView.tsx` | Browser E2E exercising spending headroom first, widget reorder/hide/show/reset persisting across reload, quick manual entry writing to `LedgerVault`, separate Budget Review & Inflows/Outflows views with review filters, and live deterministic Goal Simulator scenario comparison (discard vs approve). |
| **DASH-02** | `src/domain/presentation.ts` (`evaluateAccountCoverage`), `src/adapters/storage/ui-prefs-vault.ts`, `src/app/components/AccountCoveragePanel.tsx`, `src/app/views/DashboardView.tsx`, `src/app/views/StatementsView.tsx` | Unit & browser E2E exercising all per-account coverage states (`needs-import`, `needs-confirmation`, `confirmed-records`, `confirmed-no-activity`, `snoozed`, `dismissed`, `has-unresolved`) and every action (**Import**, **Confirm records**, **No activity**, **Snooze**, **Dismiss**). Assert **zero incomplete cases displayed as confirmed cash** and prominent **Provisional** state whenever incomplete/estimated/snoozed/dismissed. |

## 2. Information Architecture & Screen Inventory

Single-page PWA shell with semantic landmarks (`<a class="skip-link">`, `<header>`, `<nav aria-label="Primary">`, `<main id="main-content">`, `<footer>`) and zero sensitive values in browser URLs (`window.location` never embeds account names, balances, or transaction IDs — view navigation stays in memory / opaque hash `#dashboard`, `#budget`, `#cashflow`, `#statements`, `#goals`, `#settings`):

1. **Auth / Vault Gate (`AuthGate.tsx` — shown when uninitialised or locked):**
   - **Welcome & Privacy First Setup:** Features the 2D MrBuck buck + `$` halo mark, plain-language explanation of local-only encryption, backup responsibility (a recovery key alone cannot recreate erased data), optional biometric PRF, passphrase creation (`autocomplete="new-password"`), recovery key confirmation modal/step, and quick links to **Restore encrypted backup** or **Pair existing device** (secondary device path).
   - **Unlock Screen:** Passphrase unlock (`autocomplete="current-password"` with show/hide toggle), enrolled biometric PRF button (with clear fallback when unsupported), recovery key unlock tab, and "Key without surviving copy" diagnosis guidance (`diagnoseRecovery`).
2. **Dashboard (`DashboardView.tsx` — default unlocked view, Spending-First):**
   - **Month selector & Quick Entry CTA** in top action bar (one prominent next action per view).
   - **Customisable Widgets (encrypted order & visibility in `mrbuck-ui-prefs`, reorder/toggle/reset via native `<dialog>`):**
     1. **Spending Headroom (always anchored or first by default):** Prominently displays SGD **Plan headroom** (or **Provisional plan headroom**), formula breakdown (`Baseline + Extra − Commitments − Goals − Flexible spend after carry`), explicit disclaimer *"Planning estimate · not a confirmed cash balance"*, shortfall callout when negative/unfunded (no mascot on shortfall!), and direct link to Budget Review / Goals.
     2. **Account Freshness & Coverage (`DASH-02`):** Lists every account with mode badge (`manual` / `statement` / `hybrid`), latest posting date / receipt coverage span, review status badge + icon, and inline actions: **Import**, **Confirm records**, **No activity**, **Snooze (7d)**, **Dismiss for month**, plus **Add account**.
     3. **Goals Progress:** Compact cards for active goals with progress bars, monthly contribution, projected completion date, shortfall badge, and **Compare scenarios** CTA.
     4. **Quick Entry Widget:** Inline or modal fast entry for recorded/predicted income or spending (SGD integer minor units), account selector, category picker with colour+symbol badge, explicit **Review & Save entry** confirmation.
     5. **Contextual Insights & Backup Health:** Deterministic explanation from `describe()` + optional on-demand local AI explanation button (loads verified local files on demand, never auto-runs) + backup reminder banner (`VaultService.getBackupReminderStatus()`) with export/snooze actions.
3. **Budget Review (`BudgetReviewView.tsx` — separate from main dashboard):**
   - **Brighter category accent palette** applied to horizontal planned-vs-actual budget bars (`<figure>` + accessible SVG with high-contrast outlines & category symbols + toggleable/visible semantic `<table>`), carryover badges, rollover toggles, and category summary cards.
   - **Review filters (`<search>`):** Filter by status (`All`, `Over budget`, `Rollover enabled`, `Has activity`, `Needs review`) and text search by category name.
   - **Category Colour & Catalog Studio (`UX-02`):** Add/edit categories, live colour picker with preset starter accents + arbitrary custom hex input, real-time WCAG contrast readout (`Text contrast` & `Graphic contrast`), low-contrast outline indicator, **Save colour** (commits to `LedgerVault`), and **Reset colour** (restores starter/default colour).
4. **Inflows & Outflows (`CashFlowView.tsx` — separate from main dashboard):**
   - **Summary strip:** Total SGD Inflows (`+`), Total SGD Outflows (`−`), Net (`+` / `−`), and explicit note excluding linked internal transfers & predicted rows from actuals.
   - **Visual Breakdown Charts:** Side-by-side (or stacked on 360px) **Outflows by Category** and **Inflows by Category / Source** SVG bar charts + legends using the **exact same category colours, symbols, and contrast outlines** as Budget Review, paired with semantic tables.
   - **Filterable Transaction Ledger (clean dense table — NO mascot):** Filter by direction (`All`, `Inflows`, `Outflows`), status (`Recorded`, `Predicted`, `Needs review`, `Linked transfers`), account, category, and merchant search. Inline actions to classify (`once` / `remember`), edit, reverse, split, or unlink transfers with explicit confirmation.
5. **Statements (`StatementsView.tsx` — Phase 4 + Phase 6 integration):**
   - Local file drop/picker (CSV, XLSX, text PDF, password-protected PDF — password cleared immediately from memory after decode), assisted layout column mapper for unknown layouts, debit/credit control verification banner, filter for uncertain rows, per-row disposition/correction/split/classification controls, optional on-demand local AI category suggestions (`infer` + `unresolved` + `categoryRequest` with cancel button), and atomic **Approve entire month** / **Cancel** buttons.
6. **Goals & Month Close (`GoalsView.tsx` — Phase 5 integration):**
   - **Interactive Goal Simulator:** Add/edit goals, priority, deadline, target, already saved, and monthly reservation slider. Calls `propose()` / `allocate()` deterministically on every change with **zero inference calls**, showing live comparison (Approved vs Scenario monthly allocation, projected dates, deadline gaps, infeasibility deficit banner), **Discard scenario**, and **Approve plan**.
   - **Income & Commitments Profile Editor:** Skip-friendly progressive editor for fixed/variable incomes, prior complete months (lower-quartile baseline explanation), commitments, statement prefills (`prefills()`), and windfall/extra-income allocation.
   - **Month Close & Reopen:** Per-account review checkboxes (`confirmed` / `inactive`), rollover preview showing exact net/carried/available/overspent/gap figures, **Approve close**, and **Reopen** with version audit trail.
7. **Devices, Backup & Settings (`SettingsView.tsx` — Phase 2 + Phase 7 integration):**
   - **Encrypted Backup & Restore:** Export `.mrbuck-backup` file, configure reminder interval (days) / snooze / dismiss, stage & preview restore (passphrase or recovery key), verify recovery key guidance without surviving copy.
   - **Security & Lock:** Lock vault now, change inactivity timeout, biometric PRF status & enrolment.
   - **Device Sync (`SYNC-01..03`):** Open replica, list paired devices with last sync time & revocation, generate 2-minute QR invite or scan QR image, approve code comparison on both devices, review incoming changes & resolve conflicts before applying, export/import encrypted `.mrbuck` fallback file.
   - **On-Demand Local AI Files:** Optional selector for local verified Qwen3-0.6B `q4f16` files (model-free viewing works without any files).

## 3. Design Tokens, Responsive Breakpoints & Accessibility

- **Viewports verified:** `360×800` (mobile), `768×1024` (tablet), `1440×900` (desktop), plus 200% browser zoom check.
- **Responsive shell:**
  - `360px`: Sticky compact top header (MrBuck mark + wordmark + month pill + Lock button) and bottom navigation bar (or accessible menu drawer for secondary views) with ≥ 48px tap targets and zero horizontal overflow (`scrollWidth <= innerWidth`).
  - `768px`: Adaptive 2-column card grid (`@container`) and compact horizontal top navigation bar.
  - `1440px`: Left rail navigation sidebar (`248px`) + centered max-width (`1160px`) generous workspace with multi-column dashboard/chart layouts.
- **Keyboard & Screen Reader:**
  - Visible 3px `#0A1931` / `#1A3D63` `:focus-visible` outlines with `2px` offset.
  - Single `<h1>` per view; no skipped heading levels; no headings inside `<summary>`.
  - Native `<dialog>` for modals (Quick Entry, Widget Customiser, Category Colour Editor, Confirmations).
  - Polite `role="status"` live region for save/action confirmations; `role="alert"` only for critical errors/shortfalls/lock notices.
  - `@media (prefers-reduced-motion: reduce)` disables transitions; `@media (forced-colors: active)` preserves borders and focus outlines.

## 4. Execution Tasks (Small, Independently Verifiable Steps)

1. **Task 1 — Dependencies & Build Configuration:** Install pinned `react@19.3.1`, `react-dom@19.3.1`, `@vitejs/plugin-react@6.4.0`, `@types/react@19.3.4`, `@types/react-dom@19.3.0`, and devDependency `axe-core@4.14.1`. Update `tsconfig.json` (`jsx: "react-jsx"`, include `src/**/*.tsx`), keep `tsconfig.domain.json` unchanged (`src/domain/**/*.ts` only), add root `vite.config.ts` and `index.html`, and add `dev`, `build`, and `preview` scripts to `package.json`. Verify `npm run check`, `npm audit`, and existing tests remain green.
2. **Task 2 — Portable Presentation Domain & Encrypted UI Preferences (TDD):** Write failing unit tests (`tests/presentation.test.ts`), then implement `src/domain/presentation.ts` (WCAG luminance/contrast math, low-contrast border threshold, deterministic category symbols/patterns, starter category palette & reset helpers, widget config state machine, per-account coverage/freshness & provisional-cash invariant, budget/inflow/outflow view projections) and `src/adapters/storage/ui-prefs-vault.ts` (encrypted `mrbuck-ui-prefs` record with lock-cleanup). Verify `tsc -p tsconfig.domain.json` passes with zero DOM/React types.
3. **Task 3 — Brand Artwork, PWA Manifest & Allowlisted Service Worker:** Create the 2D MrBuck buck + dollar-sign halo SVG (`public/icon.svg`, `src/app/components/MrBuckBrand.tsx`), generate crisp raster PWA icons (`public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`), `public/manifest.webmanifest`, and allowlisted public-only `public/sw.js`.
4. **Task 4 — App Shell, Design Tokens, Auth/Vault Gate & Session Context:** Build `src/app/styles/tokens.css`, `src/app/styles/app.css`, `src/app/context/AppContext.tsx` (single `VaultService` + `LedgerVault` + `openPlanning` + `UiPrefsVault` + `onLock` memory-wipe lifecycle), `src/app/components/AppShell.tsx` (responsive 360/768/1440 navigation, skip link, offline banner, lock control), and `src/app/views/AuthGate.tsx` (setup, unlock, biometric, recovery key, staged backup restore, key-without-copy guidance).
5. **Task 5 — Spending-First Dashboard, Coverage & Quick Entry (`DASH-01`, `DASH-02`):** Implement `DashboardView.tsx`, `AccountCoveragePanel.tsx`, `WidgetCustomizerDialog.tsx`, and `QuickEntryDialog.tsx`. Wire every coverage action (import, confirm records, confirm no activity, snooze, dismiss) and verify zero incomplete cases display as confirmed cash.
6. **Task 6 — Budget Review & Inflows/Outflows with Editable Category Colours (`UX-01`, `UX-02`, `DASH-01`):** Implement `CategoryBadge.tsx`, `CategoryColourEditor.tsx`, `Charts.tsx` (accessible SVG horizontal/proportional charts + semantic tables), `BudgetReviewView.tsx`, and `CashFlowView.tsx` (review filters, ledger table without mascot, inline entry actions).
7. **Task 7 — Statements, Goals Simulator/Month Close, and Devices/Backup/Settings Views:** Implement `StatementsView.tsx` (Phase 4 + Phase 6 local AI), `GoalsView.tsx` (Phase 5 live deterministic simulator + profile + month close), and `SettingsView.tsx` (Phase 2 backups/reminders/security + Phase 7 direct/QR/file sync + optional AI model selector).
8. **Task 8 — Comprehensive Verification, Browser Visual/Accessibility QA & Independent Review:** Write Playwright E2E browser suite (`tests/browser/app-ui.browser.test.ts`) covering brand icons (32/64/192 px), responsive viewports (360/768/1440 px), `axe-core` WCAG 2.2 AA & colour contrast, keyboard navigation, category colour persistence across reload/restore/sync + identical/low-contrast colours, dashboard widgets/quick entry/filters/scenario comparison, all per-account coverage actions, lock state clearing, and zero plaintext leaks in storage/caches/URLs/logs. Visually inspect rendered screenshots via Playwright, fix any visual/layout/contrast defects, run full check suite + production build + independent subagent reviews (`08-REVIEW.md`), and complete `08-VERIFICATION.md`, `08-UAT.md`, `PR.md`, and handover docs.

## 5. Security & Privacy Threat Assessment

- **Plaintext memory on lock:** `AppContext` subscribes to `vault.onLock()` and immediately clears all React state (`ledger`, `plan`, `uiPrefs`, `activeSessions`, draft forms, QR codes, passwords) and reverts to `AuthGate`.
- **No sensitive URLs or caches:** Routing uses fixed view names only (`dashboard`, `budget`, `cashflow`, `statements`, `goals`, `settings`). `public/sw.js` caches ONLY allowlisted static public shell assets (same-origin GET, no query params, no private APIs/blobs).
- **Untrusted statement text:** Rendered strictly as React text nodes (no `dangerouslySetInnerHTML`); PDF passwords cleared immediately from state/refs after `readStatement`.
- **Content Security Policy:** Strict production headers/meta compatibility (no inline script execution, no remote fonts/CDNs, zero analytics/telemetry).
- **Deterministic financial boundary:** React components NEVER perform financial arithmetic; all totals, headroom, rollovers, and goal allocations come exclusively from `src/domain/`.

## 6. Risks & Rollback

- **Rollback:** All production UI lives in `index.html`, `public/`, `vite.config.ts`, `src/app/`, `src/domain/presentation.ts`, and `src/adapters/storage/ui-prefs-vault.ts`. Existing `src/test-harness/` and `experiments/phase1/` remain completely untouched, so reverting Phase 8 commits cleanly restores the exact Phase 7 baseline without touching vault, ledger, or planning schemas (`mrbuck-ui-prefs` is an optional encrypted preference record ignored by older readers).
