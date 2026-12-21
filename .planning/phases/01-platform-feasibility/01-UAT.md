---
status: testing
phase: 01-platform-feasibility
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md, 01-04-SUMMARY.md, 01-05-SUMMARY.md]
started: 2026-12-21T07:48:00Z
updated: 2026-12-21T07:48:00Z
---

## Current Test

number: 1
name: Installed Mac Chrome setup
expected: |
  In ~/Documents/mrbuck run npm run serve. Open http://127.0.0.1:4173/ in Chrome, install the lab and launch it from the installed icon. Use synthetic controls only.
  Expect “Offline shell ready” and 578,918,903 bytes for q4f16. Select WebGPU and click Install / Resume. Expect “Local test passed” and zero remaining bytes.
  Report whether setup passed, Chrome version, setup time from Session measurements and any warnings. Keep the installed lab for the offline check.
awaiting: user response

## Tests

### 1. Installed Mac Chrome setup
expected: Installed lab shows size before consent and passes the verified q4f16 WebGPU setup.
result: [pending]

### 2. Mac offline restart and comparison
expected: Follow the runbook steps 3–6 with both variants in installed Chrome and Safari. Document five consecutive runs, no crashes or warnings, recovery, unsupported guidance and memory where measurable.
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

## Summary

total: 7
passed: 0
issues: 0
pending: 7
skipped: 0

## Gaps

Physical midrange Android and relay-only network currently unavailable. See EVIDENCE.md.
