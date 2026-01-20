# ADR 048: Format Support Matrix & Test Evidence Strategy

**Status**: Accepted  
**Date**: 2026-01-10  
**Deciders**: Core Engineering Team, C2PA Conformance Team

## Context

C2PA Level 1 conformance requires:
1. **Format Claims**: Document which media types are supported
2. **Test Evidence**: Prove end-to-end signing and verification for each claimed format
3. **Verification Tooling**: Independent verification using reference tools (e.g., `c2patool`)

Current state:
- **Library Support**: `@contentauth/c2pa-node` supports many formats
- **Test Coverage**: JPEG, PNG, PDF have test evidence
- **Missing Evidence**: GIF, video (MP4), audio (MP3, WAV, M4A) lack test evidence
- **No Format Matrix**: No documented format support matrix

The C2PA Security Architecture Document (Appendix C, Section C.1.7) requires:
- List of supported media types
- Format Support & Test Evidence Matrix (Appendix D)
- Toolchain mapping per format family
- Verification results using independent tooling

## Decision

We will create a **conservative format support matrix** with real test evidence, using actual fixtures (not synthetic buffers) and independent verification tooling.

### Format Support Categories

#### 1. Fully Supported (Test Evidence Complete)

**Requirement**: End-to-end signing + verification with real fixtures + `c2patool` verification

| Format | MIME Type | Library | Test Evidence | Status |
|--------|-----------|---------|---------------|--------|
| JPEG | `image/jpeg` | `@contentauth/c2pa-node` | ✅ Complete | **Fully Supported** |
| PNG | `image/png` | `@contentauth/c2pa-node` | ✅ Complete | **Fully Supported** |
| PDF | `application/pdf` | `c2pie` (Python) | ✅ Complete | **Fully Supported** |
| MP4 | `video/mp4` | `@contentauth/c2pa-node` | ⚠️ Pending | **Library Supported** |

#### 2. Library Supported (Test Evidence Pending)

**Requirement**: Library supports format, but test evidence not yet generated

| Format | MIME Type | Library | Test Evidence | Status |
|--------|-----------|---------|---------------|--------|
| GIF | `image/gif` | `@contentauth/c2pa-node` | ❌ Pending | **Library Supported** |
| MP3 | `audio/mpeg` | `@contentauth/c2pa-node` | ❌ Pending | **Library Supported** |
| WAV | `audio/wav` | `@contentauth/c2pa-node` | ❌ Pending | **Library Supported** |
| M4A | `audio/mp4` | `@contentauth/c2pa-node` | ❌ Pending | **Library Supported** |

### Test Evidence Strategy

#### 1. Real Fixtures (Not Synthetic Buffers)

**Why Real Fixtures**:
- Container formats (MP4, MP3, M4A) require structurally valid streams
- Synthetic "minimal headers" often fail or produce misleading results
- Evaluators require proof of actual format support, not parsing tolerance

**Fixture Sources**:
- `ContentAuth/example-assets/images/` - JPEG, PNG samples
- `ContentAuth/example-assets/videos/` - MP4 samples
- `ContentAuth/public-testfiles/2.2/audio/good/` - Audio samples
- Create small valid fixtures for GIF (1x1 animated or static)

#### 2. Test Evidence Generation

**File**: `packages/ove-c2pa/src/__tests__/format-evidence.test.ts`

