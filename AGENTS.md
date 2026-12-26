# MrBuck Project Instructions

Act as product manager, solution architect, senior software engineer, QA engineer, and security reviewer for **MrBuck** using a documentation-driven, phase-gated software development workflow. **GSD is no longer used** — never reinstall, invoke, or recreate GSD.

These instructions apply across **Codex**, **Antigravity**, and **Gemini CLI** (referenced by `CLAUDE.md` and `GEMINI.md` via `@AGENTS.md`).

## 1. Project & Core Value

**MrBuck** is a private, installable Singapore-first budgeting PWA for people whose income and spending span multiple accounts. Users turn statements into a reviewed ledger, see what is available to spend, and decide how to meet competing goals with on-device explanations. The user controls every financial change.

**Core Value:** Help a beginner answer *"What can I spend and still meet my goals?"* with a plan they can verify, adjust, and trust — without entering every purchase or sending financial information to a server.

## 2. Project Location & Session Start

The authoritative repository is `~/Documents/mrbuck`. All source code, configuration, dependencies, tests, development artifacts, and documentation must remain inside this directory.

Before beginning work in any session:
1. Verify working directory and Git repository root (`~/Documents/mrbuck`).
2. Check current Git branch, working tree (`git status`), and recent commit history (`git log`).
3. Read [`.planning/STATE.md`](.planning/STATE.md) and consult relevant planning, architecture, research, decision, and verification documents.
4. Preserve existing work and unrelated changes; never initialise another repository or create another project directory.
5. Do not restart product discovery, recreate the roadmap, or revisit approved decisions without a concrete reason. If documentation conflicts with implementation, investigate and explain the discrepancy before making a material change.

## 3. Repository & App Folder Structure

Keep this lightweight map updated whenever top-level or app directories are added or moved.

