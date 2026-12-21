# Draft PR · Add Phase 1 offline platform feasibility lab and Mac physical verification evidence

## Summary

Adds an isolated Phase 1 platform feasibility PWA (`experiments/phase1/`) for synthetic-only platform benchmarking, pinned public Hugging Face model preparation (`Qwen3-0.6B-ONNX`), verified resumable installation, worker-isolated WebGPU/WASM inference, storage persistence and password-protected PDF probes, and direct WebRTC echo, alongside permanent repository-native multi-agent workflow documentation (`AGENTS.md`, `GEMINI.md`, `CLAUDE.md`) and verification evidence. No production vault, deployment, or Phase 2+ work is included.

## Verified Results

- **Automated checks (`npm run check`, `npm test`, `npm audit`):** Strict TypeScript passes; 15/15 unit & isolated Chromium 159 tests pass; 0 npm audit vulnerabilities across 83 dependencies.
- **Headless Chrome 159 (`webgpu`, explicit IDs):** `q4f16` scored `14/20` at `1.564 s` median (`1.648 s` p95); `q8` scored `18/20` at `30.442 s` median (`31.868 s` p95) across 5 repeated batches.
- **Physical Mac Chrome `158.0.0.0` (installed PWA, `Mac16,6`, user-reported):**
  - Attributed WebGPU setup: `q4f16` `3.444 s` (`578,918,903` bytes), `q8` `3.517 s` (`626,816,728` bytes).
  - Offline restart verified; 5 consecutive batches per variant completed with 0 crashes and 0 thermal warnings (batch latency/accuracy/peak memory not logged).
  - Native storage persistence returned `Persistence false` (`usage` ~1.23 GB, `quota` ~11.96 GB).
  - Protected PDF decoding passed 3/3 (`correct verified`, `retry verified`, `cancel cancelled`).
  - Recovery checks `D-03`–`D-06` passed.
- **Physical Mac Safari `27.2` (Add to Dock installed app & browser tab, `Mac16,6`, user-reported):**
  - Native storage persistence returned `Persistence true` (`quota` ~82.5 GB, confirmed `persisted: true` across setup).
  - WebGPU setup: `q4f16` `5.776 s`, `q8` `5.550 s`.
  - Offline 5 consecutive batches (`0` bytes received): `q4f16` `14/20` (`coldMs 1.733 s`, median `1.839 s`, p95 `8.932 s`); `q8` `18/20` (`coldMs 1.869 s`, median `45.567 s`, p95 `75.835 s` — notable latency escalation across batches 3–5).
  - Protected PDF 3/3 passed; recovery checks `D-03`–`D-06` passed; unsupported-device (no WebGPU) guidance verified clear & actionable.

## Review & Phase Gate Status

**Phase 1 remains INCOMPLETE / BLOCKED.** UAT Tests 1, 2, 3, and 8 (Mac laptop coverage) passed (**4/8**). UAT Tests 4 (physical iPhone 17), 5 (physical midrange Android), 6 (two-device shared Wi-Fi WebRTC echo), and 7 (independently restricted relay-only network) are explicitly **BLOCKED** for later revisit. Preserve the Phase 1 approval boundary — do not start Phase 2 until Phase 1 gates pass or platform support is formally revised. See [EVIDENCE.md](EVIDENCE.md), [01-UAT.md](01-UAT.md), [01-REVIEW.md](01-REVIEW.md), and [runbook](../../../experiments/phase1/README.md).
