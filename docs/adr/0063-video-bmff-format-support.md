---
ADR: 0063
Title: Video / BMFF format support (MP4 + QuickTime)
Date: 2026-03-26
Status: accepted
Priority: MVP
Principles: [open_standards_interoperability, modular_open_source]
Related_ADRs: [0059]
BusinessImpact: >-
  Enables API signing for BMFF video used by agency workflows while keeping a single format-support source of truth.
Alternatives:
  - Video-only endpoint (rejected: fragments API surface)
  - MP4 only (rejected: QuickTime BMFF validated by spike)
Runbook: |
  Extend `SUPPORTED_FORMATS` in `packages/ove-c2pa/src/format-support.ts`; run `format-support.test.ts` and spike tests.
---

## Context

Inbound integrations require C2PA signing for ISO BMFF containers, not only still images.

## Decision

Support `video/mp4` and `video/quicktime` as `fully_supported` alongside existing image MIME types. Gate TrustMark / `c2pa.watermarked` to raster images only. Use `Reader.fromAsset({ buffer, mimeType })` for video reads to avoid large temp files.

## Consequences

- `getSupportedFormats()` and engine error payloads list video MIME types.
- Conformance templates and `.ove-conformance.example.json` include video capabilities.

## Validation Checklist

- [x] Spikes pass for MP4 + MOV
- [x] `C2paReader` validates signed BMFF
