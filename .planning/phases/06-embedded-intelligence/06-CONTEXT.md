# Embedded intelligence · 23 December 2026

Explicit user approval following PR #5 (c5daca8 contains 9729cba). [Scope](../../REQUIREMENTS.md) covers AI-02 and AI-03 only. [Phase 1 measurements](../01-platform-feasibility/EVIDENCE.md) inform an evaluation configuration, with production choice pending physical tests. Phase 1 UAT 4–7 and Phase 5 physical p95 remain postponed, optional Touch ID open. No waiver. Preserve Phase 4 reviewed import, Phase 5 planning snapshots and their approval/session boundaries. No lab changes, cloud inference, model redistribution, deployment or later work.

- Gate 1. Evaluate 300 labelled synthetic examples with merchant separation, at least 100 unresolved after deterministic classification. Require at least 90% precision and 60% coverage on unresolved rows. Include per-category abstentions and rule-only baseline.
- Gate 2. 30 warm runs of 20 unresolved labels per supported device. p95 under 15 seconds, cold separately. Cancel within two seconds, terminate idle worker within 30 seconds.
- Gate 3. 100 scenarios with adversarial text, exact engine-derived money, no invalid IDs, unapproved writes or remote inference. Review stays usable on failure.

The PRD requires explanations of plan differences, no repeated inference during simulation and explicit financial decisions. Test from the local verification harness. Keep private prompts off URLs, persistent stores and developer diagnostics.
