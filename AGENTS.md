# MrBuck project instructions

## Project

**MrBuck** is a private, installable Singapore-first budgeting PWA for people whose income and spending span multiple accounts. Users turn statements into a reviewed ledger, see what is available to spend, and decide how to meet competing goals with on-device explanations. The user controls every financial change.

**Core Value:** Help a beginner answer "What can I spend and still meet my goals?" with a plan they can verify, adjust, and trust — without entering every purchase or sending financial information to a server.

## Approval and Phase Gate

**Phase 1 only is authorised** (platform feasibility prototypes and benchmarks using synthetic data). Keep all work in this repository. Do not begin Phase 2 or later work — including discussion, research, coding, prototyping, benchmarking, or deployment — without separate explicit user approval recorded in [`.planning/STATE.md`](.planning/STATE.md). Never auto-advance across phases; if required physical or automated evidence is missing, report the phase as incomplete.

## Authoritative Planning Documents

Read [`.planning/STATE.md`](.planning/STATE.md) at the start of every session, then consult the relevant planning docs before designing, editing, or reviewing code:

- [`.planning/STATE.md`](.planning/STATE.md) — current phase position, active approval boundaries, and resume point
- [`.planning/ROADMAP.md`](.planning/ROADMAP.md) — 9 phases, dependencies, and exit criteria
- [`.planning/PROJECT.md`](.planning/PROJECT.md) — scope, core value, non-negotiable constraints, and key decisions
- [`.planning/PRD.md`](.planning/PRD.md) — user journeys, calculation examples, and visual identity
- [`.planning/REQUIREMENTS.md`](.planning/REQUIREMENTS.md) — 25 MVP requirements mapped to phases
- [`.planning/ARCHITECTURE.md`](.planning/ARCHITECTURE.md) — trust boundaries, components, record model, import/AI/vault/sync lifecycles, and verification strategy
- [`.planning/research/SUMMARY.md`](.planning/research/SUMMARY.md) & [`.planning/research/STACK.md`](.planning/research/STACK.md) — proposed stack, trade-offs, and open feasibility questions
- [`.planning/phases/`](.planning/phases/) — active phase plans, UAT checklists, verification reports, and measured evidence (currently `01-platform-feasibility/`)

## Non-Negotiable Constraints

- **Portable domain:** PWA is the first delivery channel. Keep the financial domain in strict TypeScript isolated from browser storage, networking, file access, model runtime, and UI to preserve a native migration path.
- **Deterministic money:** Store amounts in integer minor units with explicit currency and local calendar dates. Never use an LLM for financial arithmetic. Apply explicit rules and learned mappings first, batch unresolved AI tasks, release workers afterwards, and never run inference while dragging simulator controls.
- **Strict privacy boundary:** Protect source files, temporary extracts, derived summaries, prompts, logs, and backups locally. Never send financial payloads (even encrypted) to any server or relay. Distinguish public app/model assets from private data. Use synthetic test fixtures only.
- **Local-only limits:** Communicate during setup that recovery requires surviving ciphertext, unattended sync is not guaranteed, and disconnected peers retain prior copies.

## Proposed Stack

Strict TypeScript, React, Vite, service worker (allowlisted public assets); Dexie/IndexedDB with encrypted record bodies; Papa Parse (CSV), SheetJS CE (XLSX), PDF.js (PDF) in isolated workers; Transformers.js + ONNX Runtime Web (WebGPU first); libsodium + optional WebAuthn PRF; WebRTC data channels + STUN + ephemeral Cloudflare Workers/Durable Objects signalling (no financial relays, file fallback required); Vitest, property tests, Playwright, and physical device testing. See [`.planning/research/STACK.md`](.planning/research/STACK.md) for trade-offs and feasibility gates.

## Development and Verification Workflow

Follow this workflow for every change in this repository:

1. **Check scope and align with the plan:** Verify the task fits the authorised phase in `.planning/STATE.md` and adheres to `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, and `.planning/ARCHITECTURE.md`.
2. **Plan before non-trivial implementation:** For any new feature, phase, or architectural change, write or update a concise plan in `.planning/phases/<phase>/` stating goals, affected files, acceptance criteria, and negative test cases. Obtain explicit user approval before starting a new phase or changing scope.
3. **Implement within boundaries:** Keep changes minimal, modular, and compliant with trust boundaries and domain isolation. Avoid unapproved dependencies or scope creep.
4. **Verify with tests and negative cases:**
   - Run `npm run check` (strict TypeScript) and `npm test` before claiming work is complete.
   - Add automated tests matching the phase's exit criteria in `.planning/ROADMAP.md` and `.planning/ARCHITECTURE.md`, including negative/adversarial cases (corrupt assets, wrong passwords, storage denial, malicious statement text, stale proposals, blocked peers).
   - Review changes against privacy and security trust boundaries (no plaintext financial data in logs, caches, URLs, or outbound requests).
5. **Record evidence and sync planning docs:**
   - Record test results, benchmarks, and UAT findings in the active phase directory (e.g., `EVIDENCE.md`, UAT/verification docs). Never mark a gate passed without observed evidence.
   - Update `.planning/STATE.md` after meaningful progress (status, last activity, resume point). Update `.planning/ROADMAP.md` and `.planning/PROJECT.md` only when criteria are backed by evidence.
   - Keep Git commits small, atomic, and well-scoped.