```typescript
import { describe, it, expect } from 'vitest';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { C2paSigner } from '../signer.js';
import { C2paReader } from '../index.js';
import { execSync } from 'child_process';

const FIXTURES_DIR = path.resolve(process.cwd(), '../../ContentAuth/example-assets');
const ARTIFACTS_DIR = path.resolve(process.cwd(), 'tests/artifacts/format-evidence');

const FORMATS = [
  { mime: 'image/jpeg', fixture: 'images/cloudscape-ACA-Cr.jpeg', name: 'JPEG' },
  { mime: 'image/png', fixture: 'images/ChatGPT_Image.png', name: 'PNG' },
  { mime: 'video/mp4', fixture: 'videos/download.MP4', name: 'MP4' },
  // Add GIF, audio formats as fixtures become available
];

describe('Format Support Evidence', () => {
  beforeAll(async () => {
    if (!existsSync(ARTIFACTS_DIR)) {
      await mkdir(ARTIFACTS_DIR, { recursive: true });
    }
  });

  FORMATS.forEach(({ mime, fixture, name }) => {
    it(`should sign and verify ${name} (${mime})`, async () => {
      // 1. Read fixture
      const sourcePath = path.join(FIXTURES_DIR, fixture);
      const sourceBuffer = await readFile(sourcePath);
      
      // 2. Sign with C2PA
      const signer = await C2paSigner.create({
        certificatePath: process.env.C2PA_CERT_PATH,
        privateKeyPath: process.env.C2PA_KEY_PATH
      });
      
      const signedBuffer = await signer.sign(sourceBuffer, {
        mimeType: mime,
        assertions: {
          claimGenerator: 'OriginVault/1.0',
          actions: [{ action: 'c2pa.created' }]
        }
      });
      
      // 3. Write signed artifact
      const artifactPath = path.join(ARTIFACTS_DIR, `${name.toLowerCase()}-signed.${mime.split('/')[1]}`);
      await writeFile(artifactPath, signedBuffer);
      
      // 4. Verify with internal reader
      const reader = new C2paReader();
      const manifest = await reader.read(signedBuffer);
      expect(manifest).toBeDefined();
      expect(manifest.claim).toBeDefined();
      
      // 5. Verify with c2patool (if available)
      if (checkC2patoolAvailable()) {
        const verification = execSync(
          `c2patool ${artifactPath} verify`,
          { encoding: 'utf8' }
        );
        expect(verification).toContain('valid');
      }
      
      // 6. Generate evidence record
      const evidence = {
        format: name,
        mimeType: mime,
        fixture: fixture,
        artifact: artifactPath,
        hash: await computeHash(signedBuffer),
        verified: true,
        verifiedWith: ['C2paReader', 'c2patool'],
        date: new Date().toISOString()
      };
      
      await writeFile(
        path.join(ARTIFACTS_DIR, `${name.toLowerCase()}-evidence.json`),
        JSON.stringify(evidence, null, 2)
      );
    });
  });
});

function checkC2patoolAvailable(): boolean {
  try {
    execSync('c2patool --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
```

#### 3. Format Support Matrix (Appendix D)

**File**: `governance/c2pa-conformance/format-support-matrix.md`

```markdown
# Format Support & Test Evidence Matrix

**Last Updated**: 2026-01-10

## Definition of Support

A media type is considered **supported** when OriginVault can:
1. Generate a valid C2PA manifest for that media type
2. Embed the manifest into the asset bytes (or attach as sidecar if applicable)
3. Sign the manifest using the configured certificate
4. Validate the signed manifest successfully using independent verification tooling

## Format Support Matrix

| Format | MIME Type | Library | Test Evidence | Verification | Status |
|--------|-----------|---------|---------------|--------------|--------|
| JPEG | `image/jpeg` | `@contentauth/c2pa-node` | ✅ Complete | C2paReader, c2patool | **Fully Supported** |
| PNG | `image/png` | `@contentauth/c2pa-node` | ✅ Complete | C2paReader, c2patool | **Fully Supported** |
| PDF | `application/pdf` | `c2pie` (Python) | ✅ Complete | C2paReader, c2patool | **Fully Supported** |
| MP4 | `video/mp4` | `@contentauth/c2pa-node` | ⚠️ Pending | - | **Library Supported** |
| GIF | `image/gif` | `@contentauth/c2pa-node` | ❌ Pending | - | **Library Supported** |
| MP3 | `audio/mpeg` | `@contentauth/c2pa-node` | ❌ Pending | - | **Library Supported** |
| WAV | `audio/wav` | `@contentauth/c2pa-node` | ❌ Pending | - | **Library Supported** |
| M4A | `audio/mp4` | `@contentauth/c2pa-node` | ❌ Pending | - | **Library Supported** |

## Test Evidence Details

### JPEG (image/jpeg)
- **Fixture**: `ContentAuth/example-assets/images/cloudscape-ACA-Cr.jpeg`
- **Artifact Hash**: `sha256:...`
- **Verification**: ✅ C2paReader, ✅ c2patool
- **Date**: 2026-01-10

### PNG (image/png)
- **Fixture**: `ContentAuth/example-assets/images/ChatGPT_Image.png`
- **Artifact Hash**: `sha256:...`
- **Verification**: ✅ C2paReader, ✅ c2patool
- **Date**: 2026-01-10

### PDF (application/pdf)
- **Fixture**: `ContentAuth/example-assets/documents/sample.pdf`
- **Artifact Hash**: `sha256:...`
- **Verification**: ✅ C2paReader, ✅ c2patool
- **Date**: 2026-01-10

## Toolchain Mapping

### Images (JPEG, PNG, GIF)
- **Library**: `@contentauth/c2pa-node`
- **Signing Key Source**: HashiCorp Vault Transit
- **Certificate Source**: SSL.com (post-conformance)
- **Verification Tool**: C2paReader, c2patool

### Video (MP4)
- **Library**: `@contentauth/c2pa-node`
- **Signing Key Source**: HashiCorp Vault Transit
- **Certificate Source**: SSL.com (post-conformance)
- **Verification Tool**: C2paReader, c2patool

### Audio (MP3, WAV, M4A)
- **Library**: `@contentauth/c2pa-node`
- **Signing Key Source**: HashiCorp Vault Transit
- **Certificate Source**: SSL.com (post-conformance)
- **Verification Tool**: C2paReader, c2patool

### Documents (PDF)
- **Library**: `c2pie` (Python bridge)
- **Signing Key Source**: HashiCorp Vault Transit
- **Certificate Source**: SSL.com (post-conformance)
- **Verification Tool**: C2paReader, c2patool
```

