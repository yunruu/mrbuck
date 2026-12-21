---
status: testing
phase: 01-platform-feasibility
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md, 01-04-SUMMARY.md, 01-05-SUMMARY.md]
started: 2026-12-21T07:48:00Z
updated: 2026-12-21T08:09:26.708Z
---

## Current Test

number: 2
name: Installed Mac Chrome offline restart and comparison
expected: |
  Before closing the lab, save both setup entries from Session measurements. The reported 3,694.1 ms (3.69 s) has no variant label yet.
  Disconnect Wi-Fi and Ethernet, quit the installed lab completely, then reopen it from its icon. Both variants should remain verified without another download.
  With WebGPU selected, click Run five batches once for q4f16 and once for q8. Stay present for both runs. Reconnect afterward.
  Share the setup and batch entries for each variant and note any crashes or thermal warnings. If a variant fails, include the error.
awaiting: user response

## Tests

### 1. Installed Mac Chrome setup
expected: Installed lab shows size before consent and passes the verified q4f16 WebGPU setup.
result: pass
notes: User confirmed both q4f16 and q8 setup on Chrome/158.0.0.0. One setupMs value of 3694.1000000089407 was supplied without a variant label.

### 2. Installed Mac Chrome offline restart and comparison
expected: Both models remain verified after an offline restart. Each completes five consecutive batches without crashes or thermal warnings.
result: [pending]

### 3. Physical iPhone 17
expected: Installed iPhone lab repeats the complete matrix and protected PDF checks.
result: [pending]

### 4. Physical midrange Android
expected: Installed Android lab repeats the complete matrix and protected PDF checks.
result: [pending]

### 5. Storage and protected PDF
expected: Native persistence decisions where available and correct, retry and cancelled protected PDF outcomes.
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
passed: 1
issues: 0
pending: 7
skipped: 0

## Gaps

None reported.
