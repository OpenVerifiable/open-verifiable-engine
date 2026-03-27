# Spike report: BMFF video + `jpt.report` (engine / `@ove/c2pa`)

**Date:** 2026-03-26  
**Library:** `@contentauth/c2pa-node` ^0.5.0 (see `packages/ove-c2pa/package.json`)

## Summary

| Spike | Question | Result |
|-------|----------|--------|
| 1 — BMFF read | Can we read a manifest store from a **signed** `video/mp4` buffer? | **Pass** — use `Reader.fromAsset({ buffer, mimeType: 'video/mp4' })`; manifest store JSON has at least one manifest. |
| 2 — BMFF sign | Can we **sign** unsigned BMFF with the OVE `C2paSigner`? | **Pass** — `nested_moov_1000.mp4` signs; `dashinit.mp4` failed with **Bad BMFF** (fixture choice matters). |
| 3 — `jpt.report` | Does c2pa-rs accept assertion label `jpt.report` at sign time? | **Pass** (minimal + richer payloads). |
| 4 — Trust Report shape | How complex can `jpt.report` JSON be? | **Pass** for table in `spike-jpt-report-assertion.test.ts` (minimal, one statement, multiple statements). |
| 5 — Engine HTTP | `/v1/sign` vs `/v1/validate` + multipart limits | Documented below (no server refactor). |
| 6 — Hash (optional) | Stable hash for receipts | **Deferred** — use `assetHash` from `SigningResult` / SHA-256 of signed bytes when productizing. |

## Important implementation notes

1. **`C2paReader` vs raw `Reader`**  
   `C2paReader.read()` in `packages/ove-c2pa/src/index.ts` returns early for MIME types that fail `getFormatSupport()` (images-only minimal build). BMFF spikes therefore use `@contentauth/c2pa-node` `Reader` for **video** read/validation, not `C2paReader`.

2. **Test credentials**  
   Spikes use [c2pa-rs `es256.pem` + `es256.pub`](https://github.com/contentauth/c2pa-rs/tree/main/sdk/tests/fixtures/certs) copied to `tests/fixtures/spikes/` so tests do not depend on expiring engine `examples/certificate.pem`, and so certificates satisfy c2pa-node validation (not self-signed only).

3. **`jpt.report` vs `ov.trust-report`**  
   Both labels sign successfully in spikes; keep `jpt.report` as primary per product plan unless a future c2pa-rs upgrade rejects it.

## Next steps (product)

- Extend [`format-support.ts`](../../packages/ove-c2pa/src/format-support.ts) to whitelist `video/mp4` (and any other BMFF types) when ready to expose video in the minimal API.
- Add `trustReport` / assertion wiring to `ManifestBuilderFactory` or `AssetProcessor` so callers do not pass raw `assertions` arrays.
- Point [`server.ts`](../../server.ts) `/v1/sign` at updated format support once video is in scope.

## Engine HTTP API (spike 5)

Source: [`server.ts`](../../server.ts).

| Item | Detail |
|------|--------|
| Multipart max file size | **100 MiB** (`@fastify/multipart` `limits.fileSize`) |
| `POST /v1/sign` | Uses `getFormatSupport(mimetype)` — **`video/mp4` is rejected** until format support is extended (expected 400 today). |
| `POST /v1/validate` | Does **not** call `getFormatSupport`; uses `C2paReader.read()`, which **short-circuits non-image MIME types** with `hasManifest: false`. For BMFF validation over HTTP, either extend format support + reader behavior or add a dedicated validate path that uses `Reader` for BMFF. |
| Memory | `request.file()` + `toBuffer()` loads the entire asset in memory (no streaming). |

### Manual checks (optional)

From the engine repo root with the server running and a spike MP4:

```bash
curl -s -o /dev/null -w "%{http_code}" -F "file=@packages/ove-c2pa/tests/fixtures/spikes/minimal-unsigned.mp4;type=video/mp4" \
  http://localhost:3000/v1/sign
# Expect 400 Unsupported format until video is allowlisted.

curl -s -F "file=@packages/ove-c2pa/tests/fixtures/spikes/minimal-unsigned.mp4;type=video/mp4" \
  http://localhost:3000/v1/validate
# JSON response; hasManifest may be false for video/BMFF until the reader path resolves the asset (not limited to image MIME).
```
