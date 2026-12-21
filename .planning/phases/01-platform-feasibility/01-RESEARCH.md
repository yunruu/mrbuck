# Phase 1: Platform feasibility - Research

2026-12-21 · Browser feasibility · MEDIUM confidence

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- D-01: Test a base iPhone 17 and this Mac16,6 with Chrome and Safari on shared Wi-Fi. Physical midrange Android and relay-only network evidence remain BLOCKED until available. Never substitute emulation or forced policy tests for those results.
- D-02: Compare two quantisations per platform. Among passing options prefer higher measured accuracy, then smaller installed size, then smaller transfer. Report differences, errors and uncertain measurements.
- D-03: After verified model loss show a persistent non-blocking repair banner. Existing records and backups must remain accessible.
- D-04: After interruption show remaining size and wait for explicit Resume even when online again.
- D-05: On quota failure keep reusable parts and offer cleanup limited to partial model data.
- D-06: Reject corrupt assets. Explain in plain language with retry size and optional technical details.

### Agent discretion

Choose routine engineering details based on official sources. Document alternatives before material changes. Keep infrastructure free, calculations deterministic and model processing on demand and on device. Release resources after use.

### Deferred Ideas (OUT OF SCOPE)

No scope additions. Missing hardware and network tests stay mandatory for this phase.

[VERIFIED: .planning/phases/01-platform-feasibility/01-CONTEXT.md:17-26,60-62]
</user_constraints>

## Summary

Plan a local, isolated PWA with synthetic inputs. Record each browser and installation mode separately. Leave Phase 1 incomplete while Android or relay-only evidence is blocked. [VERIFIED: .planning/ROADMAP.md:25-32] [VERIFIED: .planning/STATE.md:38] “If evidence is missing, report Phase 1 as incomplete.”

Start with a trusted local HTTPS origin, a known-answer model run and offline reload. Verify these before investing in repeated measurements. [CITED: [Secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts)] The phone must trust the Mac’s origin. The Mac’s localhost exception does not establish trust on the phone.

## Architectural Responsibility Map

| Capability | Primary | Secondary | Basis |
|---|---|---|---|
| Compatibility, consent, progress, repair | Browser UI | Local storage adapter | [VERIFIED: .planning/REQUIREMENTS.md:15] |
| Public assets and offline restart | Local HTTPS host | Service worker and separate verified model store | [VERIFIED: .planning/ARCHITECTURE.md:9-22] |
| Inference and PDF | Dedicated local workers | Deterministic fixture scorer | [VERIFIED: .planning/ARCHITECTURE.md:20-22,41] |
| Direct link | Peer browsers | Local ephemeral signalling | [VERIFIED: AGENTS.md:36-37] |

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|---|---|---|
| AI-01 | Primary setup requires a compatible open-source Hugging Face model. Check compatibility, show download size, verify assets, run a local test and explain failures. Preserve access to existing records if cached assets disappear. | Test first setup, failure recovery and independent synthetic record and backup access. [VERIFIED: .planning/REQUIREMENTS.md:15] |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- Use GSD for edits. Record approval in state and restrict execution to separately approved work. Current scope covers Phase 1 synthetic prototypes and benchmarks only. No deployment or automatic progression. Leave the managed profile untouched. [VERIFIED: AGENTS.md:3,64-84] [VERIFIED: .planning/STATE.md:38]
- Follow architecture and roadmap gates. Keep the PWA domain portable and deterministic. Apply learned mappings first, batch only unresolved items, release resources and avoid inference during dragging. Keep users in control of financial changes. [VERIFIED: AGENTS.md:11-21,54]
- Use synthetic fixtures, protect all private inputs, intermediate data, output, logs and backups. Separate public downloads. Explain limits of recovery, unattended sync and remote erasure. Use physical devices alongside automation. [VERIFIED: AGENTS.md:17-21,31-39,54]

## Standard Stack

