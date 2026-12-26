# Phase 8 · Interactive Visual, Screen-Reader & Mobile PWA UAT Runbook

**Status:** Optional human & physical-device spot-check (all automated Phase 8 Playwright Chrome, `axe-core` WCAG 2.2 AA, responsive 360/768/1440 px, and 32/64/192 px icon checks PASS in [08-VERIFICATION.md](08-VERIFICATION.md)).  
**Rule:** Use **synthetic financial data only**. Never enter real bank statements, real passphrases, or real balances.

## 1. Local Production Preview Setup (macOS Desktop)

1. From `~/Documents/mrbuck`, build and preview the production PWA on localhost:
   ```sh
   npm run build
   npm run preview
   ```
2. Open the printed `http://localhost:4178/` URL in a clean browser profile (Chrome or Safari).
3. Verify the browser address bar shows the MrBuck 2D buck favicon (`public/icon.svg`) and DevTools → Application → Manifest displays all 4 icons (`icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`) with `display: standalone`, `theme_color: #1A3D63`, `background_color: #F6FAFD`.

## 2. Interactive Walkthrough & Checklist

| Check | Steps | Expected Result | Status |
|---|---|---|---|
| **UAT-8.1 Brand & Shell (`UX-01`)** | Inspect the MrBuck buck icon at 32 px (header/favicon), 64 px (AuthGate), and 192 px (manifest/install prompt). Resize between `360 px`, `768 px`, and `1440 px`, plus `200%` browser zoom. | Buck silhouette and angled antler `$` signs stay sharp at all sizes. Zero horizontal scrollbar, zero clipped navigation buttons, zero obscured SGD figures. | Pending human check |
| **UAT-8.2 Keyboard & VoiceOver / TalkBack (`UX-01`)** | Tab from page top (`Skip to main content` appears). Use `ArrowLeft`/`ArrowRight` on AuthGate tabs. Open Quick Entry and Category Colour Editor, press `Escape`, and confirm focus returns to the trigger button. Navigate Dashboard, Budget Review, and Inflows & Outflows with VoiceOver (macOS `Cmd+F5` / iOS) or TalkBack. | Every form input, chart `<figure>`, scrollable table (`role="region"`), badge, and action button announces a clear, unique accessible name; focus rings stay clearly visible. | Pending human check |
| **UAT-8.3 Editable Category Colours (`UX-02`)** | Create a synthetic vault, click **Add starter categories**, add a few synthetic entries, open **Budget Review** and change two categories (`Food & Dining` and `Transport`) to `#FFFFF0`. Open **Inflows & Outflows**, change `Income & Salary` colour from the legend, reload the page, unlock, export an encrypted backup and restore it in a fresh profile, then click **Reset colour**. | Low-contrast notice appears for `#FFFFF0`; dark `#0A1931` outlines and distinct geometric symbols/patterns keep both categories distinguishable; colours match across Budget Review, Inflows, and Outflows after reload and restore, and reset cleanly. | Pending human check |
| **UAT-8.4 Spending-First Dashboard & Coverage (`DASH-01`, `DASH-02`)** | On Dashboard, verify **Plan headroom** appears first with `"not a confirmed cash balance"`. Customise widgets (reorder Goals above Quick Capture, hide Insights), reload, verify persistence, then reset layout. Exercise **Import** (confirms account pre-fills in Statements), **Snooze 7d**, **Dismiss**, **Confirm records**, and **No activity** across accounts. | Provisional badge stays visible whenever any account is incomplete, snoozed, dismissed, or plan is stale. No incomplete state is ever presented as confirmed cash. | Pending human check |
| **UAT-8.5 Offline Reload & Privacy Lock** | With DevTools Network tab open, toggle **Offline** and reload `http://localhost:4178/`. Unlock, inspect Dashboard, then click **Lock**. | Cached public app shell loads offline with zero CSP/console errors; clicking **Lock** immediately clears decrypted figures and returns to `Unlock MrBuck`. | Pending human check |

## 3. Optional Mobile Standalone PWA Check (iPhone Safari / Android Chrome)

If testing on a physical phone over a trusted LAN HTTPS origin (reusing the isolated test CA from earlier phases, never exposing a dev server):
1. Add MrBuck to the Home Screen (iOS Safari **Share → Add to Home Screen**; Android Chrome **Install app**).
2. Confirm the launcher icon renders cleanly inside rounded/maskable frames without clipping the antlers or `$` signs.
3. Launch standalone, verify touch targets (`>= 44px`), no iOS input auto-zoom on forms or month picker, and offline relaunch into `Unlock MrBuck`.
