---
phase: 01-platform-feasibility
plan: '01'
subsystem: feasibility
requires: []
provides: ['Local harness and asset preparation']
affects: [platform-feasibility]
tech-stack:
  added: []
  patterns: [local-only]
key-files:
  created: []
  modified: []
key-decisions: []
requirements-completed: []
completed: 2026-12-21
---
# 01-01 Local harness and asset preparation

Commits 0228e39, 0d823ae and 47e8151. Three Node tests passed. npm audit reported zero vulnerabilities. Scripts disabled. Verified both pinned Qwen ONNX files against published SHA-256 and small files against Git blob IDs. No redistribution of weights. Local preparation is distinct from installed browser evidence.

Used TypeScript 5.9.3 with native Node type stripping for browser modules instead of the flagged recent toolchain. Keep the single checkout and execute plans sequentially. LAN mode requires an explicitly trusted certificate and matching key under .local. Remove any test trust after use. No LAN access or deployment enabled by default.
