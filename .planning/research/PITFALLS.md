# Failure modes and stop conditions

| Risk | Verification after approval | Failure response |
|---|---|---|
| Mandatory AI excludes target devices | Benchmark installed iPhone, midrange Android and laptop. Compare two model variants with cold load, 20 ambiguous rows, an explanation and five repeated batches. Record exact versions, latency percentiles, crashes, available memory observations and thermal warnings. | Publish tested support tiers. If mobile targets fail, revisit model or native runtime before expanding. Never silently enable cloud inference. |
| Model confidently mislabels purchases | Blind, merchant-disjoint test with ambiguous merchants and embedded instructions. Compare rules alone to rules plus model. Measure precision, coverage and correction time. | Abstain on low evidence. Never use model self-reported confidence as probability. |
| Import quietly drops or duplicates money | Golden totals, reversing credits, repeated amounts, overlapping files and interrupted writes | Block conflicting rows and retain the original ledger until approval. |
| Stale balance presented as spendable | Remove an account period or omit opening cash | Show provisional plan headroom and suppress unsupported cash claims. |
| Permanent local loss | Restore from encrypted export on a clean device with model and network unavailable | Block launch if exact recovery fails or bad files overwrite good state. |
| Sync leaks data or diverges | Capture signalling, browser requests and logs using synthetic canaries. Test concurrent edits, revoked peers, interrupted transfers and blocked UDP | Stop data transfer on trust failure. Offer encrypted file fallback. |
| Provider quotas or compromised update | Test unavailable signalling and interrupted model updates. Review build provenance and service worker activation | Preserve last working assets and independent offline use. |
| Assistant overstates its authority | Compare every rendered number against approved calculation outputs | Use structured explanations, require confirmation and defer investment recommendations. |

Proposed tests are pending. Physical device measurements and representative statement fixtures remain release dependencies.
