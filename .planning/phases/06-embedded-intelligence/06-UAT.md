# Physical embedded intelligence verification · Mac PASS / Mobile BLOCKED (postponed)

- **Mac Chrome 159 & Mac Safari 27.2 (2026-12-26):** **PASS** via `npm run bench:phase6` (`2692457`). Raw JSON recorded in [measurements.json](measurements.json) and summarised in [06-VERIFICATION.md](06-VERIFICATION.md).
- **Physical iPhone (iOS Safari) & Physical midrange Android (Chrome):** **BLOCKED / explicitly postponed by user on 2026-12-26** to handle separately later (no waiver). Resume Step 3 below when mobile devices are ready. Do not substitute emulation.

## Prerequisites
- Checked-out branch: `yunru/embedded-intelligence` (`2692457` or later).
- Local pinned `Qwen3-0.6B-ONNX` (`q4f16`, rev `79346d370dfae34801d26993fda9ae2372900fd0`) files already prepared under `experiments/phase1/.local/` (`config.json`, `generation_config.json`, `special_tokens_map.json`, `tokenizer.json`, `tokenizer_config.json`, `onnx/model_q4f16.onnx`, 578,918,903 bytes total).
- Synthetic data only. Never use real statements or real accounts.

## Step 1 — Automated laptop Chrome Gate 1–3 check (reproducible)
```sh
cd ~/Documents/mrbuck
MRBUCK_MODEL=experiments/phase1/.local npm run test:browser
```

## Step 2 — Physical Laptop Gate 2 Benchmark & Interactive UAT (Mac Chrome & Mac Safari)
Start the synthetic-only local Gate 2 benchmark server (builds a static bundle with strict CSP, no Vite dev routes, no vault):
```sh
cd ~/Documents/mrbuck
npm run bench:phase6
```
1. Open `http://127.0.0.1:4176/` in **Mac Chrome** and **Mac Safari** (separately).
2. Under **1. Select Pinned Local Model Files**, select the five `.json` files in `experiments/phase1/.local/` and `experiments/phase1/.local/onnx/model_q4f16.onnx`.
3. Click **Run Gate 2 Benchmark (30 warm runs + cancel)** (optionally check *Include 240-row Gate 1 quality check*).
4. Click **Copy JSON** when done and record: browser version, date, power/thermal state, and exact JSON. Preserve any failure.
5. Stop with `Ctrl-C`.
6. Optional interactive UI sanity check on Mac Chrome & Mac Safari via `npm run harness:phase2`:
   - Select the 6 local files under **Optional on-device suggestions**, open DevTools → Network (confirm zero outbound/remote requests and zero merchant/plan text in URLs/headers).
   - Verify statement suggestion stays advisory (`Use in preview` does not save before **Approve entire month**), planning explanation renders exact engine figures, slider drag resets AI with zero inference, **Cancel AI** stops within 2 s, and clearing/corrupting the model files preserves manual approval.

## Step 3 — Physical Mobile Gate 2 Runs (Physical iPhone Safari & Midrange Android Chrome)
WebGPU requires a secure context (`https://`) over LAN:
1. Connect the Mac and physical test phone to the same trusted Wi-Fi network (avoid public networks).
2. Place a temporary local TLS certificate valid for the Mac's LAN hostname/IP in `experiments/phase1/.local/cert.pem` and owner-only private key in `experiments/phase1/.local/key.pem` (or pass `AI_BENCH_CERT=... AI_BENCH_KEY=...`), trusting the test CA only on the test phone. Never send private keys to another device.
3. Start the benchmark server in LAN HTTPS mode:
   ```sh
   cd ~/Documents/mrbuck
   LAB_HOST=Chins-MacBook-Pro.local npm run bench:phase6 -- --lan
   ```
4. Copy the 6 public pinned `Qwen3-0.6B-ONNX` (`q4f16`) files onto the phone (AirDrop / Files / USB — public weights only, never private data).
5. Open the printed `https://<HOST>:4176/` URL on the physical iPhone (iOS Safari) and physical midrange Android (Chrome). Keep the screen awake and page foregrounded.
6. Select the 6 local files, tap **Run Gate 2 Benchmark (30 warm runs + cancel)**, and tap **Copy JSON** when finished.
7. Record device model, RAM, OS version, browser version, date, battery/thermal state, exact JSON, and any crash/OOM/WebGPU unavailability (preserve failures).
8. Stop the server with `Ctrl-C`, remove temporary mobile CA trust, and delete temporary TLS credentials.

## Step 4 — Close Out Gate 2
1. Add all physical results to [06-VERIFICATION.md](06-VERIFICATION.md) labelled as **Physical-device evidence**.
2. Every supported device must meet: warm 30-run `p95 < 15,000 ms`, cancellation `< 2,000 ms`, worker release `< 30,000 ms` (with cold load reported separately).
3. If any physical device fails or lacks WebGPU, fix or explicitly revise platform/quantisation support (`D-02`) before closing Phase 6. Do not advance automatically.