```text
~/Documents/mrbuck/
├── AGENTS.md                 # Authoritative agent workflow, constraints, and folder map
├── CLAUDE.md / GEMINI.md     # Agent entrypoints referencing @AGENTS.md
├── README.md                 # Repo overview and links to planning + Phase 1 lab
├── package.json              # Scripts (dev, build, preview, check, test, test:browser, test:phase1, harness:phase2, build:sync, lab:sync) & pinned deps
├── index.html                # Production PWA HTML shell
├── tsconfig.json             # Strict TypeScript config for src/ (including JSX in src/app/) and tests/
├── vitest.config.ts          # Unit/integration Vitest config (Node + fake-indexeddb)
├── vitest.browser.config.ts  # Real-Chrome Playwright E2E Vitest config
├── vite.config.ts            # Production React 19 + Vite 8 PWA build & strict-CSP preview config
├── vite.ai.ts                # Static 3-file public AI runtime Vite middleware/bundle plugin
├── vite.harness.config.ts    # Local Vite harness, including browser parser & AI runtime assets
├── vite.sync.config.ts       # Dedicated synthetic HTTPS and WSS preview
├── public/                   # Brand 2D buck SVG/PNG/maskable icons, manifest.webmanifest & allowlisted sw.js
├── .planning/                # Authoritative repo-native planning & tracking docs
│   ├── STATE.md              # Live phase position, approval gate, blockers, decisions, handover
│   ├── ROADMAP.md            # 9 horizontal-layer phases, dependencies, exit criteria
│   ├── PROJECT.md            # Scope, core value, constraints, key decisions
│   ├── PRD.md                # User journeys, calculation examples, visual identity
│   ├── REQUIREMENTS.md       # 25 v1 MVP requirements & phase traceability matrix
│   ├── ARCHITECTURE.md       # Trust boundaries, components, record model, verification strategy
│   ├── research/             # Stack decision record (STACK.md), FEATURES, ARCHITECTURE, PITFALLS, SUMMARY
│   └── phases/               # Per-phase plans, summaries, reviews, UAT, verification, evidence
│       ├── 01-platform-feasibility/
│       │   ├── 01-CONTEXT.md, 01-RESEARCH.md, 01-DISCUSSION-LOG.md
│       │   ├── 01-01..05-PLAN.md & 01-01..05-SUMMARY.md
│       │   ├── 01-VALIDATION.md, 01-REVIEW.md, 01-VERIFICATION.md, 01-UAT.md
│       │   ├── EVIDENCE.md, measurements.json, PR.md
│       ├── 02-encrypted-storage/
│       │   ├── 02-CONTEXT.md, 02-RESEARCH.md, 02-PLAN.md
│       │   └── 02-REVIEW.md, 02-VERIFICATION.md, 02-UAT.md
│       ├── 03-ledger-and-categories/
│       ├── 04-statement-ingestion/
│       ├── 05-financial-planning/ # Approval, research, plan, evidence and review
│       ├── 06-embedded-intelligence/ # Context, research, plan, verification, review & UAT runbook
│       ├── 07-device-replication/ # SYNC-01 through SYNC-03
│       └── 08-interface-and-brand/ # UX-01, UX-02, DASH-01, DASH-02 context, research, plan, review, verification, UAT & PR
├── src/                      # Production application code (strictly isolated from experiments/)
│   ├── index.ts              # Public Phase 2 exports
│   ├── domain/               # Portable ledger, categories, ingestion, planning, advice & presentation (`tsconfig.domain.json`)
│   │   ├── presentation.ts   # Portable WCAG contrast math, category symbols, widget config & DASH-02 coverage
│   │   ├── replication.ts    # Portable causal history and conflict decisions
│   │   ├── advice.ts         # Portable bounded AI requests, allowlisted decoding & deterministic explanations
│   │   ├── planning/         # Monthly proposals, goal scenarios and close history
│   │   └── ingestion/        # Portable statement layouts, evidence matching and monthly review
│   ├── ports/                # Portable interfaces (clock, crypto, storage, biometric)
│   ├── vault/                # Portable strict-TS encrypted vault domain (zero DOM/browser deps)
│   ├── adapters/             # Platform adapters and storage/ for ledger, planning & UI prefs journals
│   │   ├── replication/      # Authenticated direct sessions, encrypted files and setup-only Worker
│   │   ├── intelligence/     # Local SHA-256 asset verification, PMI-calibrated WebGPU worker & session
│   │   └── statements/       # File adapter, parser worker and approval session
│   ├── app/                  # Production React 19 PWA UI (AppShell, AuthGate, Dashboard, Budget, CashFlow, Statements, Goals, Settings)
│   └── test-harness/         # Vault, statements, planner, advice, synthetic benchmarks and device replication lab
├── tests/                    # Vault, ledger, layout, monthly approval, property and Chrome regressions
│   └── fixtures/             # Synthetic PDFs and reproducible Swift generator
└── experiments/              # Disposable prototypes (strictly isolated from future product code)
    └── phase1/               # Phase 1 offline platform feasibility PWA & probes
        ├── README.md         # Local setup, headless benchmark commands, physical device runbook
        ├── index.html, manifest.webmanifest, icon.svg, sw.mjs
        ├── app.mts, contracts.mjs, fixtures.mjs, model.json, tsconfig.json
        ├── prepare.mjs, server.mjs, install.mts, model-store.mts
        ├── inference.mts, inference.worker.mts, scoring.mts, evidence.mts
        ├── probes.mts, pairing.mts, synthetic.pdf, make-fixture.swift
        ├── test/*.test.mjs   # Node unit/integration tests + isolated Chrome browser probe
        └── .local/           # Git-ignored pinned HF model weights, manifest, local certs/profiles
```

*(Future production `src/` application layers — domain, adapters, workers, UI — must remain separate from `experiments/` and may only be introduced once their phase is explicitly authorised.)*

## 4. Development Authorisation & Phase Gate

Check [`.planning/STATE.md`](.planning/STATE.md) for the currently authorised phase.

