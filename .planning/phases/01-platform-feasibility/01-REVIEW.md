# Phase 1 review

Scope covers the experimental PWA, local server and browser runner. The independent GSD code reviewer inspected 06c837b. Follow-up checks used the working tree through 2beca8d.

| Finding | Resolution and evidence |
|---|---|
| Stale activation on damaged files, untested backend or failed repair | Invalidate on missing or corrupt data. Scope readiness to revision, variant, build and backend. Clear before retest. Regression tests cover damage and backend switches. |
| Repair controls lost after restart or model database failure | Remember selections. Open the control database independently. Real Chrome recovery exercised offline inference, model removal, marker access and repair. |
| Overlapping refreshes and worker registration stalls | Discard stale state and time out offline setup with recovery guidance. |
| Unbounded asset reads, PDF wait and LAN Host | Bound part and PDF streams, set PDF deadline, require explicit LAN hostname. Reject unlisted resources. |
| Pairing material left in page or ambiguous close | Clear fields on cancel and page exit. Confirm the echo before a clean close. Both ends passed same-browser checks. |
| Simulated, sparse or anonymous evidence accepted | Reject missing provenance and missing samples. Keep human judgement for physical observations. |
| Network inspection too narrow | Check methods, paths, canaries, caches and console events on instrumented targets. No unexpected events observed in the tested scenarios. |

## Residual risk

The browser runner attaches to available worker targets asynchronously. Early requests, other processes, WebRTC packets and platform logs are outside comprehensive coverage. The lab trusts its local shell, build machine, dependencies and TLS origin. No independent production security certification, pairing authentication or device-wide egress guarantee. Do not enter real financial information. Review conversion redistribution terms and the pinned ORT development build before product use. An npm audit with no reported vulnerabilities only covers known advisories. The phase remains blocked.