- Compare `model_q4f16.onnx` (570 MB) against `model_quantized.onnx` (618 MB). The current source maps `q8` to `_quantized`. Verify actual requests against the pinned build. [CITED: [conversion files](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX/tree/main/onnx), [dtype mapping](https://github.com/huggingface/transformers.js/blob/main/packages/transformers/src/utils/dtypes.js)]
- Use the non-thinking template. Verify conversion provenance, licence and notices separately from upstream Apache 2.0. Pin exact revision, tokenizer, configuration, weights, external data if needed and runtime binaries. [CITED: [Qwen](https://huggingface.co/Qwen/Qwen3-0.6B), [conversion](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX)] [VERIFIED: .planning/research/STACK.md:17-19]
- Try WebGPU first. Record backend failures and separately measure any WASM fallback. Browser API detection alone cannot pass the gate. [CITED: [ORT WebGPU](https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html)] [VERIFIED: AGENTS.md:34]

## Package Legitimacy Audit

Read-only npm and GSD checks. Dates and ages refer to the releases observed. No install. [VERIFIED: npm registry]

| npm candidate | Published UTC / age | Weekly downloads | GitHub source | Verdict and action |
|---|---|---:|---|---|
| [@huggingface/transformers](https://huggingface.co/docs/transformers.js/custom_usage) 4.3.2 | Oct 27 / 55d | 4,704,572 | huggingface/transformers.js | OK |
| [onnxruntime-web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) 1.31.1 | Oct 26 / 56d | 8,970,330 | Microsoft/onnxruntime | OK, comparison only |
| [pdfjs-dist](https://mozilla.github.io/pdf.js/getting_started/) 6.5.438 | Nov 1 / 50d | 69,525,262 | mozilla/pdf.js | OK |
| vite 8.4.4 [ASSUMED] | Dec 15 / 6d | 322,261,077 | vitejs/vite | SUS |
| typescript 7.1.2 [ASSUMED] | Dec 17 / 4d | 491,754,761 | microsoft/TypeScript | SUS |
| vitest 5.1.2 [ASSUMED] | Nov 25 / 26d | 209,302,369 | vitest-dev/vitest | SUS |
| @playwright/test 1.66.1 [ASSUMED] | Dec 17 / 4d | 131,766,265 | microsoft/playwright | SUS |

[WARNING: flagged as suspicious — verify before using.] All four SUS entries returned `too-new`. Add a combined `checkpoint:human-verify` before installing any of them. No SLOP verdicts. Postinstall queries returned no script text. Recheck exact pins and transitive scripts. Transformers.js reports `1.31.0-dev.20260914-8d85527a0` for its ORT dependency. Verify that build and match its WASM files before use. [VERIFIED: npm view and GSD package-legitimacy check]

## Architecture Patterns

### System Architecture Diagram

```text
Local HTTPS → public shell → preflight → unsupported → guidance
                              ↓ consent
Pinned public parts → staged verification → interruption → explicit Resume
                              ↓ complete      ↘ corrupt → retry
                       offline local test → ready → worker → score → dispose
Existing synthetic records → independent read / backup → repair banner on model loss
Synthetic PDF → local parser → known text check
Peer A ↔ local signalling ↔ Peer B → direct data channel or explicit failure
```

Proposed flow grounded in [VERIFIED: .planning/ROADMAP.md:25-32] [VERIFIED: .planning/phases/01-platform-feasibility/01-CONTEXT.md:17-26].

1. Serve fixed-size, independently hashed parts locally. Show total manifest bytes before consent. Keep only verified parts after interruption. Recompute remaining bytes after restart and wait for Resume. Preserve reusable parts on quota errors. Scope optional cleanup to staging. Verify complete assets against the trusted manifest before activation. [VERIFIED: .planning/phases/01-platform-feasibility/01-CONTEXT.md:19-22] Avoid depending on range support. A server may return a full response. [CITED: [HTTP ranges](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests)]
2. Measure storage before staging, after activation and after cleanup. Record exact file bytes separately from origin estimates. Request persistence from the page and record true, false, unavailable or error. Exercise both branches synthetically and report actual browser decisions separately. [CITED: [estimate](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate), [persist](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)]
3. Use a fixed answer key for “20 ambiguous rows, an explanation and five repeated batches”. Hold prompts, generation options and facts constant. Count malformed and missing labels as errors. Report correct/20, unsupported explanation claims and raw timings alongside percentiles. Repeat cold load and five batches per candidate, recording cleanup, crashes and thermal warnings. [VERIFIED: .planning/research/PITFALLS.md:5] [VERIFIED: .planning/ROADMAP.md:30-32]
4. Exchange a synthetic nonce over a shared-Wi-Fi channel without TURN. Inspect both selected ICE endpoints, reject relay and record unknown if evidence is missing. Preserve only candidate types. Record explicit failure on an independently confirmed relay-only network when available. [CITED: [selected pair](https://developer.mozilla.org/en-US/docs/Web/API/RTCIceTransport/getSelectedCandidatePair), [candidate types](https://developer.mozilla.org/en-US/docs/Web/API/RTCIceCandidate/type)]

## Don't Hand-Roll

Use PDF.js password handling and worker teardown, browser storage APIs and WebRTC ICE. Keep the experiment limited to known text, persistence outcomes and direct connectivity. [CITED: [PDF input](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html), [loading task](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentLoadingTask.html), [ICE](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Connectivity)]

## Common Pitfalls

- Avoid double caching weights and treating file sizes as peak memory. Record unavailable measurements explicitly. [VERIFIED: .planning/research/STACK.md:19]
- Remove only model assets for the loss test. Clearing the origin would invalidate the independent record and backup test. [VERIFIED: .planning/phases/01-platform-feasibility/01-CONTEXT.md:19-22]
- Test an installed, fully closed PWA with the host unreachable. Check tokenizer, worker and WASM requests as well as weights. [CITED: [custom loading](https://huggingface.co/docs/transformers.js/custom_usage)]

## Code Examples

API references for planning only. Enable `allowLocalModels`, disable `allowRemoteModels`, set `localModelPath` and `env.backends.onnx.wasm.wasmPaths` to verified local resources. Await pipeline `dispose()` or explicitly owned ORT session `release()` on success, cancellation and errors. [CITED: [environment](https://huggingface.co/docs/transformers.js/api/env), [pipelines](https://huggingface.co/docs/transformers.js/api/pipelines), [ORT session](https://onnxruntime.ai/docs/api/js/interfaces/InferenceSession.html)]

For a synthetic protected PDF, pass local bytes to `getDocument`, exercise `onPassword` with wrong, correct and cancelled input, verify expected text and await `destroy()`. [CITED: [PDF loading task](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentLoadingTask.html)]

## Environment Availability

Node v26.13.1 and npm 12.2.3 observed. [VERIFIED: local CLI version probes] Verify local TLS trust, free space and device versions at execution. Physical Android and relay-only network remain “BLOCKED”. [VERIFIED: .planning/phases/01-platform-feasibility/01-CONTEXT.md:17]

## Validation Architecture

### Test Framework

Wave 0 proposal [ASSUMED] — use built-in Node tests with synthetic manifests, corrupt parts, interrupted writes, mock quota denial, a record marker, a backup marker and frozen scoring fixtures. No test files surfaced in the tracked-file scan. [VERIFIED: git ls-files]

### Phase Requirements → Test Map

| Requirement | Automated target after Wave 0 | Physical evidence |
|---|---|---|
| AI-01 setup | `node --test --test-name-pattern=setup` | Preflight, size, integrity, verified inference and unsupported guidance |
| AI-01 recovery | `node --test --test-name-pattern=recovery` | Interrupt, reconnect, explicit Resume, corruption, quota, model loss, offline restart |
| AI-01 comparison | `node --test --test-name-pattern=scoring` | Both candidates per platform, five consecutive batches, zero crashes or thermal warnings |
| Roadmap criterion 3 | Manual, APIs depend on real browser and network decisions | Persistence, local protected PDF and selected direct pair, actual relay-only failure |

[ASSUMED] Proposed commands and test names. [VERIFIED: .planning/ROADMAP.md:30-32] Record OS, browser, hardware, available storage, hashes, actual transfer, installed size, peak memory where measurable and elapsed setup per run.

### Sampling Rate

Run the relevant filter per task and `node --test` per wave. Require physical evidence before closure. Keep failed and blocked rows. Require one passing configuration per platform or revisit support. [VERIFIED: .planning/ROADMAP.md:30-32]

## Security Domain

Apply ASVS Level 1 with high findings blocking. “"security_asvs_level": 1”, “"security_block_on": "high"”. [VERIFIED: .planning/config.json:52-54] Map V2 validation, V3 frontend, V5 file handling and V12 communication to manifest tampering, unsafe model output, hostile PDF input and signalling disclosure. Use size limits, text-only rendering, trusted HTTPS and synthetic canaries in network and log inspections. Exclude account authentication, sessions and vault implementation from this probe. [CITED: [OWASP ASVS 5 controls](https://cornucopia.owasp.org/taxonomy/asvs-5.0/level-1-controls)] [VERIFIED: .planning/ARCHITECTURE.md:9-22]

## Assumptions Log

[ASSUMED] Optional toolchain pins and proposed test commands require verification before use. A failed check changes tooling, never the device evidence requirements.

## Open Questions

Which backend survives each physical run? Can each browser expose reliable memory and thermal observations? Which persistence responses occur naturally? RESOLVED for planning in the Planning resolutions section below. Results require measurements. [VERIFIED: .planning/ROADMAP.md:30-32]

## Sources

Official references appear beside each finding. [VERIFIED: GSD classify-confidence] Cross-checked web research returned MEDIUM. Unmeasured feasibility remains open.

## Metadata

Stack, architecture and pitfalls · MEDIUM. Review dependency versions and upstream model files again before execution.

## Planning resolutions

- RESOLVED for planning — 01-05 measures each backend and variant. Require one verified configuration per platform, offline restart and five consecutive successful batches. Unsupported and failed runs cannot qualify.
- RESOLVED for planning — 01-05 records peak memory where measurable. Mark missing telemetry unavailable with a reason. Require operator confirmation of no visible thermal warning or crash throughout each run. Without observation the run is blocked.
- RESOLVED for planning — 01-05 records native persistence responses separately from injected tests. Document platform limitations. Where supported, unobserved required permission branches stay blocked.

These decisions define the evaluation procedure. Physical outcomes are pending.
