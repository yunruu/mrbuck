---
phase: 01
slug: platform-feasibility
status: draft
nyquist_compliant: false
wave_0_complete: true
---
# Phase 1 — Validation strategy

## Test Infrastructure

Use Node's test runner with synthetic inputs. No remote financial fixtures. Establish npm test in the first plan.

## Sampling Rate

Run focused node --test files per change and npm test after each wave and before UAT. Target feedback under 60 seconds for unit tests.

## Per-Task Verification Map

| AI-01 probe | Automated check | Manual evidence |
| --- | --- | --- |
| Installation | Hash, size, interruption and quota tests | Actual transfer and offline restart |
| Recovery | Reject corruption, retain unrelated markers | Repair guidance and explicit Resume |
| Inference | Deterministic scoring, invalid output | Two variants, exact runtime, five repeated batches, timing and thermal observations |
| Storage and PDF | Local fixture and failure handling | Permission outcomes and password decode |
| Connectivity | Reject relay and handle timeout | Two devices on shared and restricted networks |

## Wave 0 Requirements

- [x] Establish test command, isolated harness and fixtures.

## Manual-Only Verifications

Record OS, browser, device, free space, setup time, asset identity and peak memory where available. Keep unsupported or unavailable checks explicit. Require one passing configuration per platform and no crash or thermal warning during the five batches.

## Validation Sign-Off

Pending execution, security review and physical results.

## Pre-execution checks

- 01-01 `node --test experiments/phase1/test/contracts.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-01 `node --test experiments/phase1/test/prepare.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-01 `node --test experiments/phase1/test/server.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-02 `node --test experiments/phase1/test/model-store.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-02 `node --test experiments/phase1/test/install.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-03 `node --test experiments/phase1/test/scoring.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-03 `node --test experiments/phase1/test/inference.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-04 `node --test experiments/phase1/test/probes.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-04 `node --test experiments/phase1/test/pairing.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-05 `node --check experiments/phase1/app.mjs && node --check experiments/phase1/sw.mjs && npm test` — syntax valid. Execution pending creation of listed files.
- 01-05 `node --test experiments/phase1/test/browser.test.mjs experiments/phase1/test/evidence.test.mjs` — syntax valid. Execution pending creation of listed files.
- 01-05 `npm test` — syntax valid. Execution pending creation of package.json and test suite.

## Execution record

On 2026-12-21 all nine focused Node test files and both integration test files ran under npm test. All 15 tests passed, including Chrome. npm run check passed for strict TypeScript browser sources and contracts. Browser modules use .mts in place of the proposed .mjs where typed interfaces were useful. The Chrome runner executes server-stripped modules. This replaces the planned app.mjs syntax check. Human validation is open. See EVIDENCE.md for the separate model validity, environment and physical gates.
