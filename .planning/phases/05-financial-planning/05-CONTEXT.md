# Financial planning · 23 December 2026

Explicit authorisation recorded after checking PR #4 at 9c8ecbe contains fc3c0c7. Scope follows [requirements](../../REQUIREMENTS.md), [roadmap](../../ROADMAP.md#phase-5-financial-planning), [journeys 1–5](../../PRD.md) and [architecture](../../ARCHITECTURE.md). Depend on approved ledger revisions, integer minor units, signed splits, original and settled money, reversal and transfer semantics, reviewed receipts and encrypted journal writes. Retain one active writer, the 64 MiB backup ceiling and lock cleanup. Preserve postponed Phase 1 UAT 4–7 and optional physical Touch ID.

| Requirement | Acceptance |
| --- | --- |
| PRO-01 | Skip all, identify missing facts, distinguish estimates and confirmed values, review statement evidence before use, edit later |
| PLAN-01 | Multiple income sources, editable conservative baseline and exceptional income separated until approved |
| PLAN-02 | Personalised monthly proposal, differences after imports or changes, retained versions, no stale or unapproved mutation or repeated unchanged prompt |
| GOAL-01 | Interactive priority, deadline and reservation alternatives, affordable allocations or explicit infeasibility in 1,000 generated cases. 20 goals p95 at most 100 ms per supported device, zero inference |
| CLOSE-01 | $1,000 planning headroom, $30 rollover gap, individual account review, approved category carry, idempotent close, audited reopen |

Unresolved physical performance needs laptop, iPhone and midrange Android evidence. No inference, sync, production shell, deployment, lab edits or work outside these requirements.
