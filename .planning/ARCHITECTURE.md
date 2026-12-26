# Architecture proposal

**Status** Proposed for feasibility testing. See [research](research/SUMMARY.md) for source material, alternatives and limits.

## Trust boundaries

| Surface | May receive | Must never receive |
|---|---|---|
| Static host and model distribution | Public asset paths, pinned model revision, ordinary connection metadata | Statement bytes, personalised URLs, vault keys or prompts |
| Signalling and STUN | Short-lived opaque rendezvous identifiers and connection setup data | Financial payloads, even encrypted, account names, balances, sync history or backup files |
| Local unlocked client | Decrypted data needed for the current operation | Long-lived plaintext caches or saved PDF passwords |
| Authenticated peer | Approved vault changes over a direct channel | Another device's private identity, passphrase or recovery secret |

No third-party analytics, crash uploads, cloud inference, relay or remote parsing. Never put private values in browser routes, cache keys, notifications or server logs. Explain that a browser cannot control external backups chosen by the user or the operating system.

## Components

1. **Responsive application shell** handles onboarding, accessible navigation, unlock, preview, review, simulator and sync status. Views consume read-only projections. User confirmation produces explicit domain commands.
2. **Portable TypeScript domain** owns the ledger, import review, category rules, plan versions, goal scenarios, month close and conflict policies. No DOM, browser storage or network dependencies. Isolate time, locale, identifiers and money formatting behind interfaces.
3. **Local adapters** provide indexed storage, cryptography, model execution, file decoding, pairing and lifecycle events. A native host can replace these individually while preserving the domain and test fixtures.
4. **Workers** isolate parsers and inference from the interface. The model receives a minimal set of unresolved labels or precomputed scenario facts. It cannot write the ledger, issue commands or initiate transfers.
5. **Service worker** caches a versioned public application shell and verified static dependencies. Persist model assets separately. Never cache statement requests, private views or signalling messages. Delay upgrades while a review or write is in progress.

## Local record model

| Group | Records and invariants |
|---|---|
| Ownership | Vault, device identity, pairing trust, revocation and schema version. Each device holds its own unlock material. |
| Profile | Profile field, source, confidence, confirmation and effective date. Estimates remain distinguishable from observations. |
| Ingestion | Account, statement coverage, import batch, candidate row, source reference and mapping revision. Retain minimal provenance after acceptance. Discard raw files by default. |
| Ledger | Transaction, split, category, merchant alias, rule and match link. Splits sum exactly to the original signed amount. Link transfer legs without deleting evidence. |
| Planning | Income source, recurring expectation, plan version, goal, allocation, scenario, close and rollover. Proposals reference the source ledger revision. Stale proposals require recalculation and review. |
| Replication | Immutable operation ID, source device, local sequence, affected record, base revision, deletion marker and conflict decision. Replaying an operation has no second effect. |

Store amounts in integer minor units with an explicit currency and currency scale. Start with SGD. Use posted local calendar dates for monthly reporting and separate timestamps for change tracking. Retain original foreign transaction details when available, using the bank's settled SGD amount for reporting. Flag missing settlement amounts and never sum incomparable currencies.

## Import and AI lifecycle

Decode locally, detect document and bank layout, normalise rows, verify control totals where available, propose matches, apply explicit rules and learned mappings, then classify unresolved rows in bounded batches. Present all changes before a single atomic commit. Each bank adapter declares supported layout versions and supplies detection, extraction and validation fixtures. A generic mapper uses the same schema. Future OCR adds a decoder with per-field uncertainty.

Treat statement text as untrusted data. Restrict model output to allowed category IDs, reason codes or explanation fragments. Reject malformed output. Compute match confidence from independently tested evidence. Distinct purchases can have identical merchant, date and amount. Do not suppress a row solely on those fields. Apply explicit one-time decisions before reusable rules. Learn only after review.

Evaluate load on user action or a meaningful data change. Bypass inference for deterministic work. Use one cancellable session, bounded context, non-thinking mode and visible progress. Dispose sessions and terminate idle workers after a batch. Test resource release empirically. Do not promise instant GPU memory reclamation.

## Vault and continuity

Use a random vault encryption key with independent passphrase and recovery wrappers. Derive the passphrase wrapper through a maintained Argon2id implementation with device-tested parameters. Use established authenticated encryption APIs with unique nonces and authenticated record identity and version. Keep keys out of persistent plaintext storage. Consider a separate WebAuthn PRF wrapper only after capability testing. Permit passphrase fallback. Lock on configured inactivity and clear decrypted projections and workers.

