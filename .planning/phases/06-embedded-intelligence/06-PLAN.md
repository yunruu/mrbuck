# Implementation plan

Reviewed against [roadmap](../../ROADMAP.md#phase-6-embedded-intelligence), [architecture](../../ARCHITECTURE.md#import-and-ai-lifecycle) and [scope](06-CONTEXT.md).

1. AI-02/03 · Test portable requests, bounded labels, rule precedence, allowlisted responses and deterministic explanations. Reject hostile input and unsupported replies. Keep changes advisory.
2. AI-02 · Pin file identities, connect a local Transformers.js worker behind a cancellable single-session adapter and verify timeouts, idle release and asset failures.
3. AI-02/03 · Integrate opt-in suggestions into statement review and explanations into plan preview. Invalidate stale responses on edits, session end and cancellation. Require the existing explicit approval. Check failure recovery, privacy and cold/idle behaviour in Chrome.
4. Evaluate the [three gates](06-CONTEXT.md) with frozen synthetic data, exact counts and per-category results. Separate real inference, simulated failures and physical evidence. Run strict checks, regression suites, audit and bundle measurement.
5. Independent review of code, safety, domain isolation, evidence and documentation. Resolve material findings, rerun affected checks and record handover. Keep physical or quality gaps open.

Risks include injection, stale callbacks, malformed output, resource pressure, network fallback and accidental storage. Limit input and decode, use explicit code maps and trusted rendering, and keep model sessions disconnected from vault writes. Roll back by disabling controls and removing runtime assets. No journal schema changes.
