# Independent review · 23 December 2026

Three read-only reviewers examined financial arithmetic and close behaviour, approval and privacy, and requirements and browser coverage. The implementing engineer reproduced failures and verified fixes through c077c3f.

| Finding | Fix and regression |
| --- | --- |
| A $100 baseline could carry an unbacked $500 budget. Offsetting uncategorised entries could hide outstanding review. | 87abb34 checks planned funding independently of overspending and counts unresolved entries separately. tests/planning.test.ts covers both. |
| Direction could be spoofed with an income-only field on a commitment. Positive confirmation lacked coverage. | Derive direction from collection, validate field lists and require exact source amount, direction and category. Tests include a confirmed salary and commitment, wrong amount, wrong direction and restored evidence. |
| A replacement vault with the same revision and history could inherit a pending approval. A truthy nonboolean could approve. | f5104ab releases lock subscribers before activating a replacement session. eb86f78 requires literal true. tests/planning-vault.test.ts replays a same-revision restore with a live proposal and rejects both cases. |
| Category order alone could leave a month permanently stale. Adjacent closes could cause an uncaught reopen failure. | Compare carry by ID and amount. Tests reverse the budget order and verify February closes. Require reopening dependent closes first and explain this in the UI. |
| Manual credits lacked windfall controls. A new month discarded prior context. | 85199ce includes manual credits, recognises statement matches, offers the most recent prior recurring profile as optional estimates and strips month-specific evidence. c077c3f verifies prior-month estimates in Chrome. |
| Unclear month selection with an open review. | Lock the external selector while the session owns the month. Reset, release and lock restore controls. |

No outstanding material automated finding identified. Shared revision checks assume one active writer per vault. Profile estimates and account coverage still require human judgement. No new package, encrypted envelope type, key algorithm or outbound data path. Mobile runtime and physical browser timing are open under the [postponement](05-UAT.md).
