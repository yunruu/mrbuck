---
state_version: "1.0"
milestone: v1.0
status: phase_2_authorised
stopped_at: Phase 1 Tests 4–7 explicitly postponed to later; ready to start Phase 2 (Encrypted storage)
last_updated: "2026-12-21T16:25:00Z"
last_activity: 2026-12-22
last_activity_desc: Documented explicit user decision to postpone Phase 1 UAT Tests 4–7 to later and proceed with Phase 2 (Encrypted storage) first.
state_head: c613d7a
progress:
  total_phases: 9
  completed_phases: 0
  total_plans: 5
  completed_plans: 5
milestone_name: MrBuck Singapore MVP
---

# Project State

## Project Reference

See [PROJECT.md](PROJECT.md) updated 2026-12-21.

- **Core value:** Help beginners decide what they can spend while meeting goals, using private, reviewed records.
- **Current focus:** Transitioning to **Phase 2 — Encrypted storage (`SEC-01`, `SEC-02`)** by explicit user decision (2026-12-22), while keeping postponed Phase 1 UAT Tests 4–7 tracked as open blockers to revisit later.
- **Active branch:** `codex/phase-1-platform-feasibility` (not yet merged to `main`; create a dedicated Phase 2 feature branch from `codex/phase-1-platform-feasibility` unless merged to `main` first).

## Current Position

- **Authorised phases:**
  - **Phase 1 (Platform feasibility):** **INCOMPLETE / POSTPONED** — 5/5 automated plans complete; Mac laptop UAT (Tests 1, 2, 3, 8) passed; mobile & network UAT (Tests 4, 5, 6, 7) explicitly **postponed to later** by user decision on 2026-12-22 (NOT passed and NOT waived).
  - **Phase 2 (Encrypted storage — `SEC-01`, `SEC-02`):** **AUTHORISED** by user decision on 2026-12-22 to proceed first (follow mandatory 6-stage workflow in `AGENTS.md` starting with A. Context & scope, B. Technical research, and C. Implementation planning).
  - **Phase 3 and later:** **NOT AUTHORISED** — do not discuss, research, plan, or implement without explicit user approval.
- **Latest automated baseline (2026-12-21):** `npm run check` PASS; `npm test` PASS (15/15 including isolated Chromium 159 probes); `npm audit` PASS (0 vulnerabilities across 83 dependencies).
- **Latest physical evidence (user-reported, 2026-12-21–22):**
  - **Mac Chrome (`Chrome/158.0.0.0`):** Clean-baseline WebGPU setup (`q4f16`: `3.444 s`, `q8`: `3.517 s`), offline restart, 5 batches each (0 crashes/thermal warnings; batch timings/accuracy/memory unreported), native `Persistence false`, protected PDF 3/3 pass, and all recovery flows (`D-03`–`D-06`) pass.
  - **Mac Safari (`Version/27.2`):** Verified in both Add to Dock installed app and browser tab — native `Persistence true` (quota ~82.5 GB), protected PDF 3/3 pass, WebGPU setup (`q4f16`: `5.776 s`, `q8`: `5.550 s`), offline 5 batches (`q4f16`: cold `1.733 s`, `14/20`, median `1.839 s`, p95 `8.932 s`; `q8`: cold `1.869 s`, `18/20`, median `45.567 s`, p95 `75.835 s`, `receivedPayloadBytes: 0`), all recovery flows (`D-03`–`D-06`) pass, and unsupported-device (no WebGPU) guidance verified clear & actionable.
  - **Phase 1 UAT status:** 4/8 passed (Tests 1, 2, 3, 8 — full Mac laptop coverage), **4/8 BLOCKED / POSTPONED** (Tests 4, 5, 6, 7 — explicitly postponed to later by user on 2026-12-22).

Progress: `[----------] 0%` (Phase 1 incomplete/postponed; Phase 2 authorised and not yet started)

## Postponed Phase 1 Tests & Carry-Forward Risks

Per explicit user instruction on 2026-12-22, the following incomplete/blocked Phase 1 UAT tests are **postponed to revisit later** (never silently dropped or marked passed):

1. **UAT Test 4 — Physical iPhone 17 (BLOCKED / POSTPONED):** Installed iOS Safari PWA matrix (`q4f16` & `q8`, offline restart, 5 batches, storage/persistence, PDF, recovery `D-03`–`D-06`, thermal/memory) over temporary trusted LAN HTTPS (`LAB_HOST=Chins-MacBook-Pro.local npm run serve -- --lan`).
2. **UAT Test 5 — Physical midrange Android (BLOCKED / POSTPONED):** Installed Android PWA matrix (per `D-01`, never substitute emulation).
3. **UAT Test 6 — Shared Wi-Fi two-device WebRTC pairing (BLOCKED / POSTPONED):** Mac ↔ physical mobile direct echo without relay.
4. **UAT Test 7 — Restricted / relay-only network (BLOCKED / POSTPONED):** Independently verified relay-only network explicit failure (per `D-01`, never substitute policy unit tests).
5. **Minor Mac Phase 1 telemetry still open:** Measurable peak memory on Mac Safari/Chrome and post-restart 5-batch `sample` JSON on Mac Chrome 158.

