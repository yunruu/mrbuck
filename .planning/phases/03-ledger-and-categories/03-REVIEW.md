# Phase 3 independent review · 22 December 2026

Two read-only reviews inspected the domain and encrypted boundary independently. The implementing agent reproduced issues, added regressions and checked the resulting code, staged diffs and documentation against the approved scope.

| Finding | Resolution | Verification |
| --- | --- | --- |
| A one-off decision could remove a previous confirmation. Sparse evidence could hide conflicts. | Keep row decisions and last confirmed mappings separately. Track conflicts for weaker evidence without creating new partial matches. | Same-row override, conflict preservation and partial versus exact evidence tests pass. |
| A repeated source could borrow another row’s ID. A date edit silently lost an existing foreign settlement. | Reject conflicting identity. Preserve unchanged foreign amounts and require explicit replacement settlement on repricing. | Both regressions reproduced before the fix and pass afterward. |
| Property runner completion needed explicit handling. | Await the runner. Each seeded case checks all five invariants. | Full 10,000-case run passes. |
| Locking while awaiting storage could clear the key before encryption or refill a locked plaintext cache. | Recheck session identity after asynchronous storage access on the affected record and export paths. Preserve existing public methods and envelope formats. | Delayed list and post-write lock regressions now pass. A durable write may precede lock. On session loss unlock and reload before retrying. |
| Export could report success above the existing 64 MiB restore limit. | Clear and reject oversized encoded plaintext before recording success. | Injected over-limit inner bytes leave the snapshot and reminder unchanged. Both valid recovery paths pass. |
| Unknown fields could carry raw attachments into encrypted history. | Allowlist command and nested field names. Validate replay at runtime. | Extra command, signal, money and split fields fail without storage mutation. |
| Vitest rewrote a browser dynamic import for server execution. | Load the browser module through a test-only module script. | Targeted Chrome test and complete three-test browser suite pass. |

## Coverage and residual risk

- **Code quality and architecture** — Values, categories, ledger projection and persistence have separate responsibilities. Domain imports only local modules. Separate compiler configuration excludes ambient platform types. Currency arithmetic uses BigInt internally and JSON-safe integers externally.
- **Requirements** — [Verification](03-VERIFICATION.md) maps all three gates. Colour support covers the data contract only. UX-02 remains pending. Repeated sources preserve corrections without deduplicating by visible values.
- **Security and privacy** — Business identifiers remain inside ciphertext. No raw statement inputs, external runtime dependencies or financial logging. Automated canary checks cover local storage, backup and browser paths. Returned projections are plaintext in caller memory. Release them on lock. JavaScript cannot promise erasure of all copies.
- **Regression** — Phase 2 tests and interfaces are intact. No Phase 1 files changed. No new mandatory hardware evidence applies to this phase. The independent vault findings warranted the narrow internal guards documented above.
- **Limitations** — The change journal grows even on harmless repeated source commands. Each write replays and replaces one encrypted record. Whole-vault backups remain subject to the existing 64 MiB limit. Same-service writes are guarded. Cross-tab serialization is outside the existing vault contract. Do not use concurrent independent writers.
- **Documentation** — Reviewed roadmap, requirements, PRD, architecture, folder map, status, evidence and approval boundaries. No outstanding material Phase 3 review finding.
