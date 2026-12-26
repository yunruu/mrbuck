# Phase 8 · Technical & Design Research — Interface and Brand

**Date:** 2026-12-26  
**Scope:** UI architecture, design tokens, accessible data visualisation, brand artwork, responsive layouts, PWA shell boundaries, and dependency verification for `UX-01`, `UX-02`, `DASH-01`, `DASH-02`.

## 1. UI Framework & Toolchain Evaluation

| Criterion | Option A: React 19 + `@vitejs/plugin-react` v6 (Recommended) | Option B: Vanilla DOM TypeScript |
|---|---|---|
| **Alignment with approved `STACK.md`** | Matches approved first choice (`Strict TypeScript, React, Vite, service worker`). | Deviates from `STACK.md` without a failing constraint. |
| **Vite 8 compatibility** | `@vitejs/plugin-react@6.4.0` explicitly supports `vite@^8.0.0` (installed: `8.4.5`) and uses Oxc for React Refresh instead of Babel — minimal install footprint. | Native Vite 8 support. |
| **State & view complexity** | Clean declarative rendering across 7 stateful screens (unlock gate, spending-first dashboard with widget customisation + coverage banners, budget review, inflows/outflows, statement import, live 20-goal simulator, sync/settings) with safe automatic text escaping (XSS resistance for untrusted statement strings). | Imperative DOM patching becomes error-prone across live goal sliders, multi-filter tables, modal dialogs, and shared category colour updates. |
| **Portability (`src/domain/`)** | Zero impact on domain portability: `src/domain/**/*.ts` continues compiling under `tsconfig.domain.json` (`ES2023`, `types: []`, zero DOM/React). Only `src/app/` uses React. | Same portability. |
| **Bundle overhead** | `react@19.3.1` + `react-dom@19.3.1` (~58–60 kB gzip) — small relative to existing local crypto/PDF/XLSX adapters, and heavy views/adapters remain dynamically imported. | ~0 kB framework runtime. |
| **Licensing & maintenance** | `react@19.3.1` (MIT), `react-dom@19.3.1` (MIT), `@vitejs/plugin-react@6.4.0` (MIT), `@types/react@19.3.4` (MIT), `@types/react-dom@19.3.0` (MIT). | None. |

**Decision:** Adopt **React 19.3.1 + React DOM 19.3.1 + `@vitejs/plugin-react@6.4.0`** strictly confined to `src/app/`, preserving zero-DOM strict TypeScript in `src/domain/` and `src/vault/`. Add `axe-core@4.14.1` (MPL-2.0) as a **devDependency only** for automated WCAG 2.2 AA accessibility and colour-contrast auditing in Playwright Chrome tests.

## 2. Design System & CSS Architecture

Guided by W3C WCAG 2.2 specifications and **Modern Web Guidance** (`responsive-design`, `css-layout`, `color`, `forms`, `dialog`, `navbar`, `accessibility`):

- **Zero CSS framework dependency:** Author clean, modular CSS with native CSS custom properties (`:root` design tokens), CSS Grid/Flexbox, `@container` queries for component-driven responsiveness, dynamic viewport units (`dvh`/`dvw`), and `clamp()` typography (keeping max ≤ 2.5× min so 200% browser zoom satisfies WCAG 1.4.4 Resize Text).
- **No external web fonts / zero CDN leaks:** Use a crisp system sans-serif stack (`"Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` — local OS fonts only, zero outbound Google Fonts requests!) with `font-variant-numeric: tabular-nums lining-nums` on every currency figure so SGD columns align cleanly.
- **Colour token discipline & WCAG 2.2 contrast audit (calculated relative luminance):**
  - `#0A1931` on `#F6FAFD`: **16.73:1** (AAA normal text)
  - `#0A1931` on `#FFFFFF`: **17.61:1** (AAA normal text)
  - `#1A3D63` on `#F6FAFD`: **10.58:1** (AAA normal text)
  - `#1A3D63` on `#FFFFFF`: **11.14:1** (AAA normal text)
  - `#F6FAFD` on `#1A3D63`: **10.58:1** (AAA button text)
  - `#2C5278` (derived accessible secondary text token) on `#F6FAFD`: **7.57:1** (AAA — replaces `#4A7FA7` for body/muted text, since `#4A7FA7` on `#F6FAFD` is `4.10:1` < `4.5:1`!).
  - `#4A7FA7` on `#F6FAFD`: **4.10:1** — strictly reserved for non-text graphical accents, borders, and large headings/icons (≥ 3:1 WCAG 1.4.11).
  - Semantic status tokens (all verified ≥ 4.5:1 text and ≥ 3:1 borders):
    - Positive / on-track: text `#0E5A3E` on `#E8F7F0` (> 7:1), border `#1B7A56` (> 4.5:1).
    - Provisional / warning: text `#7A4100` on `#FFF6E0` (> 7:1), border `#B46200` (> 4.1:1).
    - Shortfall / danger: text `#8E1B24` on `#FDECEF` (> 7:1), border `#B92532` (> 5.1:1).
