# Phase 8 · Context and Scope — Interface and Brand

**Status:** Authorised on 2026-12-26 from `origin/main` (`c2b711c`, containing merged Phase 7 PR #7 `0619aa7` and PR #9 `c2b711c`; PR #8 targeting `yunru/device-replication` remains open and untouched).  
**Branch:** `yunru/interface-and-brand` (same-name upstream and push destination on `origin`).  
**Requirements in scope:** `UX-01`, `UX-02`, `DASH-01`, `DASH-02`.

## 1. Approved Requirements & Measurable Acceptance Criteria

| ID | Requirement ([REQUIREMENTS.md](../../REQUIREMENTS.md)) | Roadmap Acceptance Criteria ([ROADMAP.md](../../ROADMAP.md)) |
|---|---|---|
| **UX-01** | Show MrBuck with a simple, cute, modern 2D buck and dollar-sign halo. Use a blue shell and brighter accents in budget review and inflow/outflow charts. | Review the buck, dollar-sign halo and wordmark at **32, 64 and 192 px** for the icon and layouts at **360, 768 and 1440 px**. Zero clipped controls or obscured amounts. Keyboard navigation and screen-reader labels verified. |
| **UX-02** | Users can change and reset each category's colour. Apply it consistently across charts, legends and reviews, including after sync and restore. Use text or symbols alongside colour. | Verify every category can change and reset colour in **budget**, **inflow** and **outflow** views after **reload**, **restore** and **sync**. Test **identical colours** and **low-contrast choices**. Require visible labels, **4.5:1** ordinary text contrast and **3:1** meaningful graphic contrast. |
| **DASH-01** | Show spending headroom first, then goals, contextual insights and configurable widgets. Separate detailed views for budget review and inflows/outflows from the main dashboard. | Demonstrate **widget changes** (reordering/visibility), **quick entry**, **review filters**, **scenario comparison**, and separate detailed **Budget Review** and **Inflows & Outflows** views. |
| **DASH-02** | Show per-account freshness and coverage. Let users import, confirm records or no activity, defer or dismiss a reminder, and identify provisional figures when data is incomplete. | Demonstrate **per-account coverage states** and exercise **import**, **confirm**, **no activity**, **snooze** and **dismiss**. **Zero incomplete cases displayed as confirmed cash.** |

## 2. Visual Identity & Brand Constraints ([PRD.md](../../PRD.md))

- **Mascot & mark:** Friendly young buck with a rounded face, simple branching antlers, and a floating oval halo carrying a single `$` sign. Modern flat 2D silhouette, restrained expression, minimal interior detail, halo clearly separated from antlers. Tested for legibility at **32 px, 64 px, and 192 px**.
- **Mascot placement rule:** Use for welcome, onboarding, empty-state encouragement, and positive milestones. **Keep it out of dense transaction tables and sensitive shortfall/deficit messages.**
- **Approved shell palette:**
  - `#0A1931` — Primary type, aligned figures, dark outlines (16.73:1 vs `#F6FAFD`, 17.61:1 vs `#FFFFFF`).
  - `#1A3D63` — Primary buttons, active navigation, buck silhouette (10.58:1 vs `#F6FAFD`, 11.14:1 vs `#FFFFFF`).
  - `#4A7FA7` — Secondary graphics and large visual accents (4.10:1 vs `#F6FAFD` — **never** used for ordinary small body text; meets ≥ 3:1 non-text graphic contrast).
  - `#B3CFE5` — Selected surfaces, illustration details, subtle chart tracks/fills.
  - `#F6FAFD` — Main background and light text on dark primary buttons.
- **Editable category starting palette (reserved for budget review & inflow/outflow charts/tags):**
  - Transport yellow `#FFD65A`
  - Food pink `#FFA6C9`
  - Health mint `#87DFB8`
  - Shopping lilac `#C6B5FF` (also the `Catalog` fallback colour in `src/domain/categories.ts`)
- **Non-colour redundancy:** Preserve category identity across budget, inflow, and outflow views. Always display explicit signs (`+` / `−`), direction labels, visible category names, and distinct category symbols/patterns alongside colour. Add high-contrast dark outlines (`≥ 3:1`) automatically when a custom colour has low contrast against its background.

## 3. Existing Production Services (Phases 2–7) vs Test Harnesses

### Existing production layers to connect directly (no duplicated financial math)
- **Vault & Security (Phase 2 — `src/vault/`, `src/adapters/crypto/`, `src/adapters/storage/dexie-vault-storage.ts`, `src/adapters/biometric/`):**
  - `VaultService`: passphrase setup/unlock, Argon2id calibration, recovery key unlock, optional WebAuthn PRF enrolment/unlock, inactivity auto-lock & `onLock`, encrypted backup export/staged restore (`MRBKBAK1`), backup reminder evaluation/snooze/dismiss, recovery guidance (`diagnoseRecovery`).
- **Ledger & Categories (Phase 3 — `src/domain/ledger.ts`, `src/domain/categories.ts`, `src/adapters/storage/ledger-vault.ts`):**
  - `Ledger` + `LedgerVault`: accounts (`manual` | `statement` | `hybrid`), entries (`recorded` | `predicted`), edits, splits conserving integer minor units, reversals, transfer links, categories with validated `#RRGGBB` `colour` (defaults/resets to `#C6B5FF` on `null`), aliases, rules, learned classifications, `reviewQueue()`, `missingSettlements()`, `totals()`.
- **Statement Ingestion (Phase 4 — `src/domain/ingestion/`, `src/adapters/statements/`):**
  - `readStatement` (disposable worker for CSV, XLSX, text PDF, password-protected text PDF), `detect`, `extract` (DBS/POSB, OCBC, UOB + assisted mapper), `preview`, `openReview` (atomic monthly approval, undo detach/unlink).
- **Financial Planning (Phase 5 — `src/domain/planning/`, `src/adapters/storage/planning-vault.ts`):**
  - `propose`, `prefills`, `allocate`, `closing`, `openPlanning` (lower-quartile income baseline, commitments, flexible budgets, rollover, 20-goal simulator, provisional flags, stale-proposal detection, month close & reopen).
- **Embedded Intelligence (Phase 6 — `src/domain/advice.ts`, `src/adapters/intelligence/`):**
  - `unresolved`, `categoryRequest`, `explanationRequest`, `decode`, `describe`, `infer` (on-demand local WebGPU worker, SHA-256 verified files, immediate worker termination, model-free fallback).
- **Device Replication (Phase 7 — `src/domain/replication.ts`, `src/adapters/replication/`):**
  - `openReplica`, `startReplication`, QR pairing & code comparison, direct WebRTC sync, revocation, encrypted `.mrbuck` file export/import fallback, incoming change review & conflict resolution.

### Test harnesses kept separate from the production UI
- `experiments/phase1/` — Phase 1 offline feasibility lab. **Must remain completely untouched** (`npm run test:phase1` stays green).
- `src/test-harness/` (`vite.harness.config.ts`, `vite.sync.config.ts`) — Existing developer verification harnesses used by Phases 2–7 browser regression tests (`tests/browser/`). Keep intact so all existing browser regression tests continue passing without modification.
- **New production PWA shell:** Root `index.html`, `public/` (brand icons, `manifest.webmanifest`, `sw.js`), `vite.config.ts`, `src/app/` (React 19 strict-TS production UI), `src/domain/presentation.ts` (portable UI projection, contrast math, category symbols, account coverage & widget state), and `src/adapters/storage/ui-prefs-vault.ts` (encrypted `preference` persistence for widget layout and per-month account coverage reviews).

## 4. Carried-Forward Postponements (Not Passed, Not Waived)

All previously postponed physical-device checks remain tracked in [`.planning/STATE.md`](../../STATE.md):
- Phase 1 UAT Tests 4–7 (physical iPhone 17, midrange Android, shared Wi-Fi two-device pairing, restricted/relay-only network).
- Optional Phase 2 physical Mac Touch ID verification (`02-UAT.md`).
- Phase 5 physical 20-goal `p95` timing (`05-UAT.md`).
- Phase 6 physical mobile Gate 2 on iPhone Safari and midrange Android Chrome (`06-UAT.md`).
- Phase 7 physical-device reconnect and separate mobile-network verification (`07-UAT.md`).

## 5. Risks & Explicit Scope Exclusions

- **Risks:**
  1. Category colours picked by users can have very low contrast (e.g., yellow `#FFD65A` or white `#FFFFFF`) against `#F6FAFD`/`#FFFFFF` or duplicate another category's colour — mitigated by deterministic WCAG contrast checks, automatic high-contrast borders, distinct SVG pattern/symbol badges, and visible labels.
  2. Browser storage is evictable and unlocked React state holds decrypted projections — mitigated by subscribing to `vault.onLock()` to clear all decrypted view state immediately, cancelling open sessions/workers on lock/pagehide, and surfacing backup reminders prominently.
  3. Bundle bloat or breaking `tsconfig.domain.json` portability — mitigated by keeping `src/domain/` 100% React/DOM-free, lazy-loading heavy adapters (PDF/XLSX parser, QR encoder/decoder, AI worker), and measuring built bundle size.
- **Explicitly out of scope for Phase 8:**
  - Phase 9 (`SEC-03` full release privacy/network audit, 10-beginner usability study, public deployment, release sign-off).
  - v2 features (`EXT-01`..`EXT-04`: investments, CPF, net worth, OCR, conversational assistant).
  - Any edits to `experiments/phase1/` or modifying/merging PR #7 or PR #8.
