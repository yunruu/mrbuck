# Phase 7 implementation plan

Reviewed against [roadmap](../../ROADMAP.md#phase-7-device-replication) and [trust boundaries](../../ARCHITECTURE.md). Use synthetic data only. No later work, publication or deployment.

1. SYNC-02 · Test then implement portable operation reconciliation in src/domain. Preserve approved batches, causal order, base revisions, immutable IDs, removals and explicit conflict decisions. Test 100 disrupted exchanges, same-fact competition, invalid histories and replay.
2. SYNC-01/02 · Use vault-bound device credentials and encrypted local pins. Store the queue and approved ledger/plan projections under the existing writer gate. Authenticate recipient-specific file transfer. Test interruption, stale approval, quota denial, lock, restore, corruption, revocation and changed pins.
3. SYNC-01 · Implement ephemeral setup and authenticated RTC adapters, expiring QR, two approvals, active unlocked retries and revocation. Reject relay, unverified paths and non-setup frames. Bound memory and time. Check reconnect count and timing in independent browser contexts.
4. SYNC-01/02/03 · Exercise via src/test-harness and tests/browser. Show status, last success, reviewed changes, local fallback and existing plan/dashboard without model access. Trace requests. Measure real transfer and reconnect, separate physical network evidence.
5. Run all five required commands, review independently and resolve findings. Update architecture, traceability, verification, physical runbook, PR notes and handover. Use [scope](07-CONTEXT.md) as acceptance checklist.

A leaked QR, address substitution, stale session, replay, revoked credential or invalid payload must never bypass consent. Disconnect on lifecycle changes. Fail without partial writes. Revert feature commits to disable replication, preserve encrypted data and local credentials, and require a fresh backup before changing schema. Older writers cannot reconcile replication metadata. Do not downgrade a live vault.

## Execution record

Tasks 1–4 implemented and automated checks passed. Task 5 review and automated verification passed after fixes. Physical evidence remains BLOCKED. See [results](07-VERIFICATION.md), [review](07-REVIEW.md) and [runbook](07-UAT.md).
