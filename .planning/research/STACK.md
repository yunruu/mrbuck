# Stack decision record

Recommendations for evaluation, 21 December 2026. No packages installed or devices benchmarked.

| Layer | First choice | Trade-off and alternative |
|---|---|---|
| Client | TypeScript in strict mode, React, Vite, service worker with explicit asset allowlist | One responsive PWA and portable domain logic. A native shell later needs platform storage, runtime, lifecycle and pairing adapters. Flutter would favour uniform native UI but adds a second interop boundary for this browser-first AI pipeline. |
| Ledger | Integer minor units, currency code and local calendar date. IndexedDB transactions via Dexie with encrypted record bodies | Straightforward atomic batch writes. Encrypted fields prevent direct indexing. Build local projections after unlock. Benchmark against SQLite WASM with managed encrypted storage only if measured performance warrants extra migration and worker complexity. |
| Imports | Papa Parse for CSV, SheetJS CE for XLSX, PDF.js for PDF, isolated workers | CSV needs delimiter and encoding checks. Spreadsheet dates, formulas and hidden rows need explicit treatment. PDF text positions carry layout ambiguity. No remote parsing. [SheetJS file input](https://docs.sheetjs.com/docs/demos/local/file/) and [PDF.js binary input and password options](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html). |
| Inference | Transformers.js with ONNX Runtime Web, WebGPU first, WASM only if measured viable | WebGPU availability alone does not establish backend support. Compare native inference if browser targets fail. [WebGPU provider](https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html), [Safari 26](https://webkit.org/blog/17333/), [runtime constraints](https://onnxruntime.ai/docs/tutorials/web/large-models.html). |
| Vault | Maintained libsodium bindings for authenticated encryption, password derivation and streaming files. Optional WebAuthn PRF unlock | Memory costs and authenticator support require device tests. Use built-in platform verification where possible. A successful biometric prompt alone cannot decrypt data. [Password hashing](https://doc.libsodium.org/password_hashing/default_phf), [file encryption](https://doc.libsodium.org/secret-key_cryptography/secretstream), [PRF](https://www.w3.org/TR/webauthn/#prf-extension). |
| Connectivity | WebRTC data channels, STUN, ephemeral signalling with Cloudflare Workers and hibernating Durable Objects | Direct connections can fail behind restrictive networks. A relay violates scope. File fallback is required. |
| Verification | Vitest, property tests, Playwright and a physical device matrix | Browser automation covers regression flows. Real installed PWAs must demonstrate memory, suspend/resume, biometrics and thermals. |

## Model selection

Start with [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) in non-thinking mode. The upstream card states Apache 2.0. Audit provenance, notices and redistribution permissions for the actual [community ONNX conversion](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX). Pin revision, tokenizer, runtime and hashes. An open weight licence does not establish full openness of the training process.

The [ONNX repository](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX/tree/main/onnx) lists q4f16 at 570 MB, quantized at 618 MB and q4 at 919 MB. Compare the first two on supported backends. These are file sizes, not installed totals or memory measurements. At 20 Mbps, 570 MB alone needs about 228 seconds before overhead. Show size, retry and resume. Verify a fixed public manifest before activation. Keep cached weights separate from private data. Use [local-only model loading](https://huggingface.co/docs/transformers.js/custom_usage) after setup, including tokenizer and runtime assets.

## Operating cost

Target $0 for a pilot. [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) limits each asset to 25 MiB. Use a licensed, pinned public distribution path or verified chunks below this limit. Never include account or merchant values in URLs. [Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) lists 100,000 daily requests. For illustration, 500 pairs × 2 devices × 10 signalling connections per day equals 10,000 connection attempts before retries. This excludes [Durable Objects quotas](https://developers.cloudflare.com/durable-objects/platform/pricing/), STUN availability and distribution traffic. Use [hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/), throttling and retry backoff. Cap unexpected spending and fail to file transfer. No provider or uptime guarantee selected.

## Phase 4 verification update · 22 December 2026

The import adapters use pinned Papa Parse 5.7.2, SheetJS CE 0.20.3 from the official CDN and existing PDF.js 6.5.438. Installation requires direct remote package support on npm 12. Dependencies are bundled locally. See [source and supply-chain checks](../phases/04-statement-ingestion/04-RESEARCH.md) and [measurements](../phases/04-statement-ingestion/04-VERIFICATION.md).
