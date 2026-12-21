---
status: testing
phase: 01-platform-feasibility
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md, 01-04-SUMMARY.md, 01-05-SUMMARY.md]
started: 2026-12-21T07:48:00Z
updated: 2026-12-21T08:14:10.882Z
---

## Current Test

number: 3
name: Mac Chrome storage and protected PDF
expected: |
  Both variants passed the offline restart and all five batches each, with no crashes or thermal warnings. If Session measurements are still visible, save the two batch entries before closing the lab. I couldn’t retrieve them from the installed app.
  In the same Chrome lab, select Measure storage, then Request persistence. Note the storage estimate and whether Chrome reports true or false. Either response is useful.
  Select Correct password, Wrong then retry, and Cancel PDF. Expect “correct verified”, “retry verified”, and “cancel cancelled” respectively.
  Report the storage result and whether all three PDF checks matched.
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
result: [pending]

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
passed: 2
issues: 0
pending: 6
skipped: 0

## Gaps

None reported.
