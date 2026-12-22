<!-- Inactive template. Only the user submitting this prompt as a new request conveys approval. -->

Resume development of **MrBuck** in `~/Documents/mrbuck` following `AGENTS.md` (referenced by `CLAUDE.md` and `GEMINI.md`).

GSD is no longer used. Never reinstall, invoke or recreate it.

## 1. Restore context and set up the Phase 5 feature branch

- Verify working directory and Git repository root. Run `git fetch origin`, inspect `git status`, branch history and recent commits.
- Read `AGENTS.md`, `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, `.planning/ARCHITECTURE.md`, `.planning/PRD.md`, `.planning/research/STACK.md`, `.planning/research/PITFALLS.md` and the Phase 4 context, research, implementation plan, review, verification and completion reports.
- Confirm `origin/main` contains the merged `yunru/statement-ingestion` work, including handover commit `1559979` and the final continuation prompt. Verify equivalent changes if squash-merged. If missing, stop and notify me before branching.
- Otherwise create and switch to `yunru/financial-planning` directly from `origin/main`. Never develop directly on main. Preserve unrelated changes. Keep `experiments/phase1/` isolated and untouched.
- Preserve the encrypted vault contracts, portable ledger, classification, source identity, reviewed ingestion, atomicity and privacy invariants.

## 2. Authorised scope

**Explicit approval when I submit this prompt as my new request** — I approve proceeding to **Phase 5 — Financial planning (PRO-01, PLAN-01, PLAN-02, GOAL-01, CLOSE-01) ONLY**.

Record this authorisation in `.planning/STATE.md` and `AGENTS.md` before coding. Phase 6 and all subsequent phases are NOT authorised. Do not discuss, research, plan, prototype or implement them.

Keep postponed Phase 1 UAT Tests 4–7 and Phase 2 optional physical Touch ID UAT explicitly tracked. Never silently waive evidence or mark Phase 1 complete.

## 3. Execute Phase 5 using AGENTS.md Section 6 in order

### A. Context and scope

Map the five approved requirements to the roadmap exit criteria, PRD examples, architecture and current implementation. Review dependencies, storage limits, approval boundaries and outstanding risks. State exclusions and unresolved decisions.

### B. Technical research

Verify current official documentation, maintenance, security, licensing, compatibility, bundle size, cost and portability. Assess dependencies before installation. Document evidence, alternatives, trade-offs and recommendations. Never silently substitute approved technologies or weaken privacy, security or acceptance criteria.

### C. Implementation planning

Create the Phase 5 documentation folder under `.planning/phases/`. Write `05-CONTEXT.md`, `05-RESEARCH.md` and `05-PLAN.md` with traceability, technical approach, affected components, execution order, independently verifiable tasks, testing strategy, threat assessment, acceptance criteria, risks and rollback considerations. Review against the roadmap and architecture before coding.

### D. Implementation

Implement exactly the five authorised requirements in REQUIREMENTS.md, ROADMAP.md, PRD.md and ARCHITECTURE.md. Use strict TypeScript and TDD where practical. Preserve domain portability, deterministic arithmetic, vault contracts, local processing and explicit approval for financial changes. Use synthetic test data only. Maintain the AGENTS.md folder map. Implement one coherent verifiable task at a time.

### E. Testing and verification

Run `npm run check`, `npm test`, `npm run test:browser`, `npm run test:phase1` and `npm audit`. Preserve all existing tests including 10,000-case properties, Chrome privacy checks and the statement matrix. Run every additional check required by the authorised scope.

Verify all three approved roadmap criteria, including skipped questions, estimates, confirmed prefills, fixed and irregular income, windfalls, changed circumstances and zero unapproved mutations on rejection, cancellation or stale versions. Exercise 1,000 generated scenarios. Measure the 20-goal 100 ms p95 target on each supported device with zero inference calls. Reproduce the PRD’s $1,000 headroom and $30 rollover gap. Check duplicate closing, incomplete periods and reopening history.

Record actual measurements and mark every criterion PASS, FAIL or BLOCKED in `05-VERIFICATION.md`. Separate automated, physical-device, user-reported, estimated, assumed and untested evidence. Never fabricate results or waive checks. Give precise steps and wait for results when user hardware is required.

### F. Independent review

Use specialised independent reviewers where appropriate. Review quality, architecture, portability, requirements, security, privacy, tests, regression risk and documentation consistency. Resolve material findings, rerun affected checks and record verified fixes in `05-REVIEW.md`.

## 4. Strict Git, handover, PR draft and next-phase discipline

- Make small atomic Conventional Commits on `yunru/financial-planning` with descriptive text scopes such as `feat(planning): validate approved changes`. Separate planning, dependencies, implementation, tests, review fixes and handover.
- Inspect `git status` and `git diff --cached` before every commit. Never commit credentials, financial data, private documents, model weights, dependencies or temporary build artifacts. Never discard unrelated work.
- Do not push, merge, deploy or create a remote PR without my explicit approval.
- Update STATE.md, ROADMAP.md, REQUIREMENTS.md, architecture and AGENTS.md for Codex, Antigravity and Gemini CLI handover.

When Phase 5 is genuinely complete and verified, provide the full 13-section AGENTS.md Section 10 completion report, a suggested PR title and complete Markdown PR description. Generate a ready-to-paste prompt in this same format for the next phase from the approved roadmap and requirements. Instruct that agent to generate its own subsequent-phase prompt upon completion.

Stop and ask verbatim:

"Phase 5 is complete. Do you approve proceeding to Phase 6?"

Do not automatically advance. Wait for explicit approval in a subsequent message.
