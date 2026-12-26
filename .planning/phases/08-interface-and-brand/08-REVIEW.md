# Phase 8 · Independent Review Report — Interface and Brand

**Date:** 2026-12-26  
**Branch:** `yunru/interface-and-brand`  
**Reviewers:** Two independent specialised read-only subagents:
1. **Security, Privacy, Architecture & Code Quality Reviewer** (`ffaa0f8f-6680-4b79-bc42-729e3f51822e`)
2. **UI/UX, WCAG 2.2 AA Accessibility, Responsive Layout & Requirements Reviewer** (`8eb2e269-eed4-4ee7-8ceb-29ccc221854a`)

## 1. Security, Architecture & Code Quality Findings

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| **S-H1** | HIGH | `window.__MRBUCK_APP_TEST__` KDF-floor bypass (`allowTestFloor`) reachable in production builds (`AppContext.tsx`). | **RESOLVED** — Gated behind `!import.meta.env.PROD` so Vite dead-code-eliminates test hooks from production builds. |
| **S-H2** | HIGH | `DashboardView` local AI WebGPU worker (`infer`) lacked abort ref, Cancel button, and unmount/lock abort cleanup. | **RESOLVED** — Stored `aiAbortRef`, added Cancel AI button, aborted on unmount/lock, guarded state updates against aborted signals. |
| **S-H3** | HIGH | Incomplete cleanup/zeroisation of `StagedBackupRestore.suppliedRecoveryKeyBytes`, `AuthGate` typed secrets on tab switch/`pagehide`, `SettingsView` QR canvas expiry/clear + pending `confirm()` promise, and `AppContext` `error` on lock. | **RESOLVED** — Zeroed `suppliedRecoveryKeyBytes` on cancel/tab switch/mode change/`pagehide`/unmount; cleared `AuthGate` secrets on tab switch & `pagehide`; added 2-minute QR expiry + `clearRect` + `decisionRef.current?.(false)` on unmount/`pagehide`; cleared `error` in `wipeDecryptedState()`. |
| **S-H4** | HIGH | `public/sw.js` omitted `.mjs` (blocking offline `pdf.worker.min-*.mjs`), pinned `/` & `/index.html` cache-first permanently, unconditionally ran `skipWaiting()`/`clients.claim()`, and didn't reject HTML fallbacks on asset routes. | **RESOLVED** — Added `mjs` to `/assets/` allowlist, switched navigation shell to network-first with cache fallback, validated `status === 200` + `type === 'basic'` + non-HTML `Content-Type` on asset routes, removed forced `skipWaiting()`/`clients.claim()`. |
| **S-H5** | HIGH | `GoalsView` silently dropped `profile.history` and `profile.windfalls` when building `draftProfile`. | **RESOLVED** — Preserved `info.current?.profile.history` and `windfalls` in `draftProfile`. |
| **S-H6** | HIGH | `BudgetReviewView` duplicated balance math in React and falsely marked paid commitments as "Over budget" because `plan.categories` omits commitment categories. | **RESOLVED** — Added pure `budgetReviewProjection()` in `src/domain/presentation.ts` separating commitments (`profile.commitments`) from flexible budgets; removed inline financial math from React. |
| **S-H7** | HIGH | `AppContext.commitLedgerChanges` re-read latest revision, bypassing optimistic concurrency checks. | **RESOLVED** — Passed `expectedRevision ?? ledgerRef.current?.revision` into `LedgerVault.commit()`. |
| **S-H8** | HIGH | `CashFlowView` auto-mutated ledger on category `<select onChange>` (`scope: 'remember'`) and one-click Reverse/Unlink without confirmation. | **RESOLVED** — Replaced auto-save `<select>` with explicit `Once` / `Remember` approval buttons and added native `<ModalDialog>` confirmations for Reverse and Unlink. |
| **S-H9** | HIGH | `StatementsView` ignored `activeMonth` changes while a review session was open. | **RESOLVED** — Tracked `reviewMonth`, re-previewed/invalidated cleanly when `activeMonth` changes, and blocked approval unless `reviewMonth === activeMonth`. |
| **S-M1** | MEDIUM | Cross-month reversals caused double-minus (`−−S$`), dropped refund slices, or `0%` shares. | **RESOLVED** — Preserved signed slices in `cashFlowBreakdown`, computed shares against positive gross, removed manual `−`/`+` prefixing on top of `formatSgd`. |
| **S-M2** | MEDIUM | `evaluateAccountCoverage` ignored `planView.reassess` and defaulted `profile = null` past estimated-facts check. | **RESOLVED** — Added `reassess` parameter forcing `isProvisional = true` and required `profile !== null` before overriding `plan.provisional`. |
| **S-M3** | MEDIUM | Async race conditions on rapid month switch in `AppContext.loadUnlockedData()` and `GoalsView.loadSession()`. | **RESOLVED** — Added monotonic sequence counters (`loadSeqRef`) cancelling/discarding superseded async loads. |
| **S-M4** | MEDIUM | Stale-closure lost updates in `saveUiPrefs` and swallowed errors in `WidgetCustomizerDialog`. | **RESOLVED** — Upgraded `saveUiPrefs` to functional `(prev) => next` updaters against `uiPrefsRef.current` and surfaced errors via `reportError`. |
| **S-M5** | MEDIUM | `StatementsView` formatted unsettled foreign-currency rows as SGD (`S$`). | **RESOLVED** — Added shared `formatMoney()` in `src/domain/presentation.ts` used in both `StatementsView` and `CashFlowView`. |
| **S-M6** | MEDIUM | `QuickEntryDialog` stale `account`/`posted` and `Math.abs()` silently flipping negative amounts. | **RESOLVED** — Synced `account`/`posted`/error on dialog open, defaulted to `accounts[0] ?? '__new__'`, rejected negative inputs explicitly in both `QuickEntryDialog` and `GoalsView`. |
| **S-M7** | MEDIUM | Restore-mode mismatch after staging, unhandled `createImageBitmap`/QR errors, stale `selectedPeer` after revoke, stale settings inputs. | **RESOLVED** — Cleared staged restore on mode/secret change, checked `staged.usedCredentialKind`, wrapped QR encode/decode in `try/catch`, added revoke confirmation modal & active-peer reset, synced settings inputs via `useEffect`. |
| **S-M8** | MEDIUM | Browser tests omitted `localStorage`/`sessionStorage`/`caches` checks and production CSP/SW preview verification; CSP lacked `form-action 'self'`. | **RESOLVED** — Added `form-action 'self'` to `vite.config.ts` CSP, added storage/cache assertions and a built `vite preview` CSP + SW + offline reload test in `tests/browser/app-ui.browser.test.ts` (pending re-run in next session). |
| **S-L1..L3** | LOW | Dead `createdRecoveryKey` branch in `AuthGate`; plain-object prototype-key risk in `accountCoverage`; duplicate `<h1>` in `ModalDialog`; render-time `Date.now()` in `AccountCoveragePanel`; untracked `.vitest/`. | **RESOLVED** — Removed dead branch, used `Object.create(null)` + `Object.hasOwn()`, changed dialog title to `<h2>`, moved timestamps into click handlers, added `.vitest/` to `.gitignore`. |

