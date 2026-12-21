# Phase 1 feasibility report · 21 December 2026

**Incomplete.** AI-01 and all three physical gates remain open. No platform is approved. No subsequent phase may start.

## Measured results

Mac16,6, Apple silicon arm64, 36 GiB RAM, macOS 27.2.1 build 26B131. Free disk at preflight 732 GiB. Google Chrome 159.0.8154.108 in isolated headless mode, loopback HTTP, disposable profiles. Node 26.13.1, npm 12.2.3, Transformers.js 4.3.2, ORT Web 1.31.0-dev.20260914-8d85527a0, PDF.js 6.5.438. See [raw measurements](measurements.json) for timings, origin estimates and payload counts. Model revision 79346d370dfae34801d26993fda9ae2372900fd0 and [pinned hashes](../../../experiments/phase1/model.json). Both variants include configuration and tokenizer files.

| WebGPU requested, explicit IDs | q4f16 | q8 |
|---|---:|---:|
| Installed model payload and received bytes | 578,918,903 | 626,816,728 |
| Setup through local test | 4.376 s | 4.526 s |
| Cold worker load | 1.921 s | 1.793 s |
| Valid batches | 5/5 | 5/5 |
| Correct per batch | 14/20 | 18/20 |
| Median batch | 1.564 s | 30.442 s |
| Nearest-rank p95 | 1.648 s | 31.868 s |

Setup excludes preflight, public asset preparation and shared offline runtime (29,248,950 bytes of runtime files). Received bytes count completed application bodies, excluding HTTP overhead. Installed payload excludes IndexedDB overhead. Origin usage is an estimate. Both variants ran sequentially in one profile. Other automated runs overlapped part of the comparison. Browser requested WebGPU, with no per-operator hardware attribution. Sampled renderer RSS reached 4,999,056 KiB during q8. This is a point observation, not a measured process-tree or GPU peak. No crash observed during the recorded comparison. Physical thermal observations unavailable.

Each batch used the same 20 synthetic descriptions, four categories, a constrained explanation and supplied integer. Greedy decoding with thinking disabled, 192 new tokens maximum. The five repetitions test stability on 20 distinct examples. They do not represent 100 independent examples. The benchmark validates a supplied reason and amount, not advice quality. The original positional array format failed schema checks in every recorded batch on both WebGPU and WASM. The q8 WASM rerun consistently returned 18 labels. The corrected format requires exact IDs. Only the WebGPU comparison used that revision. Do not compare latency across different prompts as a backend ranking.

## Physical observations

On 21 December 2026 the tester reported successful installed Mac setup for both q4f16 and q8 in Chrome/158.0.0.0. One setupMs reading of 3694.1000000089407 (3.6941 s) is unassigned pending the per-variant entries. The tester confirmed that both variants remained verified after offline restart and completed five consecutive batches each with zero crashes and zero observed thermal warnings. Physical batch timings, accuracy and peak memory remain unreported (tester confirmed saving Session measurements; awaiting paste). Keep these results separate from Chrome 159 automation.

In the same installed Mac Chrome/158.0.0.0 session (user-reported, 21 December 2026):
- **Storage estimate:** `usage` 1,227,018,067 bytes (~1.23 GB), `quota` 11,964,436,307 bytes (~11.96 GB), `availableEstimate` 10,737,418,240 bytes (10.0 GiB), `persisted: false`.
- **Native persistence request:** `Request persistence` returned `Persistence false` (native denial even in an installed Mac Chrome PWA). This reinforces the architectural assumption that browser storage must be treated as evictable and that recovery keys, encrypted backups and non-blocking model repair (D-03) are mandatory. Native persistence grant where available remains untested on physical devices.
- **Local password-protected PDF decoding:** All three checks passed — `correct verified`, `retry verified`, and `cancel cancelled`.

## Acceptance

| Roadmap criterion | Verdict | Evidence still needed |
|---|---|---|
| 1 · Two variants on physical iPhone, midrange Android and laptop | BLOCKED | Headless Chrome measured. Mac Chrome setup and offline stability passed. Full Mac Chrome telemetry (paste/fresh timings, accuracy, memory), Mac Safari, iPhone 17 and midrange Android comparisons pending. |
| 2 · Primary setup, recovery, offline and five clean batches | BLOCKED | Chrome setup, interrupted resume, damage rejection, quota, loss and offline inference passed in automation. Installed Mac Chrome restart and operator-observed stability passed. Physical recovery (D-03–D-06), unsupported guidance and remaining device checks are pending. |
| 3 · Persistence, password PDF and direct pairing | BLOCKED | Physical Mac Chrome native persistence denial (`false`) and all three protected PDF checks (`correct verified`, `retry verified`, `cancel cancelled`) passed. Native persistence grant where available, physical PDF on iPhone/Android/Safari, two-device shared Wi-Fi echo and independently restricted network failure pending. |

**PASS in Chrome**  The recovery run retained 912 verified bytes after injected quota failure. Resume fetched 578,917,991 bytes in 5.476 s including the local test. Offline retest fetched zero model parts. Removing q4f16 preserved independent synthetic control access and backup bytes. Repair fetched 578,918,903 bytes in 4.809 s. PDF correct, wrong-then-retry and cancellation passed. Same-browser ICE host/host echo succeeded on both ends. No TURN or financial payload was used. This does not establish two-device connectivity.

**FAIL for initial array output**  Both variants failed the original output contract. No accuracy was inferred from malformed batches. The revised WebGPU probe passed schema validation. An earlier q8 automation run also failed to persist a programmatic backend selection. Dispatching its change event fixed the reload check.

## Decision

Prefer q8 provisionally on this sample under D-02. It gained four correct labels per batch but took about 19 times as long and added 47,897,825 payload bytes. Avoid selecting a production default from this narrow workload. Repeat the indexed workload on installed devices, isolate concurrent activity, collect physical observations and enlarge the labeled set before committing to support. Retain PWA-first architecture pending those results. If a platform cannot pass, compare alternative local runtimes or models before changing support. No roadmap expansion recommended.

See the [runbook](../../../experiments/phase1/README.md), [review](01-REVIEW.md) and [plans](../../ROADMAP.md).