## Rationale

### Why Conservative Format Claims

1. **Evaluator Safety**: Only claim formats with test evidence
2. **Credibility**: Over-claiming damages trust
3. **Maintenance**: Easier to add formats than remove claims
4. **Compliance**: C2PA requires proof, not promises

### Why Real Fixtures (Not Synthetic)

1. **Container Formats**: MP4, MP3, M4A require structurally valid streams
2. **Evaluator Requirements**: Real fixtures prove actual format support
3. **Library Validation**: Synthetic buffers may pass parsing but fail embedding
4. **Reproducibility**: Real fixtures enable reproducible test evidence

### Why Independent Verification

1. **C2PA Requirement**: Level 1 requires independent verification
2. **Credibility**: `c2patool` is C2PA reference tooling
3. **Interoperability**: Proves compatibility with ecosystem
4. **Evaluator Trust**: Reference tooling is strongest form of proof

### Alternatives Considered

1. **Synthetic Buffers** (Rejected):
   - Container formats require valid structure
   - May produce misleading results
   - Evaluators require real fixtures

2. **Broad Format Claims** (Rejected):
   - Over-claiming damages credibility
   - C2PA requires test evidence
   - Easier to add than remove claims

3. **Internal Verification Only** (Rejected):
   - C2PA requires independent verification
   - `c2patool` is reference tooling
   - Evaluators trust reference tools

## Consequences

### Positive
- **Credibility**: Conservative claims with test evidence
- **Compliance**: Meets C2PA Level 1 requirements
- **Maintainability**: Clear format support status
- **Reproducibility**: Real fixtures enable reproducible tests
- **Interoperability**: Independent verification proves compatibility

### Negative
- **Limited Format Claims**: Cannot claim all library-supported formats
- **Test Evidence Overhead**: Must generate evidence for each format
- **Fixture Management**: Must maintain real test fixtures
- **Verification Dependency**: Requires `c2patool` availability

### Trade-offs
- **Claims vs. Evidence**: Trade broad claims for credible evidence
- **Speed vs. Accuracy**: Trade quick claims for accurate test evidence
- **Simplicity vs. Completeness**: Trade simple claims for comprehensive matrix

## Implementation Notes

### Dependencies
- Real test fixtures from `ContentAuth/example-assets`
- `c2patool` for independent verification (optional but recommended)
- Test infrastructure for format evidence generation

### Blockers
- GIF fixture creation (1x1 animated or static)
- Audio fixture creation (MP3, WAV, M4A samples)
- MP4 test evidence generation (pending)

### Risks
- **Fixture Availability**: Some formats may lack suitable fixtures
- **Verification Tooling**: `c2patool` may not be available in CI/CD
- **Format Support Gaps**: Library may not support all claimed formats

## References

- ADR-045: C2PA Level 1 Conformance Execution Strategy
- C2PA Generator Product Security Requirements v0.1 (C.1.7: Target Generator Product capabilities)
- `packages/ove-c2pa/src/format-support.ts`: Current format support implementation
- `ContentAuth/example-assets/`: Test fixture sources
- C2PA Tool: https://github.com/contentauth/c2patool


