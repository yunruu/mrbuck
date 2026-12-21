# Phase 1 feasibility report · 21 December 2026

**Incomplete (remaining mobile & network UAT postponed by user override on 22 December 2026).** AI-01 and all three physical gates remain open on mobile/two-device targets. Laptop (`Mac16,6`) passed across Mac Chrome 158 and Mac Safari 27.2. Per explicit user decision on 22 December 2026, UAT Tests 4–7 are postponed to later so Phase 2 (Encrypted storage) may proceed first; Phase 3 and later remain locked. See [STATE.md](../../STATE.md).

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

On 21 December 2026 the tester reported installed Mac setup and stability results in Chrome/158.0.0.0 (macOS, `revision: 79346d370dfae34801d26993fda9ae2372900fd0`, `@huggingface/transformers: 4.3.2`, `onnxruntime-web: 1.31.0-dev.20260914-8d85527a0`, `pdfjs-dist: 6.5.438`). Keep all physical Chrome 158 observations separate from Chrome 159 headless automation.

- **Attributed installed Mac Chrome/158.0.0.0 setup measurements (user-supplied session log, clean baseline `36,126,894` bytes after prior model removal):**
  - `q4f16` (`webgpu`): `setupMs` `3443.800000011921` (**3.444 s**), `installed` `578,918,903` bytes, `receivedPayloadBytes` `578,918,903` (`syntheticFault: ""`), origin estimate `36,126,894` → `608,520,360` bytes (`persisted: false`).
  - `q8` (`webgpu`): `setupMs` `3516.7999999970198` (**3.517 s**), `installed` `626,816,728` bytes, `receivedPayloadBytes` `626,816,728` (`syntheticFault: ""`), origin estimate `608,520,360` → `1,231,578,469` bytes (`persisted: false`).
  - *(An earlier initial setup reading of `3694.1000000089407 ms` remains unattributed and superseded for attribution by the clean per-variant session log above.)*
- **Offline restart & stability (user-reported):** Both `q4f16` and `q8` remained verified after offline restart and completed five consecutive batches each with zero crashes and zero observed thermal warnings. Physical batch timings (`coldMs`, `median`, `p95`), accuracy (`correct`), and peak memory remain unreported (the supplied session log covered setup prior to the offline restart).
- **Storage estimate (user-reported, post-setup):** `usage` `1,227,018,067` bytes (~1.23 GB), `quota` `11,964,436,307` bytes (~11.96 GB), `availableEstimate` `10,737,418,240` bytes (10.0 GiB), `persisted: false`.
- **Native persistence request (user-reported):** `Request persistence` returned `Persistence false` (native denial even in an installed Mac Chrome PWA). This reinforces the architectural assumption that browser storage must be treated as evictable and that recovery keys, encrypted backups and non-blocking model repair (D-03) are mandatory. Native persistence grant where available remains untested on physical devices.
- **Local password-protected PDF decoding (user-reported):** All three checks passed — `correct verified`, `retry verified`, and `cancel cancelled`.
- **Mac Chrome recovery checks (`D-03`–`D-06`, user-reported):** All four recovery checks verified PASS on installed Mac Chrome/158.0.0.0:
  - `D-03` (model loss): removing `q4f16` kept the persistent repair banner visible after quit/reopen with zero auto-download, while `Read control` (`synthetic-record`) and `Export synthetic backup` (`synthetic-backup.txt`) remained usable; explicit `Repair` passed local test and cleared the banner.
  - `D-06` (corrupt asset rejection): `Corrupt next downloaded part` rejected damaged bytes with retry size and technical details.
  - `D-05` (quota failure & partial cleanup): `Simulate quota after one part` retained verified partial bytes across quit/reopen with no auto-download; `Clear partial files` reset remaining bytes while preserving the synthetic control record.
  - `D-04` (interruption & explicit resume): manual `Stop` retained progress until explicit `Install / Resume` / `Repair` completed.

### Physical Mac Safari 27.2 observations (21–22 December 2026)

User-reported on `Mac16,6` with `Version/27.2 Safari/605.1.15` (verified in both **Add to Dock** installed app and browser tab; peak memory via Activity Monitor and explicit thermal telemetry were not separately measured; zero crashes reported), `revision: 79346d370dfae34801d26993fda9ae2372900fd0`, `@huggingface/transformers: 4.3.2`, `onnxruntime-web: 1.31.0-dev.20260914-8d85527a0`, `pdfjs-dist: 6.5.438`:

