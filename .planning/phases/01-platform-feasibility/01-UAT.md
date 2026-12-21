---
status: testing
phase: 01-platform-feasibility
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md, 01-04-SUMMARY.md, 01-05-SUMMARY.md]
started: 2026-12-21T07:48:00Z
updated: 2026-12-21T15:55:00Z
---

## Current Test

number: 8
name: Mac Safari comparison, Mac unsupported-device check, and Mac Chrome batch telemetry
expected: |
  1. Complete installed Mac Safari comparison (runbook steps 2–7: setup q4f16 and q8, copy Session measurements JSON for setup + offline 5 batches, record storage estimate & Request persistence, protected PDF 3 checks, recovery D-03–D-06, and measurable peak memory via Activity Monitor).
  2. Check unsupported-device guidance (e.g. Chrome/Safari with WebGPU disabled or a browser without WebGPU) and confirm guidance clarity.
  3. (Optional if not already saved) Copy the post-restart 5-batch Session measurements JSON on installed Mac Chrome for q4f16 and q8 so Mac Chrome has complete numeric batch latency/accuracy alongside setup.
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
notes: Mac Chrome (Chrome/158.0.0.0) recovery checks D-03 (model loss, persistent repair banner, control read & backup export across quit/reopen), D-06 (corrupt part rejection with retry size & technical details), D-05 (simulated quota retention across quit/reopen & Clear partial files preserving control record), and D-04 (manual Stop/Resume & Repair) all verified PASS by user (2026-12-21). Remaining for Test 8: installed Mac Safari full pass (setup, offline 5 batches with telemetry, storage/persistence, PDF, recovery, peak memory) and unsupported-device guidance check.

## Summary

total: 8
passed: 3
issues: 0
pending: 5
skipped: 0

## Gaps

None reported.