- **Accessible interaction patterns (Modern Web Guidance):**
  - **Modals:** Native `<dialog>` opened with `showModal()`, `aria-labelledby`, `overscroll-behavior: contain` on `dialog:modal` and `dialog::backdrop`, `autofocus` on the safe Cancel button for destructive confirmations, no redundant `role="dialog"`/`aria-modal`.
  - **Landmarks & Skip Link:** Single `<header>`, `<nav aria-label="Primary">` (single semantic navigation list adapting cleanly between mobile bottom/drawer nav and desktop sidebar/header), `<main id="main-content">`, single `<h1>` per active view, skip link `<a href="#main-content" class="skip-link">Skip to main content</a>`, `aria-current="page"` with non-colour indicator (solid accent bar + bold weight + icon).
  - **Touch targets & forms:** Minimum `44px–48px` hit targets, `font-size: max(1rem, 1em)` on inputs to prevent iOS auto-zoom, explicit `<label for="...">`, `aria-describedby` for hints/errors, `inputmode="decimal"` for SGD amounts, `autocomplete="current-password"` / `"new-password"` on passphrase inputs (never blocking paste).
  - **Motion & High Contrast:** Respect `@media (prefers-reduced-motion: reduce)` and `@media (forced-colors: active)` (system border/outline fallbacks so charts, badges, and focus rings remain clear).

## 3. Financial Data Visualisation & Editable Category Colours (`UX-02`)

**Library evaluation:** Evaluated Recharts, Chart.js, and custom semantic SVG charts.
- **Decision:** Build **custom zero-dependency accessible SVG charts** (budget planned-vs-actual grouped horizontal bars, inflow/outflow proportional category breakdown bars & segmented composition ring/bars) inside `<figure>` with `<figcaption>` and a paired semantic `<table>` (visible or toggleable) for assistive technology.
- **Why:** Zero extra bundle weight or dependency vulnerabilities; deterministic control over every pixel at 360 / 768 / 1440 px; exact enforcement of WCAG 1.4.11 non-text contrast for arbitrary user-selected hex colours!
- **Handling low-contrast & identical custom colours (`UX-02`):**
  - Implement pure WCAG 2.x relative luminance & contrast ratio math (`contrastRatio(hexA, hexB)`) in `src/domain/presentation.ts`.
  - All 4 PRD starter accents (`#FFD65A` yellow 1.43:1, `#FFA6C9` pink 1.84:1, `#87DFB8` mint 1.69:1, `#C6B5FF` lilac 1.94:1) have `< 3:1` contrast against `#FFFFFF`/`#F6FAFD`. Therefore, EVERY chart bar, donut segment, swatch, and category chip renders:
    1. A **`#0A1931` (`16.7:1`) outline/stroke** (`1.5px–2px`) whenever `contrastRatio(colour, surface) < 3.0`, guaranteeing ≥ 3:1 boundary contrast (WCAG 1.4.11) even if the user chooses `#FFFFFF` or `#F6FAFD`!
    2. **Accessible text colour selection** (dark `#0A1931` vs light `#F6FAFD`) computed dynamically for any pill/badge carrying text over a category colour, OR neutral high-contrast `#FFFFFF`/`#F6FAFD` pill surfaces with a bordered colour+symbol swatch and `#0A1931` text (guaranteed 16.7:1 text contrast regardless of custom colour!).
    3. A **deterministic geometric symbol & SVG pattern** (`●`, `▲`, `■`, `◆`, `✚`, `★`, `▼`, `⬟` + SVG hatch/dot/stripe pattern) derived from the stable category ID (never from colour!). Thus two categories assigned the exact same colour remain visually and programmatically distinct, and aggregation always groups strictly by category ID.
    4. **Live preview & contrast notice** inside the category colour picker so users see how the colour looks on a bar, chip, and legend before saving or resetting.
