# MrBuck

**Project brief · 22 December 2026 · Phase 2 authorised (Phase 1 mobile/network UAT Tests 4–7 postponed)**

## What This Is

MrBuck is a private, installable web app for people who want to budget but struggle to start, especially when their income and spending span several accounts. A user can turn a month of statements into a reviewed ledger, see how much is available to spend and decide how to meet competing goals. The app explains proposals on the user's device. The user controls every financial change.

## Core Value

Help a beginner answer “What can I spend and still meet my goals?” with a plan they can verify, adjust and trust, without entering every purchase or sending financial information to a server.

## Business Context

Start in Singapore with SGD, across mobile and desktop browsers. Target zero recurring infrastructure cost at MVP usage. No revenue model or guaranteed free capacity has been established. The strongest test of value is a user completing a second monthly review with less categorisation work, an accurate ledger and a plan they understand. Evaluate with consented local tests and synthetic fixtures. Do not collect financial telemetry.

## Requirements

### Validated

None yet. Interview decisions define scope. User testing, hardware measurements and technical verification remain outstanding.

### Active

#### First session and privacy

- [ ] Make initial security setup mandatory and brief. Encrypt sensitive records, rules and AI outputs locally. Support optional biometric unlock on compatible devices, a recovery key, configurable backup reminders, encrypted export and tested restore. Explain that recovery requires surviving ciphertext.
- [ ] On the primary device, require a compatible open-source model from Hugging Face. Check capabilities, explain storage and download costs, validate installation and provide actionable failure guidance. Never use remote inference. Protect access to existing records and backups if model storage is later lost.
- [ ] Let users skip onboarding questions, enter estimates and edit their profile anytime. Ask progressively about take-home income, stability, commitments, savings and goals. Suggest prefills from imports. Distinguish estimated, inferred and confirmed information and require confirmation before using inferred profile changes.

#### Capture and review

- [ ] Support DBS/POSB, OCBC and UOB accounts and credit cards. Accept CSV, Excel XLSX, text PDFs and password-protected text PDFs. Unlock locally without saving passwords. Maintain an explicit tested bank and format matrix. Offer a generic preview with assisted field mapping for unfamiliar layouts.
- [ ] Extract dates, signed amounts and balances deterministically where possible. Use merchant and payer names, MCC when supplied, rules and local AI to interpret uncertain entries. Never invent missing amounts. Highlight extraction failures and mismatches before saving.
- [ ] Preview a whole month, verify totals, edit rows and approve a batch before committing. Support quick manual entry and editing past expenses and income. Keep predicted recurring transactions separate from confirmed spending.
- [ ] Detect overlapping imports, duplicate entries, manual matches, own-account transfers and card repayments with confidence indicators. Allow corrections and reversal. Preserve both sides of transfers while excluding confirmed internal movements from income and spending. Learn locally from decisions.
- [ ] Support custom categories, subcategories, split transactions, merchant aliases and editable rules. Remember repeated corrections, distinguish ambiguous merchants and allow one-time exceptions that never change future defaults. Explicit user rules take priority over predictions.

#### Plan and monitor

- [ ] Start with a clean spending-first dashboard. Show available spending, commitments, goals, contextual insights and per-account freshness. Keep widgets customisable and details in separate views.
- [ ] Use a minimal 2D buck with a dollar-sign halo, a calm blue theme and user-editable category colours shared across budget reviews and inflow and outflow charts. Pair colours with visible labels.
- [ ] Track statement coverage, manual confirmation and hybrid reconciliation per account. Offer a dismissible reminder to import, confirm completeness or defer. Allow no-activity confirmation. Show provisional recommendations when records are incomplete and require review before finalising month-end changes.
- [ ] Support fixed, multiple and variable income sources. Propose a conservative, editable baseline and separate recurring income from windfalls. Require approval for additional income allocations.
- [ ] Propose a personalised budget during onboarding. Reassess after statement imports or changed circumstances. Explain meaningful differences, preserve previous plans and require explicit approval before applying any proposal.
- [ ] Allocate savings across competing goals using priorities, timelines, balances and affordability. Show infeasible combinations. Let users override allocations and simulate changes visually across all affected goals without altering the active plan.
- [ ] Configure rollover by category. At month end, show balances, overspending and proposed surplus allocations. Confirm record coverage and obtain approval for adjustments. Avoid applying a rollover twice.

