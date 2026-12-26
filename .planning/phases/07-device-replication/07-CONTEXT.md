# Phase 7 · Device replication

Explicitly authorised on 2026-12-26 following PR #6. The clean feature branch starts at 7c2c47b. The user reaffirmed the [physical postponements](../../STATE.md). None count as Phase 7 evidence.

Use the encrypted vault and portable ledger from Phases 2–3 plus existing planning projections. Apply the [architecture](../../ARCHITECTURE.md) and [paired device journey](../../PRD.md) to synthetic copies only. Each device retains independent unlock material.

| Requirement | Evidence required by the [roadmap](../../ROADMAP.md) |
| --- | --- |
| SYNC-01 | Scan once, compare and approve on both devices. Show peers, last success and revocation. Reconnect automatically while active and unlocked, 20/20 controlled sessions with p95 under 10 s. Record mobile networks separately. |
| SYNC-02 | Durable offline queue, independent merges, explicit competing edit and deletion decisions, 100 interrupted/reordered/replayed sequences. Zero disclosure to changed, revoked or expired credentials. Explain blocked direct connections, inspect setup traffic, transfer an authenticated encrypted file locally. |
| SYNC-03 | Read records, dashboard and existing plan immediately without a model. Offer verified local installation on AI use only. |

Exclude later phases, changes to experiments, public deployment, remote publication, financial signalling, relays and unattended guarantees. Revocation cannot erase disconnected copies. Real-device and automated results must stay separate.