Version encrypted exports with authenticated metadata, complete record counts and integrity checks. Restore into staging, validate before replacing anything and show the user what will change. Never restore another device's private pairing credentials. Test both recovery-key and passphrase paths. A recovery key cannot reconstruct erased data.

Pair via short-lived QR trust bootstrap, confirm both devices and bind identity to each direct connection using an independently reviewed protocol. Authenticate before sending financial data. Reject replay, changed identities and relay candidates. Require fresh approval after loss of device credentials. Send pending changes only over the verified peer channel. Confirm receipt after durable local commit. Resume from acknowledged progress. Merge independent edits, flag competing edits to the same financial fact and never silently overwrite deletion conflicts. Propagate revocation to remaining peers and rotate affected keys as appropriate. A disconnected peer may retain previous records.

## Verification strategy

Use synthetic fixtures, exact ledger assertions, property tests for money conservation, browser automation, real hardware profiling and network capture. Include negative cases for storage denial, quota exhaustion, wrong password, missing model, failed consent, interrupted restore, malicious statement text, stale proposals and unavailable peers. Require independent review of key management, pairing and update trust before release.

## Presentation and category preferences

Use named theme tokens for the shell and a separate category palette for analytics. Store a validated colour value against the stable category ID in the encrypted vault. Derive chart, legend, split and review colours from that record. Never aggregate by colour or depend on a unique colour per category. Resolve edits through the same sync, migration and backup paths as category names. Apply colour edits to historical views without changing historical financial entries. Provide a default when importing an older category without a colour.

## Phase 3 implementation contract

The [ledger projection](../src/domain/ledger.ts) replays typed, validated changes. Account IDs, entry IDs and source references come from the caller. A source is unique per account. Matching original evidence makes repeated adds harmless to actuals. A conflicting source fails validation. Entries without source references remain distinct. Positive amounts represent income and negative amounts represent spending. A reversal offsets the original direction. Linked opposite legs and predicted entries are excluded from actuals. A settled foreign posting keeps both amounts. Splits inherit the reporting amount’s currency and scale. Empty allocations mean unsplit.

Categories use stable IDs with at most one parent level. Omitting a colour preserves the previous value or supplies #C6B5FF. Explicit null resets to that fallback. Alias resolution is single-hop. Explicit row decisions win, then matching rules, then exact normalized confirmed evidence. Conflicting categories require review. One-time decisions never update learned evidence.

[LedgerVault](../src/adapters/storage/ledger-vault.ts) persists one versioned journal under a fixed transaction envelope ID using VaultService. Pass a reviewed batch, explicit approval and the current revision. The revision counts journal changes, including repeated inputs. Only one independent writer may be active. Discard projections on lock. On interrupted writes read the durable revision after unlocking. Vault change timestamps describe the last batch and remain separate from posting dates. See [trade-offs](phases/03-ledger-and-categories/03-RESEARCH.md).

## Phase 4 statement ingestion contract

[Local file adapters](../src/adapters/statements/) transfer bytes to a disposable worker and return a SHA-256 file digest and text cells. The worker receives no vault key. Keep passwords in memory for the selected decode only. Render untrusted cells as text. Terminate on completion, cancellation, lock or timeout. Reject unsupported or unsafe documents. Limits are 4 MiB per input, 20 seconds per worker, 100 PDF pages, 256 ZIP members and 16 MiB expanded XLSX, 64 columns, 5,000 lines per review and at most 100 proposed matches per row. UTF-8 delimited text, single visible value-only workbooks and positioned text PDFs are the tested paths.

[Portable ingestion](../src/domain/ingestion/) maps each identified layout or user-selected columns into the same row schema. The review month is a posted calendar month. Display every extracted candidate, coverage and full-file debit and credit totals, including excluded transactions. A missing or conflicting amount against stated controls blocks approval. An uncertain row requires correction or explicit exclusion. Keep original and settled amounts distinct. A user may review different months from one file. Repeated rows reuse reviewed controls.

One account plus file digest and decoded row index identifies a source. An approved receipt retains entry, layout version, reviewed posting date, amount, optional settlement and reference under encryption. Account and digest group the rows. The journal write is the approval boundary. Raw file bytes, unmapped source columns, passwords and draft decisions stay outside the journal. Detaching a manual or overlap receipt releases that source for another review without removing the retained posting. A direct source remains reserved. Unlink restores both opposite movements to actuals.

Same-account, same signed SGD value suggests a match on a matching reference, same date, or same normalized merchant within three days. Across accounts, opposite amounts within five days suggest movement. Card language distinguishes likely repayment. Prior active pairs with the same accounts and merchants strengthen subsequent hints. These are deterministic evidence levels, not probability estimates. Never collapse equal-looking purchases automatically. A fork of Ledger validates the entire proposed batch and resolves post-approval classifications. The approval session snapshots the reviewed commands, checks the revision through LedgerVault and writes once. Release the session on lock. Older readers cannot interpret the new commands. Keep a compatible reader and verified encrypted backup on rollback.