#### Device continuity

- [ ] Pair once via QR and explicit approval. Reconnect automatically when both apps are active and reachable. Keep independent offline copies, reconcile queued edits, flag conflicts and show last sync. Support revocation and encrypted file transfer when direct sync fails.
- [ ] Allow only connection establishment through signalling infrastructure. No financial payload may traverse a server, even encrypted. Disable relay fallback. Explain connection metadata and browser suspension limits.
- [ ] Let a securely paired secondary device display synchronised records, dashboard and existing plans immediately after transfer. Require local model installation only when invoking AI on that device.

### Out of Scope

**Deferred for progressive release.** Advanced analytics, emergency funds, debt repayment, investment allocation, CPF tracking and net worth. Add a conversational assistant later. Extend ingestion to OCR, scans, screenshots, receipts, payment confirmations and notifications where permitted. Add new banks, locales and currencies through isolated adapters. Native integration remains an option.

**Excluded from the product.** Full wealth management, portfolio tracking, live asset prices and retirement projections. No hosted financial storage, cloud inference, financial relays, continuous background LLM or unapproved financial changes.

## Context

A user importing a $1,000 transfer between personal accounts, a $500 card repayment and an $80 restaurant purchase should see $80 of spending and no new income from those events. Reimporting or matching a manual entry must preserve that outcome.

A second user may want a holiday and a housing deposit on incompatible schedules. Moving one deadline must show the effect on both goals before saving. Stale account data must remain visible throughout the decision.

## Constraints

- A PWA is the first delivery channel. Separate the financial domain from browser storage, networking, file access, model runtime and UI to preserve a native migration path.
- Keep calculations deterministic. Restrict model work to necessary tasks, use learned mappings first, batch unresolved items and release resources afterwards. Do not run inference while dragging simulator controls.
- Protect source files, temporary extracts, derived summaries, prompts, logs and backups within the same privacy boundary. Distinguish public application and model downloads from private processing.
- Local-only copies cannot guarantee recovery, unattended sync or erasure of copies already held by disconnected devices. Communicate those limits during setup.
- No application code, experiments requiring implementation, deployment or phase execution before explicit approval of the completed plan.

## Key Decisions

| Decision | Rationale | Status |
|---|---|---|
| Singapore first, extensible geography | Test real local statement patterns before widening coverage | Agreed |
| Balanced MVP with end-to-end monthly review | Validate the complete budgeting habit | Agreed |
| Mandatory embedded AI on primary device | Personalised guidance is central to the product | Agreed, device support unverified |
| Deterministic ledger and simulator | Keep money movements reproducible and auditable | Agreed |
| Local encryption and direct sync only | Keep all financial data off servers | Agreed, connectivity unverified |
| Progressive secondary installation | Avoid delaying access to existing records | Agreed |
| Modular ingestion and financial features | Expand without overloading beginners | Agreed |
| Postpone Phase 1 UAT Tests 4–7 and proceed to Phase 2 first | Mac Chrome 158 & Safari 27.2 verified; Phase 2 encrypted storage does not depend on mobile AI or WebRTC, while portable TypeScript keeps native fallback open. Revisit Tests 4–5 before Phase 6/release and Tests 6–7 before Phase 7/release. | Agreed (user override, 2026-12-22) |

## Open validation questions

1. Which model, browser and device combinations meet an acceptable accuracy, latency, memory and thermal budget?
2. Which statement layouts can be verified with synthetic or redacted fixtures, including password variants and missing identifiers?
3. How should available spend handle incomplete periods, card liabilities and money already reserved for goals?
4. How will key recovery, revoked peers, concurrent edits and stale backups be verified without a central authority?
5. What free-tier load and network conditions support the intended pairing experience?

## Evolution

Review after each phase. Move requirements to Validated only with evidence. Record approved scope changes and rationale here. Track phase progress and verification in [STATE.md](STATE.md).

_Updated 22 December 2026 following explicit user decision to postpone remaining Phase 1 mobile/network UAT tests (Tests 4–7) to later and proceed with Phase 2 development first. See [project state](STATE.md)._
