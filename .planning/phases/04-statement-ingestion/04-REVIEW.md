# Phase 4 independent review

Three independent read-only reviewers examined the implementation at f59fca7 for privacy and extraction, ledger integrity, and requirements and test coverage. The implementing engineer checked the findings, added regressions and ran the full suite at 226e21e.

| Finding | Fix and evidence |
| --- | --- |
| Headerless imports dropped row one. Plural footers could be excluded despite unresolved controls. | 708a530 adds a no-header default, rejects transaction-like header selections and recognises plural and inline totals. Unknown total labels fail closed. 4ecf19d verifies those cases and replays all 16 bank fixtures. |
| Corrected postings reverted to raw amounts in later control checks. A manual match could also lose the source FX amount or collide with a direct source. | 5d6c8a2 retains approved posting evidence on encrypted receipts, reuses it across months and checks both ownership orders. dc4b05f and 226e21e cover corrected repeats, conflicting ownership, matched USD/SGD, prediction exclusion and extra fields. |
| A preview could accept invalid splits or show stale advice when learning and aliases changed in the same batch. | 5d6c8a2 forks the ledger indexes without sharing mutable maps, validates the batch and rebuilds classifications before approval. dc4b05f checks split errors, confirmed and one-time choices, correcting to another transfer partner, learning and undo. |
| A corrupted XLSX value with a stale ZIP checksum reached preview. | 0836340 checks local and central metadata, bounds actual expansion and verifies the checksum before SheetJS. bcf475c modifies a stored numeric value and expects rejection. CRC detects corruption, without authenticating a statement's author. |
| Changing only the currency was ineffective. Fresh vaults had no categories for split exercises. | 01e6dc1 applies unit edits, exposes explicit sample-category approval and permits relinking corrected movements. f6d21e0 exercises an approved split, mapping, missing settlement and lock cleanup in Chrome. |
| Earlier browser runs encountered a Vite reload and unrelated PDF messages. | 9910c12 prebundles parser dependencies in development and accepts only tagged worker responses. Chrome rerun and compiled preview smoke test passed. |

## Architecture, security and residual risk

Only the adapter reads files, computes digests and starts workers. The ES2023-only compilation covers mapping, projection and evidence ranking. Source strings are rendered as text. An unlocked review owns a snapshot, invalidated on edits or lock. Approved provenance enters the existing encrypted journal through LedgerVault. No vault format, key handling, experimental code or financial network path changed. The browser tests monitor requests and synthetic markers across local stores, caches, URLs and console output.

Single active writer and whole-journal replay remain deliberate limitations. Worker cancellation and bounded inputs reduce exposure without guaranteeing hard memory isolation. A hostile document can misrepresent its own totals. Unknown statements require human validation. No material finding remains open against the tested contracts. See [verification](04-VERIFICATION.md) for limits.