See [coverage and limitations](phases/04-statement-ingestion/04-VERIFICATION.md).

## Phase 5 planning contract

The [portable calculator](../src/domain/planning/) uses SGD scale 2 throughout. Profile facts belong to an effective calendar month. Statement suggestions stay inferred until confirmed, with an entry ID for exact evidence. Recurring amounts reused across months begin as estimates. Complete recurring history is explicitly supplied excluding windfalls. At three or more complete prior months, use the lower half median, discarding the odd centre and flooring fractional cents. Compare with entered recurring income and suggest the lesser. Override and extra allocation require review. Missing income produces an unknown baseline.

Aggregate posted records by category, using settled SGD, signed splits and reversal direction. Ignore predictions and linked movements. Count the greater of planned and observed commitment spending once per commitment category. Deduct flexible budgets or higher actual use, net of earmarked incoming carry, before reserving goal overrides. Allocate remaining monthly needs by priority then deadline. The current and deadline months count toward the projection. Headroom subtracts flexible spending, not a second copy of flexible envelopes. It describes planning capacity only.

The [planning session](../src/adapters/storage/planning-vault.ts) appends approved monthly profile/plan versions, closes and reopen events to a single encrypted preference record. One writer gate covers ledger and planning writes per VaultService. Approval checks both source ledger revision and planning history. Discard, replacement and lock invalidate previews. Reassess when reopening the planner after imports or changed carry. Current limits include single writer, full history replay and the existing 64 MiB backup ceiling.

Require review of each account. A positive category balance designated for rollover is reserved before other surplus offsets overspending. Apply it only in the immediate next month. Block unfunded rollover and duplicate closes. Reopening withdraws carry without deleting history. Reopen any dependent close first. Physical verification remains [pending](phases/05-financial-planning/05-VERIFICATION.md).

## Phase 6 embedded intelligence contract

The [portable advice domain](../src/domain/advice.ts) compiles under `tsconfig.domain.json` (`ES2023`, `types: []`) with zero DOM, worker, or model dependencies. `unresolved()` filters statement review rows to those still requiring review after deterministic rules, learned mappings, one-time decisions, exclusions, splits, issues, duplicates, and both active and passive legs of linked transfer/repayment pairs. `categoryRequest()` enforces 2–16 trimmed, case-insensitively unique, safe category names (≤80 characters, rejecting HTML angle brackets, control/format/line-separator characters, and injection keywords) and strips all ledger category IDs from worker payloads. `explanationRequest()` sends only fixed reminder options and plan summary booleans/counts (never dollar amounts, goal names, or account names). `decode()` strictly allowlists decoded outputs back to caller IDs; `describe()` interpolates exact engine-derived SGD figures and approved-plan differences.

The [intelligence adapter](../src/adapters/intelligence/) runs a single active session per page in a dedicated module worker (`model.worker.ts`) via `session.ts`. Before loading the on-demand runtime (`/ai-runtime/transformers.js` and same-origin single-thread WASM served from a static 3-file allowlist in `vite.ai.ts`), the worker verifies WebGPU adapter availability (`navigator.gpu.requestAdapter()`) and SHA-256 digests of all six pinned `Qwen3-0.6B-ONNX` (`q4f16`, rev `79346d37`) local files in 4 MiB chunks via `libsodium-wrappers-sumo` (`assets.ts:sha256File`). Inside the worker, global `self.fetch` is restricted to same-origin `/ai-runtime/` `GET` requests and Transformers.js `env.fetch` serves strictly from the verified in-memory `File` map with remote models and browser/WASM/FS caches disabled. Category classification uses mean-centered next-token PMI logit calibration averaged across forward and reversed category orderings (falling back automatically to letter-option calibration when category names share a first token) with a `0.5`-nat abstention margin and finite-logit guards. Workers dispose tensors/models in `finally` and terminate immediately on completion, cancellation, error, edit, approval, lock, or pagehide.

Current limits: WebGPU weight upload (~570 MB) remains untested on physical mobile RAM/Jetsam budgets until physical Gate 2 runs complete; `onnx-community/Qwen3-0.6B-ONNX` remains under a redistribution hold pending licence metadata; `onnxruntime-web` uses a pinned dev build requiring release review; and physical multi-device Gate 2 verification remains [blocked](phases/06-embedded-intelligence/06-VERIFICATION.md).

## Device replication · Phase 7

