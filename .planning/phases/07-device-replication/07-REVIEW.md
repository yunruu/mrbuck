# Phase 7 independent review · 26 December 2026

Two independent reviewers examined the portable merge, encrypted persistence, privacy, session lifecycle, handshake, signalling and synthetic controls. A separate verifier wrote the two-context Chrome checks. Re-review followed the first full local-model browser suite. Findings below were reproduced with synthetic inputs or by source inspection. This is an implementation review, not external certification of the composed pairing protocol.

| Finding | Disposition and evidence |
| --- | --- |
| HIGH · Opposing decisions could discard both edits. A decision could drop an unrelated operation. | Fixed. Derive eligible choices from the causal prefix, retain concurrent opposing decisions as a conflict, coalesce agreeing decisions, and suppress superseded same-fact edits. The portable regressions cover both choices and an invalid target. |
| HIGH · Equal-length replacement accepted stale previews and left an old plan apparently current. | Fixed. Invalidate planning and statement sessions on replacement. Recompute current plan for reassessment. Regression changes spending from 500 to 1,500 minor units while retaining the reviewed historical 500. |
| HIGH · Unknown revoked keys were forgotten. Failed storage prevented a retry. | Fixed. Preserve encrypted tombstones, stop sending immediately, permit retry and verify persistence after relock. Trust becomes usable only after save. Do not treat the legacy Phase 2 test list as authorisation. |
| HIGH · Multiple tabs could overwrite pins. A new incoming review could replace what the user was approving. | Fixed. Exclusive browser Web Lock per active vault and shared in-process session. Freeze the open review until approved or dismissed. Recheck the local journal before commit. |
| HIGH · Forwarded operations lacked independent provenance. | Require additional explicit consent for forwarded authors, including restored history. The authenticated sender vouches for the batch. Never derive a new pin from it. Origin labels are unverified and cannot grant access. |
| MEDIUM · Aggregate revocations could exceed the wire limit. Late Worker close could kill a replacement room. | Fixed after re-review. Check aggregate capacity before mutation, keep known pins revocable, scope close to matching generation. Added regression tests for both. |
| MEDIUM · Insufficient evidence for changed key, expired invite and revoked rescan. | Independent Chrome instrumentation counted zero application frames on the rejected channels. Setup parser rejects additional fields, non-data media and relay candidates. |
| MEDIUM · Disconnect after commit could misreport saved data as failed. | Receipt delivery and local commit are separate. Resume by comparing durable vectors on reconnect. |
| LOW · Built preview requested a missing icon, then CSP blocked its inline replacement. | Permit data images only. A repeat HTTPS and WSS smoke check paired without console errors. |

## Residual constraints

- Device pins authorise sending a proposal, never financial approval. A trusted malicious peer can withhold data, claim forwarded authorship, or cause denial of service. Keep the separate forwarded-history review. No forensic attribution or end-to-end signatures across hops.
- The one-writer assumption still applies to all vault integrations. Historical closes remain snapshots. Review stale plans and reopen dependent months before changing them. Cross-record invalid combinations and multi-fact dependencies that cannot be replayed fail closed. Preserve both local copies and resolve the underlying dependency before retrying.
- The Worker is statically checked and its message handlers tested with doubles. No live Worker, edge throttling, provider quota, public STUN endpoint or real mobile path was tested. The two-minute socket validity check runs on access. Hibernating idle sockets may physically outlive validity. Require deployment-specific rate limits and telemetry/logging controls before any public use.
- Validating a full causal history and historical plans costs memory and time. The transfer limit is 16 MiB of encoded plaintext per message/file, 10,000 operations, and 64 device identities including revocations. There is no compaction or guarantee that all vaults near the 64 MiB backup limit fit. Never truncate or silently drop changes.
- Existing Phase 6 model redistribution and runtime review holds still apply. No model files enter pairing or transfer. Independent hardware testing remains [blocked](07-UAT.md).
