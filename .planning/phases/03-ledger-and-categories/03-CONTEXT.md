# Phase 3 scope · 22 December 2026

The user approved this phase alone after PR #2 merged Phase 2 at 47e7100. The encrypted VaultService, atomic record writes, authenticated backups and clean-device restore are the dependency. Phase 1 remains incomplete with Tests 4–7 postponed. Optional physical Touch ID remains open.

| Requirement | Observable result | Roadmap gate |
| --- | --- | --- |
| LED-01 | Record and edit past and current signed income and spending in manual, statement and hybrid accounts. Keep predictions separate. Preserve original currency, settlement, posted date and transfer evidence. | 1, 2 |
| CAT-01 | Manage category identities and children, validated editable/resettable colours, exact signed allocations, aliases and rules. | 1, 2 |
| CAT-02 | Classify by merchant, MCC and payer. Preserve confirmed decisions on replay. Never learn a one-off. Review ambiguity and return a deterministic answer for repeated confirmed evidence. | 2, 3 |

The PRD example must yield SGD 80 expense and zero income after linking a SGD 1,000 transfer and SGD 500 card payment. Replaying the same source IDs must be harmless. Distinct purchases with the same visible details must survive. Colour belongs to a stable category, never to an amount or group key. Only the UX-02 data contract is in scope.

Inputs are already structured, synthetic in tests. Callers supply local dates, IDs and stable source references. Classification is advisory. Only explicit user approval permits persistence. No parsing, planning financial goals, model execution, connectivity, UI, deployment or changes to experiments or vault contracts. No new physical gate is specified for this portable layer.
