# Draft PR · Add the Phase 1 offline platform lab and benchmark local Qwen inference

## Summary

Add an isolated PWA for synthetic platform tests, pinned public model preparation, verified resumable installation, local inference, storage and password-protected PDF probes, and direct WebRTC echo. Include regression tests, a physical-device runbook, code review and measured evidence. No production vault, deployment or later-phase work.

## Results

Strict type checks and 15 automated tests passed. In headless Chrome with WebGPU requested, q4f16 scored 14/20 at 1.56 s median and q8 scored 18/20 at 30.44 s median across five repeated batches. The first positional prompt failed output validation. Explicit IDs fixed missing labels on the revised WebGPU comparison.

## Review status

Phase 1 remains incomplete. Installed Mac, iPhone and midrange Android results, thermal observations, native storage outcomes and physical network checks remain open. Preserve the approval boundary. See [evidence](EVIDENCE.md), [review](01-REVIEW.md) and [runbook](../../../experiments/phase1/README.md).
