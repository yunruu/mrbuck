---
status: testing
phase: 01-platform-feasibility
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md, 01-04-SUMMARY.md, 01-05-SUMMARY.md]
started: 2026-12-21T07:48:00Z
updated: 2026-12-21T16:12:00Z
---

## Current Test

number: 4
name: Physical iPhone 17 (plus remaining unsupported-device guidance and Test 6 shared Wi-Fi pairing)
expected: |
  1. Complete the quick unsupported-device guidance check on Mac (disable WebGPU and confirm actionable error guidance) plus confirm Safari Dock-installed vs tab mode and whether any thermal warning/peak memory was observed during Safari batches.
  2. Set up trusted LAN HTTPS (cert.pem / key.pem in experiments/phase1/.local/ with LAB_HOST=<LAN_HOST> npm run serve -- --lan) to run Test 4 (Physical iPhone 17 installed PWA matrix + PDF + persistence + recovery) and Test 6 (two-device shared Wi-Fi WebRTC direct echo between Mac and iPhone 17).
awaiting: user response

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
result: [pending]

### 5. Physical midrange Android
expected: Installed Android lab repeats the complete matrix and protected PDF checks.
result: [pending]

### 6. Shared Wi-Fi pairing
expected: Both physical peers confirm the direct echo, without a relay.
result: [pending]

### 7. Restricted network
expected: A network independently known to require relay produces explicit failure.
result: [pending]

### 8. Mac Safari comparison and Mac recovery checks
expected: Follow runbook steps 3–6 for installed Safari and complete recovery and unsupported-device checks in both browsers. Record memory where measurable.
result: [in_progress]
notes: |
  Mac Chrome (Chrome/158.0.0.0) recovery checks D-03 through D-06 verified PASS (2026-12-21).
  Mac Safari (Version/27.2 Safari/605.1.15) verified PASS on storage/persistence (initial usage 29,307,346 / quota 82,463,372,084 / persisted:false -> Request persistence returned "Persistence true"), protected PDF 3/3 (correct verified, retry verified, cancel cancelled), clean WebGPU setup (q4f16 5776 ms, q8 5550 ms), offline 5 consecutive batches with 0 received bytes (q4f16: cold 1733 ms, 5/5 valid, 14/20, median 1839 ms, p95 8932 ms; q8: cold 1869 ms, 5/5 valid, 18/20, median 45567 ms, p95 75835 ms), and all recovery tests (D-03–D-06).
  Remaining small items to close Test 8: confirm Safari installed Dock app vs tab mode + crash/thermal/peak memory note, and run unsupported-device guidance check (WebGPU disabled).

## Summary

total: 8
passed: 3
issues: 0
pending: 5
skipped: 0

## Gaps

None reported.
