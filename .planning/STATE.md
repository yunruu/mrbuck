---
state_version: "1.0"
milestone: v1.0
status: blocked
stopped_at: Phase 1 paused with UAT Tests 4, 5, 6, 7 explicitly BLOCKED by user for later revisit
last_updated: "2026-12-21T16:20:00Z"
last_activity: 2026-12-22
last_activity_desc: Marked UAT Tests 4 (iPhone 17), 5 (midrange Android), 6 (shared Wi-Fi pairing), and 7 (restricted network) BLOCKED at user's request. Phase 1 remains incomplete; Phase 2 locked.
state_head: 6489de5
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
- **Current focus:** Phase 1 physical verification (`AI-01` and Roadmap criteria 1–3).
- **Authorised branch:** `codex/phase-1-platform-feasibility`

## Current Position

- **Phase:** 1 of 9 (Platform feasibility)
- **Plans:** 5 of 5 automated implementation plans executed
- **Status:** Phase 1 **INCOMPLETE / BLOCKED** on physical-device evidence.
- **Latest automated baseline (2026-12-21):** `npm run check` PASS; `npm test` PASS (15/15 including isolated Chromium 159 probes); `npm audit` PASS (0 vulnerabilities across 83 dependencies).
- **Latest physical evidence (user-reported, 2026-12-21–22):**
  - **Mac Chrome (`Chrome/158.0.0.0`):** Clean-baseline WebGPU setup (`q4f16`: `3.444 s`, `q8`: `3.517 s`), offline restart, 5 batches each (0 crashes/thermal warnings; batch timings/accuracy/memory unreported), native `Persistence false`, protected PDF 3/3 pass, and all recovery flows (`D-03`–`D-06`) pass.
  - **Mac Safari (`Version/27.2`):** Verified in both Add to Dock installed app and browser tab — native `Persistence true` (quota ~82.5 GB), protected PDF 3/3 pass, WebGPU setup (`q4f16`: `5.776 s`, `q8`: `5.550 s`), offline 5 batches (`q4f16`: cold `1.733 s`, `14/20`, median `1.839 s`, p95 `8.932 s`; `q8`: cold `1.869 s`, `18/20`, median `45.567 s`, p95 `75.835 s`, `receivedPayloadBytes: 0`), all recovery flows (`D-03`–`D-06`) pass, and unsupported-device (no WebGPU) guidance verified clear & actionable.
  - **UAT status:** 4/8 passed (Tests 1, 2, 3, 8 — full Mac laptop coverage), **4/8 BLOCKED** (Tests 4, 5, 6, 7 — explicitly paused by user on 2026-12-22 to revisit later).

Progress: `[----------] 0%` (Phase 1 gate open)

## Known Blockers & Open Gaps

1. **Roadmap Criterion 1 (BLOCKED):** Laptop (`Mac16,6`) verified across Mac Chrome 158 and Mac Safari 27.2 (`q4f16` 14/20 @ 1.84 s median; `q8` 18/20 @ 45.57 s median). UAT Tests 4 (physical iPhone 17) and 5 (physical midrange Android) explicitly BLOCKED for later revisit; measurable peak memory and Mac Chrome 5-batch telemetry also open.
2. **Roadmap Criterion 2 (BLOCKED):** Laptop (`Mac16,6`) passed across installed Mac Chrome 158 and installed/tab Mac Safari 27.2 including offline restart, 5-batch runs, recovery (`D-03`–`D-06`), and unsupported-device guidance. UAT Tests 4 (iPhone 17) and 5 (midrange Android) explicitly BLOCKED for later revisit.
3. **Roadmap Criterion 3 (BLOCKED):** Both native persistence outcomes observed on macOS (`false` in installed Mac Chrome 158, `true` in Mac Safari 27.2) and protected PDF 3/3 passed in both Mac browsers. UAT Tests 6 (two-device shared Wi-Fi WebRTC echo) and 7 (independently verified relay-only network failure), plus mobile PDF/persistence, explicitly BLOCKED for later revisit.
4. **Hardware/network availability (`D-01`):** Physical midrange Android device and independently verified relay-only network remain explicit blockers until tested; never substitute emulation or forced policy checks.

## Outstanding Decisions

- **Production default quantisation (`D-02`):** `q8` scores higher (`18/20` vs `14/20`) across headless Chrome and physical Mac Safari 27.2, but on Mac Safari 27.2 WebGPU `q8` escalated to `45.57 s` median / `75.84 s` p95 (vs `q4f16` `1.84 s` median / `8.93 s` p95) — far over Phase 6's proposed `<15 s` p95 target. Final platform support and default selection await physical iPhone 17 and midrange Android comparisons.
- **Physical Mac Chrome batch telemetry:** Clean setup timings (`q4f16` 3.444 s, `q8` 3.517 s) are now attributed, but physical post-restart 5-batch `sample` timings (`coldMs`, `median`, `p95`), accuracy (`correct`), and measurable peak memory remain unreported.
- **Dependency/redistribution review before Phase 2+:** Audit `onnx-community/Qwen3-0.6B-ONNX` conversion redistribution terms and pinned `onnxruntime-web` dev build (`1.31.0-dev.20260914-8d85527a0`) prior to production adoption (see `01-REVIEW.md`).

## Accumulated Context

- Approval covers **Phase 1 only** (platform feasibility prototypes and benchmarks using synthetic data). No automatic progression. Stop for separate explicit user approval before any Phase 2 work, including discussion and research.
- Primary repository is `~/Documents/mrbuck`. Workflow is permanently codified in [`AGENTS.md`](../AGENTS.md) (shared by Codex, Antigravity, and Gemini CLI via `CLAUDE.md` and `GEMINI.md`).
- GSD has been removed (`53664bc`); do not reinstall, invoke, or recreate it.
- Do not modify `experiments/phase1/*` unnecessarily while physical UAT is in progress on the installed Mac Chrome PWA (changing the shell requires rebuilding and clearing the dedicated test origin).

## Session Handover (Codex / Antigravity / Gemini CLI)

- **Last session:** 2026-12-21T16:20:00Z
- **Stopped at:** Phase 1 paused in **BLOCKED** state. All Mac laptop UAT tests (Tests 1, 2, 3, 8 — 4/8) passed across installed Mac Chrome 158 and installed/tab Mac Safari 27.2. UAT Tests 4 (iPhone 17), 5 (midrange Android), 6 (shared Wi-Fi pairing), and 7 (restricted network) are explicitly marked **BLOCKED** per user instruction on 2026-12-22 to revisit later. **Phase 2 remains NOT authorised.**
- **Next step on resume:**
  1. Confirm with user whether they are ready to unblock and run UAT Tests 4 & 6 (via temporary local LAN TLS cert for `Chins-MacBook-Pro.local` in git-ignored `experiments/phase1/.local/` + `LAB_HOST=Chins-MacBook-Pro.local npm run serve -- --lan`), Tests 5 & 7 (midrange Android & restricted relay-only network), or formally revisit Phase 1 platform/network support criteria.
  2. Do **not** begin Phase 2 discussion, research, planning, or implementation without resolving Phase 1 gates and receiving explicit user approval.
  3. Update `STATE.md` at session end.
- **Resume file:** `.planning/phases/01-platform-feasibility/01-UAT.md`