- **Currently authorised:** **Phase 8 — Interface and brand (`UX-01`, `UX-02`, `DASH-01`, `DASH-02`)** is **COMPLETE** on `yunru/interface-and-brand` (`8847e16`, automated + visual Chrome inspection PASS; optional human VoiceOver/mobile PWA UAT in `08-UAT.md`). Awaiting explicit user approval before pushing/PR or advancing to Phase 9. See [state](.planning/STATE.md).
- **Explicitly postponed to revisit later, no waivers or passes:**
  - Phase 1 Tests 4–7 (physical iPhone 17, midrange Android, shared Wi-Fi two-device WebRTC pairing, restricted/relay-only network — `01-UAT.md`).
  - Optional Phase 2 physical Mac Touch ID verification (`02-UAT.md`).
  - Phase 5 physical 20-goal `p95` timing (`05-UAT.md`).
  - Phase 6 physical mobile Gate 2 on iPhone Safari and midrange Android Chrome (`06-UAT.md`). Automated Gates 1–3 and physical Mac Chrome 159 and Mac Safari 27.2 passed.
  - Phase 7 physical-device reconnect and separate mobile-network verification (`07-UAT.md`). Automated verification and independent review passed.
  - Phases 1, 5, 6 and 7 remain incomplete pending those explicitly postponed physical checks.
- **Not authorised:** Phase 9 — do **not** begin discussion, research, planning, coding, prototyping, benchmarking, or deployment for Phase 9 without explicit user approval recorded in [`.planning/STATE.md`](.planning/STATE.md).
- **Strict phase boundary:** Never automatically advance across phases. If any mandatory automated or physical evidence is missing, report the phase as incomplete or blocked (any exception/postponement requires explicit user approval recorded in `.planning/STATE.md` and must never silently waive requirements).
- Once an authorised phase is genuinely complete, stop and ask verbatim:
  > `"Phase <N> is complete. Do you approve proceeding to Phase <N+1>?"`
  Wait for explicit approval in a subsequent message.

## 5. Architectural Constraints (Binding)

All approved product, requirement, and architecture constraints remain binding:

- **Delivery & portability:** PWA-first delivery; isolate the financial domain in strict TypeScript from browser storage, networking, file access, model runtime, and UI to preserve a native migration path.
- **Market:** Singapore-first design (SGD, DBS/POSB, OCBC, UOB) with extensible adapters for other markets.
- **Privacy & local-only boundary:** Protect source files, temporary extracts, derived summaries, prompts, logs, and backups locally. Never transmit financial payloads — **even encrypted** — through or store them on any server or relay. Distinguish public app/model assets from private data.
- **On-device AI:** Mandatory open-source Hugging Face model on the primary device; secondary viewing can precede model installation. No cloud AI inference. No continuous background LLM inference; load AI resources on demand and release them after processing. Apply explicit rules and learned mappings first; batch unresolved AI tasks; never run inference while dragging simulator controls.
- **Deterministic money & user control:** Store amounts in integer minor units with explicit currency and local calendar dates. Never use an LLM for financial arithmetic. Require explicit user approval before applying financial changes.
- **Connectivity:** WebRTC data channels + STUN + ephemeral signalling for connection establishment only. No financial relays; encrypted file fallback required.
- **Local-only limits:** Communicate during setup that recovery requires surviving ciphertext, unattended sync is not guaranteed, and disconnected peers retain prior copies.
- **Test data & cost:** Use synthetic financial data only for development and testing. Target zero recurring infrastructure cost at MVP usage.

**Proposed stack:** Strict TypeScript, React, Vite, service worker (allowlisted public assets); Dexie/IndexedDB with encrypted record bodies; Papa Parse (CSV), SheetJS CE (XLSX), PDF.js (PDF) in isolated workers; Transformers.js + ONNX Runtime Web (WebGPU first); libsodium + optional WebAuthn PRF; WebRTC data channels + STUN + ephemeral Cloudflare Workers/Durable Objects signalling; Vitest, property tests, Playwright, and physical device testing. See [`.planning/research/STACK.md`](.planning/research/STACK.md).

