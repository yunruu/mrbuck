---
phase: 01-platform-feasibility
verified: 2026-12-21T07:50:51Z
status: gaps_found
score: 8/18 must-haves verified
covered_files: [".gitignore",".npmrc",".planning/phases/01-platform-feasibility/01-01-PLAN.md",".planning/phases/01-platform-feasibility/01-01-SUMMARY.md",".planning/phases/01-platform-feasibility/01-02-PLAN.md",".planning/phases/01-platform-feasibility/01-02-SUMMARY.md",".planning/phases/01-platform-feasibility/01-03-PLAN.md",".planning/phases/01-platform-feasibility/01-03-SUMMARY.md",".planning/phases/01-platform-feasibility/01-04-PLAN.md",".planning/phases/01-platform-feasibility/01-04-SUMMARY.md",".planning/phases/01-platform-feasibility/01-05-PLAN.md",".planning/phases/01-platform-feasibility/01-05-SUMMARY.md",".planning/phases/01-platform-feasibility/01-CONTEXT.md",".planning/phases/01-platform-feasibility/01-REVIEW.md",".planning/phases/01-platform-feasibility/01-VALIDATION.md",".planning/phases/01-platform-feasibility/EVIDENCE.md",".planning/phases/01-platform-feasibility/measurements.json","README.md","experiments/phase1/README.md","experiments/phase1/app.mts","experiments/phase1/contracts.mjs","experiments/phase1/evidence.mts","experiments/phase1/fixtures.mjs","experiments/phase1/icon.svg","experiments/phase1/index.html","experiments/phase1/inference.mts","experiments/phase1/inference.worker.mts","experiments/phase1/install.mts","experiments/phase1/make-fixture.swift","experiments/phase1/manifest.webmanifest","experiments/phase1/model-store.mts","experiments/phase1/model.json","experiments/phase1/pairing.mts","experiments/phase1/prepare.mjs","experiments/phase1/probes.mts","experiments/phase1/scoring.mts","experiments/phase1/server.mjs","experiments/phase1/sw.mjs","experiments/phase1/synthetic.pdf","experiments/phase1/test/browser.test.mjs","experiments/phase1/test/contracts.test.mjs","experiments/phase1/test/evidence.test.mjs","experiments/phase1/test/inference.test.mjs","experiments/phase1/test/install.test.mjs","experiments/phase1/test/model-store.test.mjs","experiments/phase1/test/pairing.test.mjs","experiments/phase1/test/prepare.test.mjs","experiments/phase1/test/probes.test.mjs","experiments/phase1/test/scoring.test.mjs","experiments/phase1/test/server.test.mjs","experiments/phase1/tsconfig.json","package-lock.json","package.json"]
covered_digest: "v4:sha256:012ff31420c98546b4f55055d441f0fd337d4086afd02079af130df83d04806a"
behavior_unverified: 6
overrides_applied: 0
decision_coverage: {honored: 6, total: 6, not_honored: []}
gaps:
  - truth: "Record both quantisations on physical iPhone, midrange Android and laptop with a passing configuration per platform or revisit support."
    status: failed
    reason: "The only indexed comparison is headless Chrome on Mac16,6. No platform has an installed passing run."
    artifacts:
      - path: ".planning/phases/01-platform-feasibility/measurements.json"
        issue: "Six automated runs, no physical matrix or per-run physical provenance."
    missing:
      - "Record both variants on each physical target with the roadmap metadata, then decide support."
  - truth: "Demonstrate installation, recovery, unsupported guidance, offline restart and five clean batches per supported device."
    status: failed
    reason: "No installed offline relaunch or observed crash and thermal record per target."
    artifacts:
      - path: ".planning/phases/01-platform-feasibility/EVIDENCE.md"
        issue: "Recovery evidence covers automated Chrome only."
    missing:
      - "Exercise D-03 through D-06 and unsupported guidance, then record five consecutive valid offline batches with zero crashes and thermal warnings."
  - truth: "Demonstrate persistence outcomes, protected local PDF and direct pairing on shared and restricted networks."
    status: failed
    reason: "An injected grant and same-browser echo leave native grant and both physical network outcomes open."
    artifacts:
      - path: ".planning/phases/01-platform-feasibility/EVIDENCE.md"
        issue: "No two-device echo or independently confirmed relay-only failure."
    missing:
      - "Record native permission outcomes where available, protected PDF results, shared Wi-Fi nonce confirmation and explicit restricted-network failure."
