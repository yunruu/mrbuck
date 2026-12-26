# feat(sync): Pair devices directly and reconcile reviewed offline changes

## Summary

- Implement SYNC-01 with expiring QR consent, vault-local device pins, authenticated direct WebRTC, automatic foreground reconnect, last receipt and revocation.
- Implement SYNC-02 with encrypted causal history, replay checks, competing edit and deletion choices, atomic ledger and planning updates, and local encrypted file fallback.
- Implement SYNC-03 with an isolated synthetic secondary-device lab showing records, dashboard and saved plans. Local AI use checks the existing verified runtime.
- Include a bounded local setup server and an undeployed Worker adapter. Neither receives vault operations. Preserve earlier physical postponements.

## Verification

- [x] Strict TypeScript checks and 101 unit and integration tests
- [x] Nine Chrome tests with local model, 15 Phase 1 regressions, dependency audit and HTTPS build smoke test
- [x] 20/20 automated reconnects at 586.8 ms p95, 100 encrypted disruption sequences and zero data frames for rejected credentials
- [ ] Physical reconnect and separate mobile-network evidence per [07-UAT.md](07-UAT.md)

## Review and rollback

Read [verification](07-VERIFICATION.md) and [independent review](07-REVIEW.md). This is an incomplete Phase 7 branch. Keep it local pending explicit publication approval. Review the 16 MiB transfer and 64-identity limits and the separate consent for forwarded history. Do not deploy the setup Worker. To disable replication, close connections, preserve the encrypted vault and roll back the feature as a unit. Do not let an older writer change a vault containing newer replication history.