## 2. UI/UX, Accessibility & Requirements Findings

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| **U-C1** | CRITICAL | `QuickEntryDialog` stale state caused phantom `'Cash Wallet'` creation and wrong-month entries. | **RESOLVED** (see S-M6). |
| **U-C2** | CRITICAL | `GoalsView` silently dropped `profile.history` and `profile.windfalls`. | **RESOLVED** (see S-H5). |
| **U-H1** | HIGH | `AuthGate` `role="tablist"` missing `role="tabpanel"`, `aria-controls`, roving `tabIndex`, and ArrowLeft/ArrowRight/Home/End keys. | **RESOLVED** — Implemented full WAI-ARIA Tabs pattern in `AuthGate.tsx`. |
| **U-H2** | HIGH | Conditionally unmounting `<CategoryColourEditor>` broke native `<dialog>` focus restoration. | **RESOLVED** — Kept `<ModalDialog>` mounted while keying the inner form per category; browser focus return verified. |
| **U-H3** | HIGH | `.table-scroll` containers lacked `tabIndex={0}` / `role="region"` for keyboard horizontal scrolling at 360px/768px. | **RESOLVED** — Added `tabIndex={0} role="region" aria-label="..."` on all scrollable tables. |
| **U-H4** | HIGH | `DashboardView` showed empty-state mascot on approved plans with `headroom === null` even during shortfall. | **RESOLVED** — Separated `activePlan === null` from `activePlan !== null && headroom === null` (shows `"Baseline needed"`, provisional/shortfall alerts, and no mascot). |
| **U-H5** | HIGH | `BudgetReviewView` flagged paid commitments as over budget. | **RESOLVED** (see S-H6). |
| **U-H6** | HIGH | Starter categories `bills` (`#4A7FA7`) and `salary` (`#7CC6FE`) missing from `CATEGORY_STARTER_COLOURS`. | **RESOLVED** — Added both to `CATEGORY_STARTER_COLOURS` and referenced directly in `addStarterCategories()`. |
| **U-H7** | HIGH | `evaluateColourAccessibility` omitted `#E6F0F8` planned-bar track contrast check. | **RESOLVED** — Included `BRAND_PALETTE.tintSoft` (`#E6F0F8`) in `needsOutline` (< 3.0:1). |
| **U-H8** | HIGH | Visually-hidden file inputs inside `<label className="btn">` popped out on Tab focus (`SettingsView`). | **RESOLVED** — Replaced with native `<button type="button">` triggering `<input type="file" hidden />`. |
| **U-M1..M8** | MEDIUM | Duplicate `<h1>` in `ModalDialog`; comma/rounding slider bug in `GoalsView`; `WidgetCustomizerDialog` headroom pin mismatch; stretched SVG patterns; 320px/200% zoom nav wrapping; `month` input 14px font-size & `--mb-border` contrast; space-containing IDs & repeated button accessible names; `Import` button not pre-filling account. | **RESOLVED** — Fixed all 8 items (non-distorted CSS pattern fills, `headroom` pinned at index 0, `minor()` + `Math.floor` slider, 3-col narrow nav fallback, `1rem` month input, `#6b8ead` border token, space-free IDs + visually-hidden context labels, `pendingImportAccount` prefill). |
| **U-L1..L4** | LOW | Minor live-region `aria-atomic`, redundant double border on legend chips, redundant `No activity` on confirmed-records. | **RESOLVED** — Scoped `aria-atomic` to text span, added `.legend-chip-btn`, hid `No activity` when already confirmed. |

## 3. Re-Verification Status (Pending Continuation in Next Session)

- **Already re-verified PASS after fixes:** `npm run check`, `npm test` (`19/19` files, `110/110` tests), `npm run test:phase1` (`15/15`), `npm audit` (`0` vulnerabilities), `npm run build` (`343 ms`), `npm run build:sync` (`253 ms`).
- **Pending in next session:** Re-run `npm run test:browser` (including the expanded `tests/browser/app-ui.browser.test.ts` with 32/64/192 px icon checks, 360/768/1440 `axe-core`, inflow colour edit/reset, PDF import, and production CSP/SW offline reload), inspect final updated screenshots, then write `08-VERIFICATION.md`, `08-UAT.md`, `measurements.json`, `PR.md`, and update `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md`, `.planning/ARCHITECTURE.md`, `AGENTS.md`, and `README.md`.
