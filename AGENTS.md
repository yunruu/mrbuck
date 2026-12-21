# MrBuck project instructions

The roadmap is approved for planning only. Wait for separate explicit implementation approval before any coding, prototyping, benchmarking or deployment. Record approval in [GSD state](.planning/STATE.md) when received.

<!-- GSD:project-start source:PROJECT.md -->

## Project

**MrBuck**

MrBuck is a private, installable web app for people who want to budget but struggle to start, especially when their income and spending span several accounts. A user can turn a month of statements into a reviewed ledger, see how much is available to spend and decide how to meet competing goals. The app explains proposals on the user's device. The user controls every financial change.

**Core Value:** Help a beginner answer “What can I spend and still meet my goals?” with a plan they can verify, adjust and trust, without entering every purchase or sending financial information to a server.

### Constraints

- A PWA is the first delivery channel. Separate the financial domain from browser storage, networking, file access, model runtime and UI to preserve a native migration path.
- Keep calculations deterministic. Restrict model work to necessary tasks, use learned mappings first, batch unresolved items and release resources afterwards. Do not run inference while dragging simulator controls.
- Protect source files, temporary extracts, derived summaries, prompts, logs and backups within the same privacy boundary. Distinguish public application and model downloads from private processing.
- Local-only copies cannot guarantee recovery, unattended sync or erasure of copies already held by disconnected devices. Communicate those limits during setup.
- No application code, experiments requiring implementation, deployment or phase execution before explicit approval of the completed plan.

<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->

## Technology Stack

| Layer | First choice | Trade-off and alternative |
|---|---|---|
| Client | TypeScript in strict mode, React, Vite, service worker with explicit asset allowlist | One responsive PWA and portable domain logic. A native shell later needs platform storage, runtime, lifecycle and pairing adapters. Flutter would favour uniform native UI but adds a second interop boundary for this browser-first AI pipeline. |
| Ledger | Integer minor units, currency code and local calendar date. IndexedDB transactions via Dexie with encrypted record bodies | Straightforward atomic batch writes. Encrypted fields prevent direct indexing. Build local projections after unlock. Benchmark against SQLite WASM with managed encrypted storage only if measured performance warrants extra migration and worker complexity. |
| Imports | Papa Parse for CSV, SheetJS CE for XLSX, PDF.js for PDF, isolated workers | CSV needs delimiter and encoding checks. Spreadsheet dates, formulas and hidden rows need explicit treatment. PDF text positions carry layout ambiguity. No remote parsing. [SheetJS file input](https://docs.sheetjs.com/docs/demos/local/file/) and [PDF.js binary input and password options](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html). |
| Inference | Transformers.js with ONNX Runtime Web, WebGPU first, WASM only if measured viable | WebGPU availability alone does not establish backend support. Compare native inference if browser targets fail. [WebGPU provider](https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html), [Safari 26](https://webkit.org/blog/17333/), [runtime constraints](https://onnxruntime.ai/docs/tutorials/web/large-models.html). |
| Vault | Maintained libsodium bindings for authenticated encryption, password derivation and streaming files. Optional WebAuthn PRF unlock | Memory costs and authenticator support require device tests. Use built-in platform verification where possible. A successful biometric prompt alone cannot decrypt data. [Password hashing](https://doc.libsodium.org/password_hashing/default_phf), [file encryption](https://doc.libsodium.org/secret-key_cryptography/secretstream), [PRF](https://www.w3.org/TR/webauthn/#prf-extension). |
| Connectivity | WebRTC data channels, STUN, ephemeral signalling with Cloudflare Workers and hibernating Durable Objects | Direct connections can fail behind restrictive networks. A relay violates scope. File fallback is required. |
| Verification | Vitest, property tests, Playwright and a physical device matrix | Browser automation covers regression flows. Real installed PWAs must demonstrate memory, suspend/resume, biometrics and thermals. |

See [model selection and operating costs](.planning/research/STACK.md). The stack is proposed and requires feasibility testing.

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Follow the [proposed architecture](.planning/ARCHITECTURE.md) and [phase gates](.planning/ROADMAP.md). Keep financial data on user devices and use synthetic test fixtures.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `$gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `$gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `$gsd-debug` for investigation and bug fixing
- `$gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `$gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
