# Phase 4 implementation plan

Reviewed against [all three roadmap gates](../../ROADMAP.md#phase-4-statement-ingestion), [architecture](../../ARCHITECTURE.md#components), [scope](04-CONTEXT.md) and [dependency assessment](04-RESEARCH.md) before coding.

1. Pin approved parsers and verify archive integrity. Keep existing dependencies and harness isolation.
2. IMP-01 · Implement bounded local binary decoding in src/adapters with a disposable worker. Test real bytes, malformed data, protected and image-only PDFs, hidden/formula cells, denial of service limits and cancellation.
3. IMP-02 · Test a synthetic bank, type and period matrix. Implement independent layout declarations and generic mapping in src/domain. Preserve source rows, exact signed minor units, settlement and calendar constraints. Fail closed on ambiguous evidence.
4. IMP-03/04 · Extend portable journal replay for minimal import provenance and reversible links. Build a monthly preview with control checks, explicit corrections, counts, match candidates, review decisions, splits and learned classification. Test identical purchases, overlap, manual matches, undo and the PRD movement example. Reuse LedgerVault and require a current approved batch. Exercise cancellation, stale and interrupted writes, restore and quota failures.
5. IMP-01–04 · Provide local review controls via the existing verification harness. Test in real Chrome with synthetic canaries, inert malicious text, storage and outbound sweeps. Measure runtime and bundle footprint. Run all five mandatory commands, independent review, fixes and affected checks. Publish verification, review and handover. No gate closes without evidence.

Treat untrusted columns, formulas, compressed inputs, password errors, log leaks, stale previews and duplicate suppression as threats. Use bounded validation, inert text, single-session previews and explicit dispositions. Abort before commit to discard drafts. After interruption reload durable history. For rollback retain verified encrypted backups, disable import entry points first and preserve the compatible reader for new journal operations. Never open new journals with an older writer or silently drop receipts.
