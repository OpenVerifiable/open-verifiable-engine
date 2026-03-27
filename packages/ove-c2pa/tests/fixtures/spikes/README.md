# BMFF / MP4 spike fixtures

## `minimal-unsigned.mov`

- **Source:** Local screen recording (BMFF `ftyp qt`); used for **video/quicktime** sign spikes.
- **Role:** Unsigned QuickTime container for interoperability testing with `@contentauth/c2pa-node`.
- **MIME type used in tests:** `video/quicktime`

## `minimal-unsigned.mp4`

- **Source:** [c2pa-rs `sdk/tests/fixtures/nested_moov_1000.mp4`](https://github.com/contentauth/c2pa-rs/blob/main/sdk/tests/fixtures/nested_moov_1000.mp4). (`dashinit.mp4` from the same tree was rejected by `@contentauth/c2pa-node` signing with **Bad BMFF**.)
- **License:** The c2pa-rs repository is licensed under Apache-2.0; this file is a BMFF test asset used for interoperability testing.
- **Role:** Unsigned ISO Base Media File (BMFF) container suitable for **sign** spikes (`video/mp4`).
- **MIME type used in tests:** `video/mp4`

## Signing credentials (`spike-test-cert.pem`, `spike-test-private.pk8.pem`)

Spike tests use the **official C2PA Rust SDK test credentials** (not production certs):

| Local file | Upstream (c2pa-rs) |
|------------|-------------------|
| `spike-test-private.pk8.pem` | [`sdk/tests/fixtures/certs/es256.pem`](https://github.com/contentauth/c2pa-rs/blob/main/sdk/tests/fixtures/certs/es256.pem) (private key PEM) |
| `spike-test-cert.pem` | [`sdk/tests/fixtures/certs/es256.pub`](https://github.com/contentauth/c2pa-rs/blob/main/sdk/tests/fixtures/certs/es256.pub) (certificate **chain** — PEM, despite `.pub` suffix; see upstream README) |

Refresh from upstream when needed:

```bash
cd packages/ove-c2pa/tests/fixtures/spikes
curl -sL -o spike-test-private.pk8.pem \
  "https://raw.githubusercontent.com/contentauth/c2pa-rs/main/sdk/tests/fixtures/certs/es256.pem"
curl -sL -o spike-test-cert.pem \
  "https://raw.githubusercontent.com/contentauth/c2pa-rs/main/sdk/tests/fixtures/certs/es256.pub"
```

**Note:** Engine `examples/certificate.pem` is for local server demos and may expire; spikes intentionally do not depend on it.

## Tests

Run:

```bash
cd packages/ove-c2pa
pnpm exec vitest run src/__tests__/spike-*.test.ts
```

BMFF **read** assertions use `@contentauth/c2pa-node` `Reader` directly, because `C2paReader` in this package returns early for non-image MIME types (`format-support.ts` minimal build).
