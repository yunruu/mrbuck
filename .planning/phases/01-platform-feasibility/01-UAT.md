---
status: postponed
phase: 01-platform-feasibility
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md, 01-04-SUMMARY.md, 01-05-SUMMARY.md]
started: 2026-12-21T07:48:00Z
updated: 2026-12-21T16:25:00Z
---

## Current Test

number: 4
name: Physical iPhone 17 (BLOCKED / POSTPONED — revisiting later; proceeding with Phase 2 first)
expected: |
  Per explicit user decision on 2026-12-22, Tests 4 (iPhone 17), 5 (midrange Android), 6 (shared Wi-Fi two-device pairing), and 7 (restricted relay-only network) are explicitly BLOCKED and POSTPONED to later so development can continue with Phase 2 (Encrypted storage) first.
  Phase 1 remains explicitly INCOMPLETE (not passed, not waived). Revisit Tests 4–5 before Phase 6/release and Tests 6–7 before Phase 7/release.
awaiting: later revisit of Tests 4–7 (Phase 2 authorised to proceed first per STATE.md)

## Tests

### 1. Installed Mac Chrome setup
expected: Installed lab shows size before consent and passes the verified q4f16 WebGPU setup.
result: pass
notes: User supplied full Chrome/158.0.0.0 Session measurements log from clean baseline (36,126,894 bytes after prior removal): q4f16 webgpu setupMs 3443.800000011921 (3.444 s, installed/received 578,918,903 bytes, usage 36,126,894 -> 608,520,360); q8 webgpu setupMs 3516.7999999970198 (3.517 s, installed/received 626,816,728 bytes, usage 608,520,360 -> 1,231,578,469); both persisted:false. Earlier unattributed 3694.1000000089407 ms superseded by attributed per-variant entries.

### 2. Installed Mac Chrome offline restart and comparison
expected: Both models remain verified after an offline restart. Each completes five consecutive batches without crashes or thermal warnings.
result: pass
notes: Both models remained verified offline. Five batches per variant completed without crashes or thermal warnings. User report only. Physical latency and accuracy not supplied.

### 3. Mac Chrome storage and protected PDF
expected: Native persistence decisions where available and correct, retry and cancelled protected PDF outcomes.
result: pass
notes: User-reported on installed Mac Chrome (Chrome/158.0.0.0). Measure storage returned {"usage":1227018067,"quota":11964436307,"availableEstimate":10737418240,"persisted":false}. Request persistence returned "Persistence false" (native denial observed on installed Chrome). Protected PDF checks matched all three expected outcomes: "correct verified", "retry verified", and "cancel cancelled". Native persistence grant (where available) remains to be tested on a browser/profile that grants it; online/offline state during PDF probe not explicitly stated.

### 4. Physical iPhone 17
expected: Installed iPhone lab repeats the complete matrix and protected PDF checks.
result: blocked
notes: Explicitly blocked by user on 2026-12-22 to revisit later. Requires temporary trusted LAN HTTPS (`LAB_HOST=Chins-MacBook-Pro.local npm run serve -- --lan`).

### 5. Physical midrange Android
expected: Installed Android lab repeats the complete matrix and protected PDF checks.
result: blocked
notes: Explicitly blocked by user on 2026-12-22 to revisit later (also previously gated by hardware availability per D-01). Never substitute emulation.

### 6. Shared Wi-Fi pairing
expected: Both physical peers confirm the direct echo, without a relay.
result: blocked
notes: Explicitly blocked by user on 2026-12-22 to revisit later. Requires two physical devices on shared Wi-Fi over trusted LAN HTTPS.

### 7. Restricted network
expected: A network independently known to require relay produces explicit failure.
result: blocked
notes: Explicitly blocked by user on 2026-12-22 to revisit later (also previously gated by verified relay-only network availability per D-01). Never substitute policy unit tests.

### 8. Mac Safari comparison and Mac recovery checks
expected: Follow runbook steps 3–6 for installed Safari and complete recovery and unsupported-device checks in both browsers. Record memory where measurable.
result: pass
notes: |
  Mac Chrome (Chrome/158.0.0.0) recovery checks D-03 through D-06 verified PASS (2026-12-21).
  Mac Safari (Version/27.2 Safari/605.1.15) verified PASS in both Add to Dock installed app and browser tab: storage/persistence (initial usage 29,307,346 / quota 82,463,372,084 / persisted:false -> Request persistence returned "Persistence true"), protected PDF 3/3 (correct verified, retry verified, cancel cancelled), clean WebGPU setup (q4f16 5776 ms, q8 5550 ms), offline 5 consecutive batches with 0 received bytes (q4f16: cold 1733 ms, 5/5 valid, 14/20, median 1839 ms, p95 8932 ms; q8: cold 1869 ms, 5/5 valid, 18/20, median 45567 ms, p95 75835 ms), and all recovery tests (D-03–D-06).
  Unsupported-device guidance (WebGPU disabled in Safari) verified clear and actionable in status message + Technical details.
  Note: Peak memory via Activity Monitor and explicit thermal sensor telemetry were not recorded (zero crashes reported).

## Summary

total: 8
passed: 4
issues: 0
pending: 0
blocked: 4
skipped: 0

## Gaps

- Tests 4, 5, 6, and 7 are explicitly BLOCKED and POSTPONED by user decision on 2026-12-22 to revisit later while proceeding with Phase 2 (Encrypted storage) first. Phase 1 remains incomplete until these physical mobile and two-device/restricted-network gates pass or platform support is explicitly revisited.
