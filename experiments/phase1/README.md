# MrBuck platform lab

This disposable experiment tests platform feasibility with synthetic data. It contains no vault, financial records or production pairing protocol. Use a dedicated browser profile. Keep all files inside this checkout. Never submit real documents, passwords, financial details or pairing descriptions.

## Local setup

Use Node 26.13.1 and npm 12.2.3 as tested. Run from the repository root. Allow several GB for dependencies, the public models, browser storage and temporary profiles.

```sh
npm ci --ignore-scripts
npm run prepare:assets
npm run check
npm test
npm run serve
```

Preparation downloads about 1.2 GB from a fixed public Hugging Face revision. It verifies model files and produces an ignored manifest and digest in experiments/phase1/.local. Delete a damaged source file in that directory before preparing again. The browser only loads local assets. First visit installs the shell and shared runtime. Explicit installation fetches selected model parts. Use [the local lab](http://127.0.0.1:4173/) in Chrome and Safari. For Safari installation use a trusted HTTPS origin if necessary. A stable origin matters for storage. Stop the server with Ctrl-C. Rebuild and clear only the dedicated test origin after changing the shell.

The browser test requires local Chrome on macOS or a CHROME executable path. It skips without prepared assets or Chrome. Run a disposable headless comparison with the command below. It can take several minutes per variant. The runner removes only its own temporary browser profile.

```sh
BENCH=q4f16,q8 node --test experiments/phase1/test/browser.test.mjs
```

## Physical tests

1. Record device model, RAM, OS and browser versions, battery or power state, available disk space, network, browser vs installed mode, approximate room conditions and any competing workloads. Use the base iPhone 17, Mac16,6 and a physical midrange Android. Record actual versions at test time.
2. Install the lab from the browser. Use Add to Home Screen on iOS, Install in Chrome or Add to Dock on Mac Safari. Launch from the installed icon. Wait for offline readiness. Record storage estimates, click Request persistence and record the result. Exercise grant and denial where available using separate clean profiles. Record unavailable controls explicitly.
3. Seed controls. Select q4f16 and WebGPU. Record total bytes before consent. Arm corruption and install. Expect rejection, retry size and optional details. Arm simulated quota and resume. Expect retained parts. Close and reopen. Check remaining size is unchanged and no automatic download occurs. Clear partial files and verify space and controls. Repeat with Stop during a real download.
4. For clean measurements use a fresh lab profile without fault injection. Time setup through the local test, including failed attempts. Copy session results before closing. Record model revision, hashes from model.json, received model payload, origin usage before and after and peak memory from platform tooling if available. Distinguish application bytes from wire bytes, origin estimates and physical disk use.
5. Disconnect from the network, fully quit the installed lab and reopen it. Check readiness. Run five batches and stay present throughout. Record all batch timings, scores, invalid outputs, crashes and thermal warnings. Record missing telemetry and reasons. Record whether the worker stops. If WebGPU fails, document it and repeat separately with WASM. Repeat steps 3–5 for q8. Keep a failed run in the report.
6. Remove the selected test model. Reopen and confirm the repair banner remains. Read the synthetic record and export its backup. Reconnect and use Repair. No model bytes should download before confirmation. Check unsupported guidance in a browser without WebGPU.
7. Exercise Correct password, Wrong then retry and Cancel PDF. Expect verified, verified and cancelled. The bundled PDF uses the synthetic password demo. Regenerate from the experiment folder with `swift -module-cache-path .local/swift make-fixture.swift` if needed.
8. On shared Wi-Fi open the lab on two devices. Create an offer on A. Transfer the local description to B's peer field using local-only transfer. Answer on B, return B's description to A and accept within 90 seconds. Record only candidate types and echo outcome. Repeat on an independently verified network that blocks direct connectivity. Expect explicit failure. Never add a TURN server. A policy unit test cannot replace this run.

## Phone access

Use an isolated trusted LAN and a test certificate valid for the Mac's LAN hostname or IP. Put its PEM chain in experiments/phase1/.local/cert.pem and private key in .local/key.pem with owner-only permissions. Use a certificate already trusted on the phones or provision test trust manually on test devices only. Never send a private key to another device. Run `LAB_HOST=HOST npm run serve -- --lan` and open https://HOST:4173 using the matching name. Stop the server after testing, remove temporary trust and delete test credentials. Avoid public tunnels and external signalling.

## Interpretation

Use the same synthetic classification workload on both variants. The expected explanation is constrained to a reason and a supplied amount. This cannot establish general explanation quality. Accuracy outranks installed footprint and then transfer size. A missing tie-break measurement leaves a tie unresolved. Record live warnings separately. No headless run establishes device support.

Share only non-sensitive measurements and outcomes. Keep raw browser profiles, network captures and session descriptions out of version control.

For the revised WebGPU comparison and the separate recovery test run these from the repository root.

```sh
BACKEND=webgpu BENCH=q4f16,q8 node --test experiments/phase1/test/browser.test.mjs
RECOVERY=1 node --test experiments/phase1/test/browser.test.mjs
```

The browser test verifies orchestration. Inspect every sample's valid flag separately. The recovery run uses q4f16 with WASM. The echo test uses two peer connections in one browser. All three runs use disposable profiles. Session output includes no raw model text. Copy measurements before closing or reloading.
