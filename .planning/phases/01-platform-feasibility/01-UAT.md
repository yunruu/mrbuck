---
status: testing
phase: 01-platform-feasibility
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md, 01-04-SUMMARY.md, 01-05-SUMMARY.md]
started: 2026-12-21T07:48:00Z
updated: 2026-12-21T15:25:00Z
---

## Current Test

number: 8a
name: Mac Chrome saved measurements and recovery checks (part of Test 8)
expected: |
  Paste the saved Session measurements lines from Mac Chrome Tests 1–2 if available (to attribute setupMs and record physical batch latency/accuracy).
  Then exercise Mac Chrome recovery flows (D-03 through D-06): Seed controls, Remove selected test model, reopen to confirm persistent repair banner while Read control and Export synthetic backup still work, then verify corruption rejection, simulated quota retention across reopen without auto-download, Clear partial files, and Stop/Resume.
awaiting: user response

## Tests

### 1. Installed Mac Chrome setup
expected: Installed lab shows size before consent and passes the verified q4f16 WebGPU setup.
result: pass
notes: User confirmed both q4f16 and q8 setup on Chrome/158.0.0.0. One setupMs value of 3694.1000000089407 was supplied without a variant label.

### 2. Installed Mac Chrome offline restart and comparison
expected: Both models remain verified after an offline restart. Each completes five consecutive batches without crashes or thermal warnings.
result: pass
notes: Both models remained verified offline. Five batches per variant completed without crashes or thermal warnings. User report only. Physical latency and accuracy not supplied.

### 3. Mac Chrome storage and protected PDF
expected: Native persistence decisions where available and correct, retry and cancelled protected PDF outcomes.
result: pass
notes: User-reported on installed Mac Chrome (Chrome/158.0.0.0). Measure storage returned {"usage":1227018067,"quota":11964436307,"availableEstimate":10737418240,"persisted":false}. Request persistence returned "Persistence false" (native denial observed on installed Chrome). Protected PDF checks matched all three expected outcomes: "correct verified", "retry verified", and "cancel cancelled". Native persistence grant (where available) remains to be tested on a browser/profile that grants it; online/offline state during PDF probe not explicitly stated. User also confirmed preserving Session measurements from Tests 1–2 (awaiting paste).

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
result: [pending]

## Summary

total: 8
passed: 3
issues: 0
pending: 5
skipped: 0

## Gaps

None reported.
