# Phase 1: Platform feasibility - Context

Gathered 2026-12-21. Ready for planning.

<domain>

## Phase Boundary

Test AI-01 and all three Phase 1 roadmap criteria in an isolated experimental PWA using synthetic inputs. Local work only. No production features, deployment or work on subsequent phases.

</domain>

<decisions>

## Implementation Decisions

- **D-01:** Test a base iPhone 17 and this Mac16,6 with Chrome and Safari on shared Wi-Fi. Physical midrange Android and relay-only network evidence remain BLOCKED until available. Never substitute emulation or forced policy tests for those results.
- **D-02:** Compare two quantisations per platform. Among passing options prefer higher measured accuracy, then smaller installed size, then smaller transfer. Report differences, errors and uncertain measurements.
- **D-03:** After verified model loss show a persistent non-blocking repair banner. Existing records and backups must remain accessible.
- **D-04:** After interruption show remaining size and wait for explicit Resume even when online again.
- **D-05:** On quota failure keep reusable parts and offer cleanup limited to partial model data.
- **D-06:** Reject corrupt assets. Explain in plain language with retry size and optional technical details.

### Agent discretion

Choose routine engineering details based on official sources. Document alternatives before material changes. Keep infrastructure free, calculations deterministic and model processing on demand and on device. Release resources after use.

</decisions>

<canonical_refs>

## Canonical References

- .planning/ROADMAP.md — Phase 1 gates
- .planning/REQUIREMENTS.md — AI-01 and privacy constraints
- .planning/ARCHITECTURE.md — trust boundaries
- .planning/research/STACK.md and .planning/research/PITFALLS.md — candidates and workload
- .planning/STATE.md — approval limits

</canonical_refs>

<code_context>

## Existing Code Insights

Planning documents only. Keep probes separate from future product code and use portable test logic.

</code_context>

<specifics>

## Specific Ideas

Use identical synthetic rows and an explanation for both variants. Record device conditions and distinguish observations from estimates.

</specifics>

<deferred>

## Deferred Ideas

No scope additions. Missing hardware and network tests stay mandatory for this phase.

</deferred>