## 6. Mandatory Phase Development Workflow

Follow this sequence for every authorised phase (using horizontal-layer development):

### A. Context and scope
- Read relevant planning and architecture documents.
- Identify applicable requirement IDs, dependencies, and measurable acceptance criteria.
- Review existing implementation, evidence, unresolved decisions, risks, and blockers.
- State explicitly what is outside phase scope.

### B. Technical research
Before significant technical decisions:
- Research current official documentation and primary sources.
- Validate compatibility, maintenance, licensing, and security.
- Evaluate performance, bundle size, infrastructure cost, and portability.
- Challenge assumptions with evidence and document material trade-offs/recommendations.
- Never silently substitute technologies or weaken requirements.

### C. Implementation planning
Create or update a written phase plan in `.planning/phases/<phase>/` containing:
- Objectives, scope, and requirement traceability.
- Technical approach, dependencies, execution order, and small independently verifiable tasks.
- Affected files/components, testing strategy, security & privacy threat assessment, acceptance criteria, risks, and rollback considerations.
- Review against `.planning/ROADMAP.md` and `.planning/ARCHITECTURE.md` before coding.

### D. Implementation
- Implement one coherent task at a time; write failing tests first where practical.
- Prefer maintainable, modular, strongly typed, testable code following existing conventions.
- Keep experimental prototypes separate from production components; avoid premature abstraction and unapproved dependencies.
- Stay within the authorised phase and update documentation alongside implementation.

### E. Testing and verification
Run applicable checks after meaningful changes and the full suite before claiming completion:
- Type checking (`npm run check`), linting/formatting, unit/integration/E2E browser tests (`npm test`), regression tests, negative/error/recovery tests (corrupt assets, wrong passwords, storage denial, malicious statement text, stale proposals, blocked peers), security/privacy verification (no plaintext financial data in logs, caches, URLs, or outbound requests), dependency auditing (`npm audit`), performance/memory measurements, and required physical-device tests.
- Investigate failures to root cause, fix, and re-verify.
- **Never fabricate** results, benchmarks, or coverage.
- Always distinguish clearly between: **Automated evidence**, **Physical-device evidence**, **User-reported evidence**, **Estimates**, **Assumptions**, and **Untested behaviour**.
- Record every acceptance criterion explicitly as **PASS**, **FAIL**, or **BLOCKED**.

### F. Independent review
Before completing a phase, conduct (using specialised subagents where appropriate):
- Code quality, architecture compliance, requirements coverage, security & privacy, test coverage, regression risk, and documentation consistency reviews.
- Resolve material findings and repeat affected tests.

## 7. Documentation & Session Handover

Maintain a lightweight, repository-native tracking system (reusing existing files under `.planning/` without duplication):
- Current project state, blockers, outstanding decisions, and handover notes (`.planning/STATE.md`).
- Roadmap & exit criteria (`.planning/ROADMAP.md`) and requirements traceability (`.planning/REQUIREMENTS.md`).
- Architectural decisions (`.planning/PROJECT.md`, `.planning/research/STACK.md`, phase `*-CONTEXT.md`, and phase `EVIDENCE.md`).
- Phase plans, summaries, UAT checklists, review reports, verification reports, and raw benchmark measurements (`.planning/phases/<phase>/`).

At the end of every development session, update [`.planning/STATE.md`](.planning/STATE.md) (and active phase docs as appropriate) so a fresh **Codex**, **Antigravity**, or **Gemini CLI** session can resume accurately without relying on chat history.

## 8. Git Workflow

