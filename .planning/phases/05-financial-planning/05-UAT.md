# Physical goal benchmark · BLOCKED / explicitly postponed

On 23 December 2026 the user postponed this test. Resume when devices are available. This is separate from postponed Phase 1 UAT 4–7 and optional Phase 2 hardware Touch ID.

1. Use the checked-out Phase 5 branch. On the Mac connect to a trusted Wi-Fi network shared by the test devices. In Terminal run the commands below. Install dependencies only if absent.

```sh
cd ~/Documents/mrbuck
npm ci --ignore-scripts --allow-remote=root
node src/test-harness/benchmark-server.mjs --lan
```

2. Keep Terminal open. This temporary server exposes only the synthetic calculator at port 4175. It accepts GET / and has no access from the page to real accounts, model runtime or the vault. No results are uploaded. Avoid public networks.
3. Open http://127.0.0.1:4175/ on the laptop in Safari and Chrome. Open the printed Wi-Fi address on a physical iPhone in Safari and a midrange physical Android phone in Chrome. If blocked, check same Wi-Fi, address and local firewall permission. Do not use emulation for the device gate.
4. Close other heavy applications, keep the page foregrounded and tap **Run 200 updates**. Record device model, OS and browser versions, date, relevant power or thermal conditions and the exact JSON from each run. Preserve failures. No private data is needed.
5. Stop the server with Ctrl-C. Add results to 05-VERIFICATION.md, labelled by source. Every supported device must meet p95 ≤100 ms for 20 goals with zero inference. Check 200 timed runs after 20 warmups. The current deterministic checksum is 1711600. Recheck code and tests if it changes. Each iteration measures goal calculation only. No model or vault code is bundled in the benchmark.
6. Resolve failures and rerun affected checks. Update traceability, review, handover and completion documents only when evidence is complete. Do not advance automatically.