behavior_unverified_items:
  - truth: "Readiness requires verified local inference and controls survive model loss."
    test: "Remove the model after setup and reopen."
    expected: "Readiness clears while record and backup remain accessible."
    why_human: "Unit tests inject the answer and use memory storage."
  - truth: "Setup accepts only actual verified local inference."
    test: "Run the known answer offline with intact and damaged assets."
    expected: "Only verified assets producing 7 enable batches."
    why_human: "The installer test injects a boolean."
  - truth: "Password-protected synthetic PDF decodes locally only with the right password."
    test: "Exercise correct, wrong then retry and cancel offline."
    expected: "Only correct input yields the known text."
    why_human: "The browser test requires a live origin."
  - truth: "Direct pairing verifies an exchange or reports failure without relay."
    test: "Pair on shared Wi-Fi and an independently restricted network."
    expected: "Both peers confirm direct echo or fail explicitly without relay."
    why_human: "Parser checks cannot exercise peer timing or topology."
  - truth: "Installed setup survives full close and offline restart."
    test: "Quit the installed PWA and reopen with host unreachable."
    expected: "The local test succeeds without new parts."
    why_human: "A browser reload cannot establish installed lifecycle behavior."
  - truth: "Every recovery path remains visible and synthetic controls survive loss."
    test: "Exercise interruption, corruption, quota, loss, export and repair."
    expected: "Progress survives until explicit action and controls remain usable."
    why_human: "Store tests cannot establish persistent UI state or file export."
---

# Phase 1 platform feasibility verification

**Goal** — Verify a viable local model, browser storage and direct connectivity path before committing to the stack.

Initial verification on 2026-12-21T07:50:51Z. **gaps_found**. Physical evidence is a deliverable. Missing observations block approval without establishing that any device failed.

## Observable truths

