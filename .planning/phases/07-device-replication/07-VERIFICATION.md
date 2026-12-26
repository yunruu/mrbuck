# Device replication verification · 2026-12-26

**Phase 7 INCOMPLETE.** Automated evidence passes. On 2026-12-26 the user explicitly postponed physical-device and mobile-network verification to revisit later. Both remain BLOCKED and required. Neither has passed or been waived. The [runbook](07-UAT.md) and [review](07-REVIEW.md) describe remaining checks and constraints.

## Acceptance

| Roadmap criterion | Status | Evidence |
| --- | --- | --- |
| 1 · SYNC-01 controlled active sessions | PASS | QR screenshot decoded in a second isolated Chrome context. Both approved matching codes. Authenticated 20/20 forced disconnections without another scan. Nearest-rank p95 586.8 ms, target less than 10,000 ms. Both endpoints reported host candidates on all 21 connections. Restart and unlock resumed queued edits. |
| 1 · SYNC-01 separate mobile-network outcomes and physical reconnect | BLOCKED | No physical devices or independent mobile network evidence. Criterion 1 overall remains BLOCKED. |
| 2 · SYNC-02 convergence and replay | PASS | 100 seeded portable permutations plus 100 encrypted vault exchanges. Interrupted, reordered, duplicate and quota-failed deliveries converged after user choices. Both opposing and agreeing concurrent decisions tested. Independent changes survived. |
| 2 · SYNC-01 identity refusal | PASS | Instrumentation before DTLS recorded zero application frames for expired QR, substituted key on reconnect and revoked-device rescan. Previously approved data remained on the disconnected copy. Relock, fresh restore identity, propagated revocation and capacity covered. |
| 3 · SYNC-03 secondary access | PASS | Read records, category, SGD dashboard and saved plan before local AI use. Model-free browser trace rejected model/runtime requests. Only AI use prompted for local files. The existing local model verification suite ran separately. |
| 3 · SYNC-02 direct failure and encrypted fallback | PASS | Browser test closed the peer connection after signalling and before DTLS. Observed failure guidance, no relay configuration or financial WebSocket frames. Export and import succeeded with explicit approval. Wrong recipient, tamper and replay tested. Physical network failure remains an additional observation. |

## Automated checks

Tested application at `a4b392a` with final HTTPS preview icon policy at `345e991`. [Raw measurements](measurements.json) contain only synthetic aggregate evidence and the 20 timing samples.

| Check | Result |
| --- | --- |
| `npm run check` | PASS · strict project, portable ES2023 domain and isolated Phase 1 |
| `npm test` | PASS · 101/101 in 18 files, 1.91 s |
| `MRBUCK_MODEL=experiments/phase1/.local npm run test:browser -- --reporter=verbose --silent=false` | PASS · 9/9 in 6 files, Chrome 159.0.8154.113, 93.81 s, no skipped model tests |
| `npm run test:phase1` | PASS · 15/15, 5.52 s, no changes in the lab |
| `npm audit` | PASS · zero known vulnerabilities |
| `npm run build:sync` | PASS · 291 ms. Main 729.03 kB / 252.39 kB gzip, QR 14.49 kB, decoder 37.10 kB. Vite warns about chunks above 500 kB, including the lazy model worker. |
| Local HTTPS/WSS preview | PASS · two browser contexts, ephemeral loopback certificate and test-only certificate bypass. Both acknowledged, no final console errors. Single Chrome usedJSHeapSize sample 5,635,759 bytes after handshake. This is neither a peak nor total process memory. |
| Repository checks | PASS · Git whitespace check, no separate lint or formatting scripts configured. |

The local development socket was checked separately for Vite connection and heartbeat frames. Application signalling allowed only a ready marker and authenticated WebRTC data-channel descriptions. The test rejected nonlocal requests, unexpected methods, stored canaries and canaries in logged messages, URLs and socket frames. It did not perform independent packet capture on hardware. No public deployment, real STUN provider, public network, hibernating Worker runtime or physical support result is claimed.