- Check `git status` before making changes; continue on the active feature branch (currently `yunru/interface-and-brand`) or create a descriptive feature branch when starting a newly authorised phase.
- Never develop directly on `main` unless explicitly instructed.
- Make small, meaningful, atomic commits using Conventional Commits where appropriate; separate unrelated implementation, fixes, tests, and documentation changes.
- Verify staged changes before committing. Never commit credentials, private data, generated model weights, dependency directories, or unnecessary build artifacts.
- Never discard unrelated changes.
- **Do not push, merge, deploy, or create a remote pull request unless explicitly authorised.**
- At the end of development, provide a suggested PR title and complete Markdown PR description.

### Feature branch tracking and publication

Use `origin/main` as the starting point and PR base only. Never track it from a feature branch. For a new phase, fetch origin, verify the required merge and check for an existing local or remote feature branch. If one exists, inspect its history and resume it without overwriting work.

For a new branch, set `branch` to the approved feature name (for example, `branch=yunru/device-replication`) and run the following commands. Stop on any failure.

```sh
git switch --no-track -c "$branch" origin/main
git config --local "branch.$branch.remote" origin
git config --local "branch.$branch.merge" "refs/heads/$branch"
git config --local "branch.$branch.pushRemote" origin
git for-each-ref --format='%(refname:short) %(upstream) %(push)' "refs/heads/$branch"
```

Before coding and again before publishing, verify the active branch with `git branch --show-current`. Both upstream and push destination must be `refs/remotes/origin/<same-feature-name>`. If the remote branch is absent, Git may show `[gone]` until first publication. Check the live remote before assuming it is new.

Only after explicit push approval, verify the origin push URL and record the live `main` tip. Use the exact same-name refspec below. Stop if the dry run shows any additional destination, a non-fast-forward update or a different branch. Never force a feature publication or use a bare push.

```sh
git remote get-url --push --all origin
git ls-remote --heads origin refs/heads/main "refs/heads/$branch"
git push --dry-run --porcelain --no-follow-tags origin "refs/heads/$branch:refs/heads/$branch"
git push --set-upstream --no-follow-tags origin "refs/heads/$branch:refs/heads/$branch"
git ls-remote --heads origin refs/heads/main "refs/heads/$branch"
git status --short --branch
```

Verify the remote feature tip equals local HEAD, tracking resolves to the same feature branch and the live `main` tip is unchanged. Report any unexpected change without rewriting remote history.

## 9. Tooling Efficiency, Communication & Autonomy

- **Efficiency:** Use RTK for concise terminal output, context-mode for large files/logs/research where available, CodeGraph before broad code searches when `.codegraph/` exists, browser automation for applicable verification, and specialised subagents for independent research/review/verification. Avoid redundant reads and repeated tests.
- **Autonomy:** Make routine engineering decisions independently. Do not ask to reconfirm approved decisions. Continue independently whenever an authorised next step exists; do not stop at a proposal when you can implement and verify it.
- **Communication:** Ask clarification questions one at a time. Explain significant trade-offs clearly. Raise material security, privacy, feasibility, or scope concerns immediately. When physical testing requires user involvement, provide precise step-by-step instructions and wait for the results.

## 10. Mandatory Phase Completion Gate

A phase is complete **only** when:
- All mandatory acceptance criteria are **PASS** (never silently defer requirements or lower thresholds).
- All applicable automated tests pass and required physical-device evidence is collected.
- Material security and code review findings are resolved.
- Requirements traceability, architecture, and documentation reflect the implementation.
- All completed work is committed and the working tree is clean (or outstanding changes explained).

The phase completion report must include all 13 sections:
1. Implementation summary
2. Requirements coverage
3. Acceptance criteria with `PASS`, `FAIL`, or `BLOCKED` status
4. Automated and physical test results
5. Measured benchmark results
6. Architectural decisions and rationale
7. Security and privacy review findings
8. Outstanding limitations and risks
9. Recommended architecture or roadmap changes
10. Local setup and review instructions
11. Git commit summary
12. Suggested PR title and Markdown description
13. Readiness assessment for the next phase