| # | Contract | Status | Evidence |
|---|---|---|---|
| 1 | Roadmap 1 · OS, browser, hardware, storage, hashes, transfer, measurable peak memory and setup for two variants on three physical platforms. One passing configuration each or revisit support. | FAILED · BLOCKER | Six rows in measurements.json cover a single headless environment. RSS sample is not peak memory. No qualifying installed run. |
| 2 | Roadmap 2 · Verified installation, interruption, corruption, unsupported guidance, offline restart and five consecutive batches without crashes or thermal warnings per device. | FAILED · BLOCKER | Neither indexed row includes physical thermal or crash observations. Installed restart and unsupported guidance remain open. |
| 3 | Roadmap 3 · Persistence denied and granted where available, local protected PDF, shared-network pairing, relay-only failure and revised assumptions. | FAILED · BLOCKER | EVIDENCE.md records denial, injected grant, PDF and same-browser exchange. Neither physical network result exists. |
| 4 | 01-01 · Isolated suite works without model downloads or external network. | VERIFIED | package.json runs local Node tests. Browser test line 19 skips without prepared assets. Four independent named checks ran locally. |
| 5 | 01-01 · Identify bytes for both variants. | VERIFIED | model.json and prepare.mjs:32–60 pin files and derive part and runtime hashes. Recomputed payloads match both indexed rows. |
| 6 | 01-01 · Trusted local origin restricts resources. | VERIFIED | server.mjs:11–47 builds explicit routes, checks Host and GET, and limits parts to manifest ranges. LAN trust requires the documented certificate. |
| 7 | 01-02 · Show actual size and actionable compatibility before transfer. | UNCERTAIN · WARNING | app.mts:85–95,117–142 renders sizes and checks before part retrieval. Specific compatibility failures appear under technical details. Confirm clarity on unsupported hardware. |
| 8 | 01-02 · Preserve progress through interruption and quota until explicit resume or cleanup. | VERIFIED | Named quota test retained one remaining byte across both errors and restored three after cleanup. app.mts:162–170 binds explicit actions. |
| 9 | 01-02 · Only verified candidates become ready and loss preserves controls. | PRESENT_BEHAVIOR_UNVERIFIED · WARNING | install.mts:16–30 and model-store.mts:66–98 separate activation and controls. Named tests cover the gate but omit real control export. |
| 10 | 01-03 · Require actual local inference for setup. | PRESENT_BEHAVIOR_UNVERIFIED · WARNING | inference.worker.mts:12–37 reads verified assets and checks 7. Named test supplies a boolean. |
| 11 | 01-03 · Compare variants on identical inputs including errors and uncertainty. | VERIFIED | fixtures.mjs, scoring.mts and evidence.mts:18–30 feed comparison. Raw indexed runs have five scores each. Four older array runs have zero valid batches. |
| 12 | 01-03 · Terminate cancelled and failed workers. | VERIFIED | inference.mts:9–25 and named worker test exercise termination on success, failure and abort. GPU memory reclamation remains unmeasured. |
| 13 | 01-04 · Distinguish permission outcomes. | VERIFIED | probes.mts:2–7 returns true, false or null. app.mts:13–14,29–30 renders the returned value or exception. Native outcome evidence remains under criterion 3. |
| 14 | 01-04 · Decode protected PDF only with correct password. | PRESENT_BEHAVIOR_UNVERIFIED · WARNING | probes.mts:9–34 checks password count and known text. Browser test requires a server. |
| 15 | 01-04 · Verify direct exchange or report failure or uncertainty without relay. | PRESENT_BEHAVIOR_UNVERIFIED · WARNING | pairing.mts:1–80 filters candidates, checks nonce and times out. No physical peer test. |
| 16 | 01-05 · Repeat local test after installed offline reopen. | PRESENT_BEHAVIOR_UNVERIFIED · WARNING | sw.mjs:11–34 caches shell and runtime. Browser reload cannot prove full installed restart. |
| 17 | 01-05 · Visible recovery branches and usable controls after loss. | PRESENT_BEHAVIOR_UNVERIFIED · WARNING | app.mts:17–26,92–95,134–171 exposes independent controls and repair. Confirm persistent guidance and export. |
| 18 | 01-05 · Separate automation from physical verdict and stay incomplete. | VERIFIED | EVIDENCE.md explicitly withholds approval. Named evidence test rejects sparse and simulated records. App comparison is provisional. |

**Score** — 8/18 verified, six behavior checks open, one human judgment open and three failed evidence gates. No prior verification, overrides, prohibitions or later milestone assignment for these feasibility gates.

## Required artifacts and key links

Paths below use experiments/phase1 unless indicated. GSD artifact counts were 4/4, 0/3, 0/3, 0/3 and 3/5. Link queries confirmed zero literal links across 14 declarations. Manual inspection resolved the source locations and call paths below. Stale plan paths remain a tooling warning.

| Plan | Actual artifacts | Wiring and data flow |
|---|---|---|
| 01 | Root package.json, contracts.mjs, prepare.mjs, server.mjs | WIRED · Preparation imports validate and emits inventory. Server imports preparation constants and reads the manifest into allowlisted byte ranges. |
| 02 | install.mts, model-store.mts including controls in place of records.mjs | WIRED · Installer stages and activates through the store. Store imports digest from contracts and keys data by revision and variant. Separate controls database serves record and backup. |
| 03 | scoring.mts, inference.mts, inference.worker.mts | WIRED · Scoring imports fixtures. Job dispatch starts the worker which calls score and stats and returns results to app. |
| 04 | probes.mts, synthetic.pdf, pairing.mts, test/pairing.test.mjs | WIRED · PDF.js reads bounded fixture bytes. Pairing tests import direct and parse. Browser test exercises echo. Timeout behavior lacks a named test. |
| 05 | index.html, app.mts, sw.mjs, test/browser.test.mjs, phase EVIDENCE.md | WIRED · HTML loads app, which registers the worker and calls installer, inference, permission/PDF and pairing handlers. Node discovers browser test. Evidence links raw measurements and runbook. |

