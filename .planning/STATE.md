---
state_version: "1.0"
milestone: v1.0
status: verifying
stopped_at: Phase 1 Mac Safari 27.2 full pass recorded; unsupported-device check + iPhone 17 / Android / two-device WebRTC tests pending
last_updated: "2026-12-21T16:12:00Z"
last_activity: 2026-12-22
last_activity_desc: Recorded physical Mac Safari 27.2 WebGPU two-variant benchmarks, native persistence grant (true), protected PDF 3/3 pass, and recovery pass.
state_head: f827e30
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
  - **Mac Safari (`Version/27.2`):** Native `Persistence true` (quota ~82.5 GB), protected PDF 3/3 pass, WebGPU setup (`q4f16`: `5.776 s`, `q8`: `5.550 s`), offline 5 batches (`q4f16`: cold `1.733 s`, `14/20`, median `1.839 s`, p95 `8.932 s`; `q8`: cold `1.869 s`, `18/20`, median `45.567 s`, p95 `75.835 s`, `receivedPayloadBytes: 0`), and all recovery flows pass.
  - **UAT status:** 3/8 passed, 1/8 nearly complete (Test 8: only Safari mode/thermal/memory note & unsupported-device guidance left), 4/8 pending (iPhone 17, Android, shared Wi-Fi pairing, restricted network).

Progress: `[----------] 0%` (Phase 1 gate open)

## Known Blockers & Open Gaps

1. **Roadmap Criterion 1 (BLOCKED):** Mac Safari 27.2 full two-variant comparison (`q4f16` 14/20 @ 1.84 s median; `q8` 18/20 @ 45.57 s median) and Mac Chrome setup are logged. Missing: peak memory/thermal notes, Mac Chrome 5-batch telemetry, physical iPhone 17, and physical midrange Android comparisons.
2. **Roadmap Criterion 2 (BLOCKED):** Mac Chrome and Mac Safari setup, offline 5-batch runs, and recovery flows (`D-03`–`D-06`) passed. Unsupported-device guidance check, Safari installed-mode/thermal note, iPhone 17, and midrange Android checks remain pending (UAT tests 4, 5, 8).
3. **Roadmap Criterion 3 (BLOCKED):** Both native persistence outcomes observed on macOS (`false` in installed Mac Chrome 158, `true` in Mac Safari 27.2) and protected PDF 3/3 passed in both Mac browsers. Two-device shared Wi-Fi WebRTC echo (UAT test 6), independently verified relay-only network failure (UAT test 7), and mobile PDF/persistence remain pending.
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

- **Last session:** 2026-12-21T16:12:00Z
- **Stopped at:** Mac Safari 27.2 full two-variant WebGPU benchmark, native persistence grant (`true`), protected PDF 3/3, and recovery (`D-03`–`D-06`) recorded. Next: close minor Test 8 gaps (unsupported-device guidance check, Safari installed-mode/thermal/memory note), then proceed to trusted LAN HTTPS for iPhone 17 (Test 4) and two-device shared Wi-Fi pairing (Test 6).
- **Next step on resume:**
  1. Record unsupported-device guidance result and Safari mode/thermal/memory confirmation to close Test 8.
  2. Guide trusted LAN HTTPS setup (`experiments/phase1/.local/cert.pem` & `key.pem`, `LAB_HOST=... npm run serve -- --lan`) for iPhone 17 (Test 4) and shared Wi-Fi WebRTC pairing (Test 6).
  3. Confirm availability of physical midrange Android (Test 5) and independently verified relay-only network (Test 7).
  4. Update `STATE.md` at session end.
- **Resume file:** `.planning/phases/01-platform-feasibility/01-UAT.md`
