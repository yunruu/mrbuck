# Physical embedded intelligence verification · BLOCKED (pending physical devices)

Phase 6 automated Gates 1–3 passed on headless Mac Chrome (`159.0.8154.113`). Gate 2 requires physical verification on each supported device (laptop Safari/Chrome, physical iPhone, physical midrange Android). Do not substitute emulation.

## Prerequisites
- Checked-out branch: `yunru/embedded-intelligence` (`13034ad` or later).
- Local pinned `Qwen3-0.6B-ONNX` (`q4f16`, rev `79346d370dfae34801d26993fda9ae2372900fd0`) files already prepared under `experiments/phase1/.local/` (`config.json`, `generation_config.json`, `special_tokens_map.json`, `tokenizer.json`, `tokenizer_config.json`, `onnx/model_q4f16.onnx`, 578,918,903 bytes total).
- Synthetic data only. Never use real statements or real accounts.

## Step 1 — Automated laptop Chrome Gate 1–3 check (reproducible)
```sh
cd ~/Documents/mrbuck
MRBUCK_MODEL=experiments/phase1/.local npm run test:browser
```
Confirm `.npm-cache/ai-evidence.json` reports:
- Gate 1: `precision >= 0.90`, `coverage >= 0.60`, `unresolved >= 100`.
- Gate 2: 30 warm runs `p95 < 15000 ms`, `cancellation.ms < 2000`, `midCancellation.ms < 2000`, `releaseMs < 30000`, `remainingWorkers === 0`.
- Gate 3: `displayed === 100`, `uiVerified === true`, `leaks: []`.

## Step 2 — Interactive laptop UAT (Mac Chrome and Mac Safari)
```sh
cd ~/Documents/mrbuck
npm run harness:phase2
```
1. Open the printed local URL (`http://localhost:4173`) in **Mac Chrome** and **Mac Safari** (separately).
2. Open DevTools → Network tab (verify **zero** third-party or outbound requests and zero merchant/plan strings in URLs or headers).
3. Under **Optional on-device suggestions**, select the five `.json` files in `experiments/phase1/.local/` and `experiments/phase1/.local/onnx/model_q4f16.onnx`.
4. Click **Setup Vault**, add two or more synthetic categories (e.g., `Dining`, `Transport`, `Utilities`), open **Statement review**, load a synthetic CSV with unresolved rows, and click **Suggest categories locally**:
   - Verify progress updates (`Verifying local model` → `Loading verified model` → `Processing locally`), suggestions appear with `Local suggestions only. No changes saved.`, and **Cancel AI** stops an active run within 2 seconds.
   - Verify clicking **Use in preview** updates the draft without saving to the vault until **Approve entire month** is clicked.
   - Verify editing a row or locking the vault immediately clears/aborts suggestions.
5. Open **Financial planning**, enter synthetic income & goals, click **Explain this plan locally**:
   - Verify the explanation matches displayed engine amounts exactly.
   - Drag the goal reservation slider and verify the AI output resets cleanly with **zero** repeated inference calls.
6. Test failure resilience: clear `#aiWeights` (or pick a wrong/corrupt file) and verify manual review and planning approval still work cleanly.

## Step 3 — Physical iPhone & midrange Android Gate 2 check
1. Note the mobile peak-memory caveat in [06-REVIEW.md](06-REVIEW.md) (`H1`: `assets.ts:verify()` currently hashes the 569.79 MB `.onnx` file via `arrayBuffer()` in JS heap). Expect potential tab eviction/OOM on constrained iOS/Android devices unless chunked verification is implemented first.
2. Serve the harness over trusted LAN HTTPS (using the same trusted local LAN setup documented in Phase 1) and transfer the 6 public synthetic model files to the device.
3. Run 30 warm 20-row batches on each physical device and record:
   - Device model, OS version, browser version, date, thermal/power state
   - Cold load ms, warm 30-run `p95` ms (target `< 15,000 ms`), cancellation ms (`< 2,000 ms`), worker release ms (`< 30,000 ms`), and any crash/OOM/WebGPU unavailability.
4. Record raw results (including any failure or OOM) in `06-VERIFICATION.md`. Do not silently waive or advance to Phase 7 without explicit user approval in `.planning/STATE.md`.