### Data-flow trace

| Rendered value | Source and path | Status |
|---|---|---|
| Size, readiness, repair | Manifest and IndexedDB part digests through selection and refresh | FLOWING |
| Batch results and comparison | Verified local worker generation through score, stats, runs and compare | FLOWING |
| Record and export | Explicit synthetic seed through independent IndexedDB read and Blob URL | FLOWING · synthetic scope |
| Permissions, PDF, connection | Storage API, protected bytes and RTC candidate and nonce callbacks through show | FLOWING |
| Physical decision | Manual evidence review. eligible is test-only and compare explicitly labels results provisional. | Incomplete |

### Behavioral spot-checks

Each command used `node --test --test-name-pattern="^NAME$" experiments/phase1/test/FILE.test.mjs`. Each ran one test and passed in under ten seconds.

| FILE | NAME | Result |
|---|---|---|
| install | setup requires explicit retry, rejects corruption and failed known answer | PASS |
| install | quota and interruption retain reusable parts until explicit cleanup | PASS |
| inference | dedicated worker terminates on success, failure or cancellation | PASS |
| evidence | missing observations, emulation, warnings and short runs cannot pass | PASS |

### Probe execution and test quality

No declared or conventional shell probes. No service, full suite or benchmark launched during verification. Raw indexed WebGPU results give q4f16 578,918,903 bytes, 14/20 per batch and median 1.564 s. q8 used 626,816,728 bytes, 18/20 and 30.442 s. Repeated inputs cover 20 distinct descriptions. Neither run establishes support.

| Tests linked to AI-01 | Active | Skipped by definition | Circular | Strongest assertion |
|---|---:|---:|---|---|
| contracts, prepare, scoring, probes, pairing | 7 | 0 | No | Values against fixture inputs and fixed keys |
| install, model-store, inference, evidence | 6 | 0 | No | State transitions and eligibility values |
| server, browser | 2 | Browser conditional | No | Route and workflow checks. RECOVERY and BENCH require explicit flags. |

### Requirements and anti-patterns

**AI-01 · 01-01 through 01-05 · BLOCKED** — Compatible open-source Hugging Face setup, download size, verification, local test, failure guidance and access after asset loss have prototype paths. Physical usability and recovery remain unproven. No orphan requirements. Decision coverage tooling recognized D-01 through D-06. This measures traceability only.

No unresolved debt comments or empty user-facing handlers found. The uppercase sequence inside package-lock.json:850 is integrity data. app.mts:66 ignores an update rejection while separately bounding readiness. The review records limits on early worker requests, packet and platform log visibility. No independent security clearance inferred.

### Human verification required

1. **Physical comparison and offline recovery** — Follow experiments/phase1/README.md steps 1–6 over trusted HTTPS. Test base iPhone 17 and Mac16,6 in Chrome and Safari, plus physical midrange Android. Separate browser and installed modes. Record roadmap metadata, consent, verified known answer, D-03 through D-06, unsupported guidance, full close and offline restart with host unreachable. Expect both variants measured and one passing configuration per platform with five consecutive valid batches and explanations, zero crashes and thermal warnings, explicit resume, repair and accessible backup. Only physical observation establishes lifecycle, guidance clarity and thermal behavior.
2. **Storage, PDF and peers** — Follow steps 2, 7 and 8. Record native grant and denial where available. Expect correct and retry to verify, cancel to stop, two physical peers to confirm a shared Wi-Fi nonce, and an independently confirmed relay-only network to fail explicitly. Browser policy and same-host simulation cannot establish these outcomes.

### Gaps summary

Keep Phase 1 incomplete. Collect the missing physical observations or explicitly revisit platform support. No stack or platform approval follows from the automated comparison.

_Verified 2026-12-21T07:50:51Z by gsd-verifier._