| Physical Mac Safari `27.2` (`webgpu`) | `q4f16` | `q8` |
|---|---:|---:|
| Installed & received payload bytes | `578,918,903` | `626,816,728` |
| Setup through local test (`setupMs`) | **5.776 s** (`5776 ms`) | **5.550 s** (`5550 ms`) |
| Origin usage estimate (`before → after`) | `29.3 MB → 608.2 MB` (`persisted: true`) | `608.2 MB → 1,235.1 MB` (`persisted: true`) |
| Cold worker load (`coldMs`, offline) | **1.733 s** (`1733 ms`) | **1.869 s** (`1869 ms`) |
| Offline received payload bytes | `0` | `0` |
| Valid batches | **5/5** | **5/5** |
| Correct per batch | **14/20** | **18/20** |
| Batch timings (ms) | `2163, 8932, 1839, 1734, 1762` | `31453, 30031, 45567, 75835, 58244` |
| Median batch | **1.839 s** (`1839 ms`) | **45.567 s** (`45567 ms`) |
| Nearest-rank p95 | **8.932 s** (`8932 ms`) | **75.835 s** (`75835 ms`) |

- **Storage estimate & native persistence grant:** Initial `Measure storage` returned `usage: 29,307,346`, `quota: 82,463,372,084` (~82.5 GB), `availableEstimate: 82,434,064,738`, `persisted: false`. `Request persistence` returned **`Persistence true`**, confirmed as `"persisted": true` across both subsequent setup entries. Combined with installed Mac Chrome 158's `Persistence false`, both native persistence outcomes (denied and granted) are now observed on macOS without injection.
- **Local password-protected PDF decoding:** All three checks passed — `correct verified`, `retry verified`, and `cancel cancelled`.
- **Recovery checks (`D-03`–`D-06`):** User confirmed all recovery tests passed on Mac Safari 27.2.
- **Unsupported-device guidance:** Verified in Safari with WebGPU disabled; user confirmed the status message and Technical details (`WebGPU unavailable. Try WASM or another device.`) are clear and actionable.
- **Latency escalation note:** On Safari 27.2 WebGPU, `q8` stayed accurate (`18/20` across all 5 batches) but escalated from `30.0 s` to `75.8 s` on later batches (`p95 75.8 s`, ~25× slower median than `q4f16` and far above Phase 6's proposed `<15 s` p95 target), while `q4f16` had one `8.93 s` spike on batch 2 and otherwise ran in `1.73–2.16 s`.

## Acceptance

| Roadmap criterion | Verdict | Evidence still needed |
|---|---|---|
| 1 · Two variants on physical iPhone, midrange Android and laptop | BLOCKED | Headless Chrome measured. Laptop platform (`Mac16,6`) verified across Mac Chrome 158 (setup + offline stability) and Mac Safari 27.2 (full two-variant WebGPU comparison: `q4f16` 14/20 @ 1.84 s median; `q8` 18/20 @ 45.57 s median). UAT Tests 4 (physical iPhone 17) and 5 (physical midrange Android) explicitly BLOCKED by user on 2026-12-22 to revisit later; measurable peak memory and Mac Chrome 5-batch telemetry also open. |
| 2 · Primary setup, recovery, offline and five clean batches | BLOCKED | Chrome automation passed. Laptop (`Mac16,6`) passed across installed Mac Chrome 158 and installed/tab Mac Safari 27.2 including offline restart, 5-batch runs, recovery (`D-03`–`D-06`) and unsupported-device guidance. UAT Tests 4 (iPhone 17) and 5 (midrange Android) explicitly BLOCKED by user on 2026-12-22 to revisit later. |
| 3 · Persistence, password PDF and direct pairing | BLOCKED | Both native persistence outcomes observed on macOS (`false` in installed Mac Chrome 158, `true` in Mac Safari 27.2) and protected PDF 3/3 passed in both Mac Chrome and Mac Safari. UAT Tests 6 (two-device shared Wi-Fi echo) and 7 (independently restricted relay-only network failure), plus mobile PDF/persistence (Tests 4–5), explicitly BLOCKED by user on 2026-12-22 to revisit later. |

**PASS in Chrome**  The recovery run retained 912 verified bytes after injected quota failure. Resume fetched 578,917,991 bytes in 5.476 s including the local test. Offline retest fetched zero model parts. Removing q4f16 preserved independent synthetic control access and backup bytes. Repair fetched 578,918,903 bytes in 4.809 s. PDF correct, wrong-then-retry and cancellation passed. Same-browser ICE host/host echo succeeded on both ends. No TURN or financial payload was used. This does not establish two-device connectivity.

**FAIL for initial array output**  Both variants failed the original output contract. No accuracy was inferred from malformed batches. The revised WebGPU probe passed schema validation. An earlier q8 automation run also failed to persist a programmatic backend selection. Dispatching its change event fixed the reload check.

## Decision

Prefer q8 provisionally on this sample under D-02. It gained four correct labels per batch but took about 19 times as long and added 47,897,825 payload bytes. Avoid selecting a production default from this narrow workload. Repeat the indexed workload on installed devices, isolate concurrent activity, collect physical observations and enlarge the labeled set before committing to support. Retain PWA-first architecture pending those results. If a platform cannot pass, compare alternative local runtimes or models before changing support. No roadmap expansion recommended.

See the [runbook](../../../experiments/phase1/README.md), [review](01-REVIEW.md) and [plans](../../ROADMAP.md).