Each unlocked vault opens one [replica](../src/adapters/replication/replica.ts). Browser sessions hold a Web Lock. The device seed and authenticated trust list stay encrypted outside the backup record set. Restore creates a fresh device identity. Financial history can contain past public author IDs, which never establish trust. A two-minute QR pins the inviter and supplies a one-time pairing secret. Authenticate setup descriptions, then prove possession of directional libsodium X25519 keys over both ordered identities, fresh challenges, roles and full DTLS descriptions. Require comparison and approval on both screens. Subsequent sessions use that pair's keys and a five-minute opaque rendezvous identifier. No shared group key exists. Revocations stop active sends, propagate to informed peers and prohibit re-enrolment of the old key. Previously received copies remain outside the sender's control.

The [setup schema](../src/adapters/replication/setup.ts) accepts a bounded data-only offer or answer with authentication tag. No operation, sync vector, asset, prompt or file goes through the setup socket. The [direct adapter](../src/adapters/replication/direct.ts) permits host ICE and optional STUN, verifies both selected candidates and rejects unknown paths. Foreground retries back off. Transfer via ordered data channel uses bounded chunks and backpressure. First exchange revocations and durable device sequence vectors, then missing operations. Confirm receipt only after atomic commit. A local file uses separate recipient-bound XChaCha20-Poly1305 keys and random nonces.

The [portable merge](../src/domain/replication.ts) assigns immutable source and sequence identifiers to approved journal batches, retains their causal vectors and represents deletions as explicit ledger commands. Deterministic causal replay preserves independent facts. Require choices between concurrent writers and competing decisions. Display incoming operations before publication into the local ledger. Forwarded history requires separate consent. Recompute plans from historical inputs, flag stale current plans and invalidate previews on replacement. A single encrypted batch writes operations, ledger and planning history. See [review and limits](phases/07-device-replication/07-REVIEW.md).

## Interface and brand · Phase 8

The production PWA shell lives in `index.html`, `vite.config.ts`, `public/`, and `src/app/` (React 19 + Vite 8), strictly separated from `src/test-harness/` and `experiments/phase1/`. Views consume read-only projections from the zero-DOM portable presentation domain ([`src/domain/presentation.ts`](../src/domain/presentation.ts), compiled under `tsconfig.domain.json`) and never duplicate financial arithmetic in React.

Category colour accessibility (`evaluateColourAccessibility`) computes WCAG 2.x relative luminance against card (`#FFFFFF`), canvas (`#F6FAFD`), and planned-bar track (`#E6F0F8`) surfaces, automatically adding a `#0A1931` outline whenever graphic contrast drops below 3:1. Every category derives a deterministic geometric symbol and non-distorting CSS fill pattern from its stable category ID so identical custom colours never collapse or lose identity across Budget Review, Inflows, and Outflows. Colour edits and resets commit through `LedgerVault` and therefore persist across reload, encrypted `MRBKBAK1` backup/restore, and paired-device replication.

Encrypted UI preferences ([`UiPrefsVault`](../src/adapters/storage/ui-prefs-vault.ts)) persist dashboard widget order/visibility (with Spending Headroom pinned at index 0) and per-month account coverage review states (`confirmed`, `no-activity`, `snoozed`, `dismissed`) under opaque record ID `mrbuck-ui-prefs` in `VaultService`. `evaluateAccountCoverage()` guarantees `canDisplayAsConfirmedCash === false` across every state and forces `isProvisional === true` whenever any account is unverified, snoozed, dismissed, has unresolved items, or the active plan is estimated or stale (`reassess`).

`AppContext` subscribes to `vault.onLock()` to immediately wipe all decrypted projections, errors, draft forms, and active workers/QR sessions, and gates dev/test hooks behind `!import.meta.env.PROD`. Production preview enforces a strict Content Security Policy (`default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `form-action 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`). [`public/sw.js`](../public/sw.js) uses network-first with cache fallback for the navigation shell and cache-first strictly for same-origin allowlisted hashed `/assets/*.(js|mjs|css|wasm|svg|png)` and 3-file `/ai-runtime/` responses (`status === 200`, `type === 'basic'`, rejecting HTML fallbacks on asset routes), never caching query URLs, statements, or signalling traffic, and avoiding forced `skipWaiting()`/`clients.claim()`. The 2D buck brand mark (`public/icon.svg`, `public/icon-maskable.svg`, PNGs, and `MrBuckBrand.tsx`) uses user-refined angled `$` signs integrated into both antlers (`256de9d`) and is kept out of dense transaction tables and shortfall messages. See [verification](phases/08-interface-and-brand/08-VERIFICATION.md) and [review](phases/08-interface-and-brand/08-REVIEW.md).
