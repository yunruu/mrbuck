# feat(ui): Implement Phase 8 MrBuck spending-first PWA, brand identity, and editable category colours

## Summary

- **Brand & Accessible PWA Shell (`UX-01`):** Added the production React 19 + Vite 8 PWA (`index.html`, `vite.config.ts`, `public/manifest.webmanifest`, allowlisted network-first/cache-first `public/sw.js`, and 2D MrBuck buck + angled antler `$` SVG/PNG/maskable icons). Implemented calm blue shell tokens (`#0A1931`, `#1A3D63`, `#4A7FA7`, `#B3CFE5`, `#F6FAFD`) with accessible secondary text (`#2C5278`, 7.57:1) and border tokens (`#6B8EAD`, 3.27:1), local system fonts only, and responsive 360 / 768 / 1440 px navigation with WAI-ARIA tabs, native `<dialog>` modals, and keyboard-scrollable tables.
- **Editable Category Colours (`UX-02`):** Added zero-DOM portable presentation domain (`src/domain/presentation.ts`) providing WCAG 2.x contrast math, automatic `#0A1931` outlines below 3:1 across canvas/card/track surfaces, deterministic per-category symbols and non-distorting CSS patterns, and consistent colour editing/resetting across **Budget Review**, **Inflows**, and **Outflows** persisting across reload, encrypted backup/restore, and paired-device sync.
- **Spending-First Dashboard & Coverage (`DASH-01`, `DASH-02`):** Connected all Phases 2–7 production services (`VaultService`, `LedgerVault`, statement worker/review, deterministic planning/20-goal simulator/month close, on-demand local WebGPU AI, and direct/QR/file replication) with zero duplicated financial math in React. Implemented encrypted widget customisation (`src/adapters/storage/ui-prefs-vault.ts`), quick manual entry, review filters, scenario comparison, and full per-account coverage workflows (`Import`, `Confirm records`, `No activity`, `Snooze 7d`, `Dismiss`) ensuring zero incomplete cases ever display as confirmed cash.

## Verification

- [x] `npm run check` PASS (`tsconfig.json`, zero-DOM `tsconfig.domain.json`, isolated `experiments/phase1`)
- [x] `npm test` PASS (`19/19` files, `110/110` tests, including 9 new Phase 8 presentation, encrypted UI prefs, and colour-sync tests)
- [x] `MRBUCK_MODEL=experiments/phase1/.local npm run test:browser -- --reporter=verbose` PASS (`7/7` files, `11/11` tests, `0` skipped in Chrome `159.0.8154.113`, including `0` `axe-core` WCAG 2.2 AA violations across 14 view/dialog states, 32/64/192 px icon checks, 360/768/1440 px responsive checks, identical/low-contrast `#FFFFF0` colour E2E across reload/restore/reset, and production `vite preview` strict CSP + `/sw.js` offline reload)
- [x] `npm run test:phase1` PASS (`15/15` tests; `experiments/phase1/` untouched)
- [x] `npm audit` PASS (`0` vulnerabilities); `npm run build` (`349 ms`) & `npm run build:sync` (`259 ms`) PASS
- [x] Two independent subagent reviews (Security/Architecture + UX/Accessibility) completed and all CRITICAL/HIGH/MEDIUM/LOW findings resolved ([08-REVIEW.md](08-REVIEW.md))
- [ ] Optional human VoiceOver/TalkBack & physical mobile PWA install spot-check ([08-UAT.md](08-UAT.md))
- [ ] Carried-forward earlier physical postponements (Phase 1 Tests 4–7, optional Phase 2 Touch ID, Phase 5 physical 20-goal timing, Phase 6 mobile Gate 2, Phase 7 physical reconnect/mobile-network checks) remain unchanged and unwaived.

## Review and Rollback

See [08-VERIFICATION.md](08-VERIFICATION.md), [08-REVIEW.md](08-REVIEW.md), and [measurements.json](measurements.json). Phase 8 adds `index.html`, `public/`, `vite.config.ts`, `src/domain/presentation.ts`, `src/adapters/storage/ui-prefs-vault.ts`, and `src/app/` without modifying existing vault, ledger, planning, or replication schemas (`mrbuck-ui-prefs` is an optional encrypted preference record). Existing `src/test-harness/` and `experiments/phase1/` remain intact, allowing clean rollback if needed. **Phase 9 remains unauthorised.**