- **Persistence across reload, restore, and sync:**
  - Category `colour` is already a first-class validated `#RRGGBB` field on `Category` in `src/domain/categories.ts` and persisted in the encrypted `mrbuck-ledger` journal!
  - Saving a colour commits `{ type: 'category', id, name, parent, colour }` via `LedgerVault.commit(..., true)` (with explicit user action).
  - Resetting a colour restores the PRD starter default (`transport -> #FFD65A`, `food -> #FFA6C9`, `health -> #87DFB8`, `shopping -> #C6B5FF`) or passes `colour: null` (`#C6B5FF`) for custom categories.
  - Because `mrbuck-ledger` is encrypted in Dexie, exported in `MRBKBAK1` backups, and replicated via `src/adapters/replication/replica.ts`, colour edits and resets automatically survive reload, encrypted backup/restore, and device sync!

## 4. Brand Mark & PWA Packaging (`UX-01`)

- **Vector mark (`MrBuckMark` & `public/icon.svg`):** Custom minimal flat 2D geometric SVG on a `192×192` viewBox:
  - Soft blue rounded tile (`#F6FAFD` / `#B3CFE5` ring for `any` icon, full-bleed `#1A3D63` background with generous 20% safe-zone inset for `maskable` icon).
  - Cute young buck silhouette in `#1A3D63` with rounded face, friendly ears, clean minimal branching antlers, warm light inner-ear/muzzle accents in `#B3CFE5` / `#F6FAFD`, calm eyes (`#0A1931` / `#F6FAFD`), and a clearly separated floating oval halo above the head (`#4A7FA7` / `#FFD65A` ring accent) carrying a bold, legible `$` sign.
  - Verified visually by rendering at **32×32, 64×64, and 192×192** in headless Chrome and inspecting screenshots!
  - Also export crisp PNGs (`public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`) alongside `public/icon.svg` in `public/manifest.webmanifest` (`display: standalone`, `theme_color: "#1A3D63"`, `background_color: "#F6FAFD"`).
- **Allowlisted Service Worker (`public/sw.js`):**
  - Strictly caches ONLY same-origin `GET` requests for versioned public shell assets (HTML, JS/CSS bundles, manifest, icons — never query strings, never API/signalling paths, never statement files or private URLs).
  - Matches `ARCHITECTURE.md` trust boundaries: distinguishes public app shell from private encrypted IndexedDB vault; never caches private data; defers activation/upgrade if needed.

## 5. Dashboard Preferences & Per-Account Coverage Storage (`DASH-01`, `DASH-02`)

- **Portable presentation domain (`src/domain/presentation.ts`, compiled under `tsconfig.domain.json`):**
  - Pure deterministic functions for:
    - WCAG luminance, contrast ratio, low-contrast outline flag, and deterministic category symbol/pattern assignment.
    - Starter category defaults & reset colour resolution.
    - Dashboard widget configuration (`headroom`, `coverage`, `quick-entry`, `goals`, `insights`) with validation, reordering, toggle visibility, and reset to defaults.
    - Per-account coverage & freshness projection (`evaluateAccountCoverage`): derives per-month status (`complete`, `needs-import`, `needs-confirmation`, `confirmed-records`, `confirmed-no-activity`, `snoozed`, `dismissed`, `has-unresolved`) from `Ledger` + `Plan` + `UiPreferences`, and computes `isProvisional` so **zero incomplete, snoozed, dismissed, estimated, or unverified cases are ever displayed as confirmed cash**.
    - Budget review & inflow/outflow category aggregations strictly derived from `Ledger` + `Plan` (zero duplicated math in React components!).
- **Encrypted local preference adapter (`src/adapters/storage/ui-prefs-vault.ts`):**
  - Stores validated `UiPreferences` (widget order/visibility, per-month account coverage confirmations/snoozes/dismissals) in `VaultService` under `collection: 'preference'`, opaque `id: 'mrbuck-ui-prefs'` (zero financial text in IndexedDB keys/metadata, encrypted at rest, automatically included in encrypted backups).
  - Clears all in-memory state immediately on `vault.onLock()`.

## 6. Sources & Verification References

- React 19 & Vite 8 (`@vitejs/plugin-react` v6 with Oxc): [vite.dev](https://vite.dev/), [react.dev](https://react.dev/)
- W3C WCAG 2.2 (1.4.1 Use of Color, 1.4.3 Contrast Minimum 4.5:1, 1.4.4 Resize Text, 1.4.10 Reflow, 1.4.11 Non-text Contrast 3:1, 2.4.7 Focus Visible, 2.5.8 Target Size): [w3.org/TR/WCAG22](https://www.w3.org/TR/WCAG22/)
- MDN Web App Manifest (`icons`, `purpose: "maskable"`) & Service Worker allowlists: [developer.mozilla.org](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- Modern Web Guidance corpus retrieved during research: `responsive-design`, `dialog`, `accessibility`, `color`, `navbar`, `forms`.