**Carry-forward risks while proceeding with Phase 2 first:**
- **Phase 2 dependency impact is low:** Encrypted storage (`SEC-01`, `SEC-02`) does not depend on WebRTC pairing or on-device AI inference, and keeping vault/domain logic in portable strict TypeScript preserves the native migration path if mobile PWA AI later hits hard limits.
- **Unverified mobile PWA constraints:** iPhone 17 and midrange Android memory, storage eviction, Argon2id parameter cost, WebAuthn PRF support, and WebGPU/WASM inference remain unverified — Phase 1 Tests 4–5 **must** be revisited before committing to Phase 6 (Embedded intelligence) or release, and Tests 6–7 **must** be revisited before finalising Phase 7 (Device replication) or release.
- **Storage persistence takeaway carried into Phase 2:** Installed Mac Chrome 158 returned `Persistence false` while Mac Safari 27.2 returned `Persistence true`, confirming Phase 2 must treat browser storage as evictable and prioritise encrypted backup export/restore and recovery-key clarity.

## Outstanding Decisions

- **Production default quantisation (`D-02`):** `q8` scores higher (`18/20` vs `14/20`) across headless Chrome and physical Mac Safari 27.2, but on Mac Safari 27.2 WebGPU `q8` escalated to `45.57 s` median / `75.84 s` p95 (vs `q4f16` `1.84 s` median / `8.93 s` p95) — far over Phase 6's proposed `<15 s` p95 target. Final platform support and default selection await physical iPhone 17 and midrange Android comparisons.
- **Physical Mac Chrome batch telemetry:** Clean setup timings (`q4f16` 3.444 s, `q8` 3.517 s) are now attributed, but physical post-restart 5-batch `sample` timings (`coldMs`, `median`, `p95`), accuracy (`correct`), and measurable peak memory remain unreported.
- **Dependency/redistribution review before Phase 2+:** Audit `onnx-community/Qwen3-0.6B-ONNX` conversion redistribution terms and pinned `onnxruntime-web` dev build (`1.31.0-dev.20260914-8d85527a0`) prior to production adoption (see `01-REVIEW.md`).

## Accumulated Context

- **Explicit Phase-Gate Override (2026-12-22):** User directed that remaining incomplete/blocked Phase 1 UAT tests (Tests 4, 5, 6, 7) be **postponed to later** and that development **continue with Phase 2 (Encrypted storage — `SEC-01`, `SEC-02`) first**. Phase 1 remains explicitly marked incomplete/postponed (never falsely marked complete). **Phase 3 and later remain NOT authorised** without separate explicit user approval.
- Primary repository is `~/Documents/mrbuck`. Workflow is permanently codified in [`AGENTS.md`](../AGENTS.md) (shared by Codex, Antigravity, and Gemini CLI via `CLAUDE.md` and `GEMINI.md`).
- GSD has been removed (`53664bc`); do not reinstall, invoke, or recreate it.
- Keep `experiments/phase1/` strictly isolated from production Phase 2 `src/` code so postponed Phase 1 mobile/network tests can be resumed cleanly later without breaking the Phase 1 lab.

## Session Handover (Codex / Antigravity / Gemini CLI)

- **Last session:** 2026-12-21T16:25:00Z
- **Stopped at:** Phase 1 Mac laptop verification complete (UAT Tests 1, 2, 3, 8 passed). Remaining Phase 1 UAT Tests 4 (iPhone 17), 5 (midrange Android), 6 (shared Wi-Fi pairing), and 7 (restricted network) are **explicitly postponed to later** per user instruction so we continue with **Phase 2 — Encrypted storage (`SEC-01`, `SEC-02`)** first.
- **Branch note:** `main` is still at `68a8227` (pre-Phase 1). All Phase 1 work, `AGENTS.md`, and updated planning/evidence live on `codex/phase-1-platform-feasibility` (not pushed/merged). When beginning Phase 2 implementation, create a descriptive Phase 2 feature branch (e.g., `phase-2-encrypted-storage`) branched from `codex/phase-1-platform-feasibility` (or from `main` only if the user merges Phase 1 first).
- **Next step on resume (Start Phase 2 following `AGENTS.md` Section 6):**
  1. **A. Context & scope:** Review `SEC-01`, `SEC-02`, Phase 2 exit criteria in `.planning/ROADMAP.md`, vault design in `.planning/ARCHITECTURE.md`, and `.planning/research/STACK.md` / `PITFALLS.md`.
  2. **B. Technical research:** Research current official docs for libsodium JS/WASM (Argon2id, authenticated encryption, secretstream), WebAuthn PRF browser support & fallback, and Dexie/IndexedDB atomic encrypted record storage + build/test tooling (Vite, Vitest, strict TypeScript).
  3. **C. Implementation planning:** Write the Phase 2 plan in `.planning/phases/02-encrypted-storage/` (portable `src/` domain/crypto/storage boundaries strictly separated from `experiments/phase1/`, negative/adversarial test matrix, security threat assessment) and review against `ROADMAP.md` & `ARCHITECTURE.md` before coding.
  4. **Later revisit reminder:** Keep postponed Phase 1 UAT Tests 4–7 visible in `STATE.md` and `01-UAT.md`; revisit Tests 4–5 before Phase 6 / release and Tests 6–7 before Phase 7 / release.
- **Resume files:** `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/ARCHITECTURE.md`, `.planning/phases/01-platform-feasibility/01-UAT.md`
