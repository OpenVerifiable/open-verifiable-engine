---
ADR: 0065
Title: Trust Report embedding (`jpt.report`)
Date: 2026-03-26
Status: accepted
Priority: MVP
Principles: [open_standards_interoperability, trust_first]
Related_ADRs: [0063]
BusinessImpact: >-
  Evaluator output can ride inside C2PA manifests on both images and BMFF video using a single typed contract.
Alternatives:
  - Custom assertion only (rejected: loses JPEG Trust alignment)
  - CBOR-only payloads (rejected: library path uses JSON for custom assertions)
Runbook: |
  Pass `trustReport` in `ManifestBuilderOptions` or multipart field `trustReport` on `/v1/sign`. Primary label `jpt.report`; optional `ov.trust-report` via `trustReportAssertionLabel`.
---

## Context

Downstream workflows need structured verification findings embedded in signed assets.

## Decision

- Primary assertion label: `jpt.report` (ISO 21617 / JPEG Trust).
- API contract: `TrustReportInput` in `packages/ove-c2pa/src/trust-report.ts`, normalized via `formatTrustReportForManifest()`.

## Consequences

- Engine multipart accepts optional JSON field `trustReport` alongside `file`.

## Validation Checklist

- [x] Spike and integration tests read back assertion from signed MP4
