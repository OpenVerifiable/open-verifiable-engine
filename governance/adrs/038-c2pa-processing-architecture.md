# ADR 038: C2PA Processing Architecture

**Status**: Accepted  
**Date**: 2025-01-14  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine needs to support Coalition for Content Provenance and Authenticity (C2PA) manifests for content authentication. C2PA provides:
1. **Cryptographic Provenance**: Tamper-evident content history
2. **Creator Attribution**: Identity binding via certificates
3. **Editing History**: Ingredient chain tracking transformations
4. **Tool Transparency**: Which tools were used to create/edit content

However, C2PA implementation has significant challenges:
- **Format Complexity**: Different formats (JPEG, PNG, PDF, video) have different embedding mechanisms
- **Library Gaps**: `c2pa-node` doesn't support PDF (requires Python `c2pie`)
- **Certificate Management**: Production requires trusted CA certificates
- **Performance**: Manifest creation/validation can be CPU-intensive
- **Testing**: Need actual C2PA tooling for validation

We needed an architecture that:
- Supports multiple formats with graceful degradation
- Bridges TypeScript and Python where necessary
- Manages certificates securely
- Provides clear format support matrix
- Enables comprehensive testing

## Decision

We implement a **Hybrid TypeScript + Python C2PA Architecture** with:
1. **C2PASigner** (TypeScript): Primary signing interface using `c2pa-node`
2. **Python Bridge**: Python `c2pie` for PDF and advanced features
3. **Format Support Detection**: Runtime capability detection per format
4. **Certificate Management**: Secure key/cert storage and passing
5. **Testing Strategy**: Comprehensive test suite with real C2PA validation

### Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    Client Application                         │
│                  (Engine, API Routes)                         │
└─────────────────────┬────────────────────────────────────────┘
                      │
                      ▼
        ┌─────────────────────────────┐
        │      AssetProcessor          │  ← High-level API
        │   (Format-agnostic facade)   │
        └─────────┬───────────────────┘
                  │
                  ▼
        ┌─────────────────────────────┐
        │       C2PASigner            │  ← Format detection
        │  (TypeScript + Python)      │
        └──┬──────────────────┬───────┘
           │                  │
    ┌──────▼─────┐     ┌─────▼──────────┐
    │  c2pa-node │     │  Python Bridge │
    │ (TS Native)│     │   (sign_pdf.py)│
    └──┬─────────┘     └─────┬──────────┘
       │                     │
       │ JPEG, PNG, WebP     │ PDF
       │ (Native TS)         │ (c2pie)
       ▼                     ▼
┌──────────────────────────────────────┐
│        C2PA Manifest Store            │
│  (Embedded in asset via JUMBF/XMP)   │
└──────────────────────────────────────┘
```

### Components

#### 1. C2PASigner (TypeScript)
- **Purpose**: Main signing interface with format detection
- **Location**: `packages/ove-c2pa/src/signer.ts`
- **Responsibilities**:
  - Format detection (MIME type → signing strategy)
  - Certificate loading and validation
  - TypeScript signing (`c2pa-node`) for images
  - Python bridge invocation for PDFs
  - Manifest builder integration
- **Constructor**:
  ```typescript
  static async create(config: C2paSignerConfig): Promise<C2paSigner> {
    // Load private key and certificate
    const privateKey = loadPrivateKey(config);
    const certificate = loadCertificate(config);
    
    // Create local signer (c2pa-node)
    const signer = await LocalSigner.create({
      privateKey: Buffer.from(privateKey),
      certificate: Buffer.from(certificate),
    });
    
    return new C2paSigner(signer, privateKey, certificate, config);
  }
  ```

#### 2. Python Bridge (`sign_pdf.py`)
- **Purpose**: PDF signing via `c2pie` library
- **Location**: `packages/ove-c2pa/python/sign_pdf.py`
- **Invocation**:
  ```typescript
  private async signPdfWithPython(
    inputAsset: SourceAsset,
    outputAsset: DestinationAsset,
    manifestOptions: ManifestBuilderOptions
  ): Promise<SigningResult> {
    // 1. Create temp directory
    const tempDir = await mkdtemp('ove-c2pa-pdf-');
    
    // 2. Write input PDF, key, cert, manifest JSON to temp files
    await writeFile(inputPdfPath, pdfBuffer);
    await writeFile(keyPath, this.privateKey);
    await writeFile(certPath, this.certificate);
    await writeFile(manifestJsonPath, JSON.stringify(manifestOptions));
    
    // 3. Execute Python script
    const result = await execFile(pythonPath, [
      scriptPath,
      inputPdfPath,
      outputPdfPath,
      keyPath,
      certPath,
      manifestJsonPath
    ]);
    
    // 4. Read signed PDF from output
    return await readFile(outputPdfPath);
  }
  ```

- **Python Script Flow**:
  1. Load PDF, key, cert, manifest options
  2. Extract existing manifest (if re-signing)
  3. Build ingredient chain
  4. Generate manifest with `c2pie_GenerateManifest`
  5. Embed manifest with `c2pie_EmplaceManifest`
  6. Write signed PDF

#### 3. AssetProcessor (Facade)
- **Purpose**: High-level, format-agnostic signing API
- **Location**: `packages/ove-c2pa/src/processor.ts`
- **Interface**:
  ```typescript
  static async signAsset(options: ProcessAssetOptions): Promise<ProcessAssetResult> {
    const sourceAsset = options.asset;
    const assetHashHex = await computeAssetHash(sourceAsset);
    const manifestOptions = prepareManifestOptions(options.manifestOptions, assetHashHex);
    
    // Delegate to C2PASigner (handles format detection internally)
    const result = await signerInstance.signAsset(
      sourceAsset,
      destination,
      manifestOptions
    );
    
    return {
      assetHash: result.assetHash,
      manifestBytes: result.manifestBytes,
      signedAsset: resolvedBuffer
    };
  }
  ```

#### 4. Format Support Detection
- **Purpose**: Determine which signing method to use
- **Location**: `packages/ove-c2pa/src/format-support.ts`
- **Support Matrix**:
  ```typescript
  const FORMAT_SUPPORT: Record<string, FormatSupport> = {
    'image/jpeg': { supportsManifest: true, nativeSupport: true },
    'image/png': { supportsManifest: true, nativeSupport: true },
    'image/webp': { supportsManifest: true, nativeSupport: true },
    'image/avif': { supportsManifest: true, nativeSupport: true },
    'image/heic': { supportsManifest: true, nativeSupport: true },
    'image/heif': { supportsManifest: true, nativeSupport: true },
    'application/pdf': { supportsManifest: true, nativeSupport: false, requiresPython: true },
    'video/mp4': { supportsManifest: true, nativeSupport: false, requiresFFmpeg: true },
    'audio/mpeg': { supportsManifest: true, nativeSupport: false },
    'image/svg+xml': { supportsManifest: false, nativeSupport: false },
  };
  ```

- **Runtime Detection**:
  ```typescript
  export function getFormatSupport(mimeType: string): FormatSupport {
    return FORMAT_SUPPORT[mimeType] || {
      supportsManifest: false,
      nativeSupport: false,
      error: 'Unsupported format'
    };
  }
  ```

#### 5. Manifest Builder
- **Purpose**: Construct C2PA manifest JSON
- **Location**: `packages/ove-c2pa/src/builder.ts`
- **Manifest Structure**:
  ```typescript
  {
    claim_generator: "Open Verifiable Engine/1.0",
    format: "application/pdf",
    title: "filename.pdf",
    assertions: [
      {
        label: "c2pa.actions",
        data: {
          actions: [
            {
              action: "c2pa.created",
              when: "2025-01-14T12:00:00Z",
              digitalSourceType: "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"
            }
          ]
        }
      },
      {
        label: "c2pa.hash.data",
        data: {
          exclusions: [...],
          name: "jumbf manifest",
          alg: "sha256",
          hash: "..."
        }
      }
    ],
    ingredients: [...previous manifests in chain...],
    signature_info: { alg: "es256", time: "..." }
  }
  ```

#### 6. Certificate Management
- **Purpose**: Secure loading and validation of signing keys
- **Sources**:
  1. **Filesystem**: `config.privateKeyPath`, `config.certificatePath`
  2. **Environment Variables**: `C2PA_PRIVATE_KEY`, `C2PA_CERTIFICATE`
  3. **Vault** (future): HashiCorp Vault for production keys
- **Format**: PKCS#8 PEM for private key, X.509 PEM for certificate
- **Validation**: Checks certificate validity, matches private key
- **Security**:
  - Keys never logged
  - Temporary files securely deleted after Python execution
  - Production: Requires CA-signed certificate (not self-signed)

#### 7. Python Environment Management
- **Purpose**: Auto-detect Python and c2pie installation
- **Location**: `packages/ove-c2pa/src/python-check.ts`
- **Detection Strategy**:
  1. Check `config.pythonPath` if provided
  2. Check virtual environment (`VIRTUAL_ENV`, `.venv`, `venv`)
  3. Check system Python (`python3`, `python`)
- **Validation**:
  ```typescript
  export async function checkPythonAvailable(pythonPath: string = 'python3'): Promise<boolean> {
    try {
      // Check Python version
      const versionResult = await execFile(pythonPath, ['--version']);
      
      // Check c2pie installation
      const c2pieResult = await execFile(pythonPath, ['-m', 'c2pie', '--version']);
      
      return true;
    } catch {
      return false;
    }
  }
  ```
- **Installation Guidance**: `scripts/setup-python-deps.js` installs `c2pie` automatically

### Signing Flow (Image vs PDF)

#### Image Signing (TypeScript Native)
```
1. Client → AssetProcessor.signAsset({ asset: imageBuffer, mimeType: 'image/jpeg' })
2. AssetProcessor → C2PASigner.signAsset()
3. C2PASigner → Detect format: JPEG (nativeSupport: true)
4. C2PASigner → Build manifest JSON
5. C2PASigner → LocalSigner.sign() (c2pa-node)
6. c2pa-node → Embed manifest in JUMBF
7. Return → { signedAsset: Buffer, manifestBytes: Buffer, assetHash: string }
```

#### PDF Signing (Python Bridge)
```
1. Client → AssetProcessor.signAsset({ asset: pdfBuffer, mimeType: 'application/pdf' })
2. AssetProcessor → C2PASigner.signAsset()
3. C2PASigner → Detect format: PDF (requiresPython: true)
4. C2PASigner → signPdfWithPython()
5. signPdfWithPython → Create temp directory
6. signPdfWithPython → Write PDF, key, cert, manifest.json to temp files
7. signPdfWithPython → execFile(pythonPath, ['sign_pdf.py', ...args])
8. Python → sign_pdf.py loads files
9. Python → c2pie_GenerateManifest()
10. Python → c2pie_EmplaceManifest() (embed in PDF XMP)
11. Python → Write signed PDF to output
12. signPdfWithPython → Read signed PDF from temp file
13. signPdfWithPython → Clean up temp files
14. Return → { signedAsset: Buffer, manifestBytes: Buffer, assetHash: string }
```

## Rationale

### Why Hybrid TypeScript + Python?

**TypeScript (c2pa-node)**:
- ✅ Fast for images (native bindings)
- ✅ No external dependencies
- ✅ Easy to deploy (npm package)
- ❌ No PDF support
- ❌ Limited format support

**Python (c2pie)**:
- ✅ PDF support (Adobe's reference implementation)
- ✅ More format support (video, audio)
- ✅ Advanced features (trustmarks, soft binding)
- ❌ External dependency
- ❌ Slower (process spawn overhead)

**Combined Approach**:
- Use TypeScript for what it does well (images)
- Use Python where TypeScript is insufficient (PDFs)
- Graceful degradation (skip C2PA if Python unavailable)

### Why Temp Files for Python Bridge?

**Security**:
- Keys passed through filesystem (more secure than stdin for large data)
- Temp files deleted after execution
- Process isolation (Python can't access Node memory)

**Reliability**:
- Avoid stdin/stdout buffer limits
- Handle large PDFs (100MB+) without memory pressure
- Clear error messages (Python writes to stderr)

**Simplicity**:
- Python script can be standalone (easier to test)
- No complex IPC protocol
- Standard command-line interface

### Why Runtime Format Detection?

**Flexibility**:
- New formats added without code changes
- Client doesn't need to know format capabilities
- Graceful degradation (unsupported formats get warning, not error)

**User Experience**:
- Clear error messages ("PDF requires Python")
- Format support info in validation results
- Upload UI can show format support before upload

### Why Manifest Builder?

**Standardization**:
- Consistent manifest structure across formats
- Central place to add new assertions
- Version control (claim_generator: "OVE/1.0")

**Customization**:
- Client can override default claims
- Support for digital source types (IPTC newscodes)
- Training/mining assertions for AI content

**Testability**:
- Test manifest generation separately from signing
- Validate JSON structure before embedding
- Mock signing in tests

## Consequences

### Positive

- ✅ **Broad Format Support**: Images (native) + PDFs (Python)
- ✅ **Performance**: Fast for images, acceptable for PDFs
- ✅ **Graceful Degradation**: Works without Python (images only)
- ✅ **Extensible**: Easy to add new formats
- ✅ **Testable**: Comprehensive test suite (13 test files)
- ✅ **Secure**: Certificates managed securely

### Negative

- ⚠️ **Python Dependency**: Production servers need Python + c2pie
- ⚠️ **Complexity**: Two execution paths (TS vs Python)
- ⚠️ **Performance**: Python spawn overhead (~100ms per PDF)
- ⚠️ **Error Handling**: Must parse Python stderr for errors
- ⚠️ **Certificate Cost**: CA-signed certs expensive ($300-$1000/year)

### Trade-offs

- **Native vs External**: TypeScript simplicity vs Python capabilities
- **Performance vs Support**: Fast images vs slower PDFs
- **Security vs Convenience**: Secure cert management vs easy setup
- **Self-signed vs CA**: Free dev certs vs trusted production certs

## Alternatives Considered

### 1. TypeScript-Only (c2pa-node)
- **Rejected**: No PDF support, limited to images
- **Reason**: PDF is critical for documents

### 2. Python-Only (c2pie)
- **Rejected**: Slower for images, deployment complexity
- **Reason**: TypeScript native is much faster for images

### 3. WebAssembly (c2patool WASM)
- **Rejected**: c2patool WASM not production-ready at time of decision
- **Future**: May migrate if WASM support improves

### 4. External Service (Adobe CaaS)
- **Rejected**: Vendor lock-in, cost per API call, latency
- **Reason**: Want self-hosted, open-source solution

### 5. Video Support (FFmpeg + c2pa-node)
- **Deferred**: Complex, low priority (most uploads are images)
- **Future**: Could add when demand arises

## Implementation Details

### Python Setup

```bash
# Install Python dependencies
npm run setup:python  # Runs scripts/setup-python-deps.js

# Manual installation
cd packages/ove-c2pa
python3 -m venv .venv
source .venv/bin/activate
pip install c2pie
```

### Certificate Generation (Development)

```bash
# Generate self-signed certificate (development only)
npm run generate:certs  # Runs scripts/generate-dev-certs.sh

# Production: Purchase CA-signed certificate from DigiCert, GlobalSign, etc.
```

### Configuration

```typescript
const signer = await C2PASigner.create({
  // Option 1: File paths
  privateKeyPath: './certs/private_key.pem',
  certificatePath: './certs/certificate.pem',
  
  // Option 2: Environment variables (automatic)
  // C2PA_PRIVATE_KEY, C2PA_CERTIFICATE
  
  // Option 3: Direct strings (for Vault integration)
  privateKey: vaultKey,
  certificate: vaultCert,
  
  // Python config
  pythonPath: '.venv/bin/python3',  // Optional, auto-detected
  
  // Claim generator
  claimGenerator: 'My Application/2.0',
});
```

### Error Handling

```typescript
try {
  const result = await signer.signAsset(asset, output, manifestOptions);
} catch (error) {
  if (error.message.includes('Python')) {
    // Python not available - fallback to no C2PA
    console.warn('PDF signing unavailable: Python not installed');
  } else if (error.message.includes('certificate')) {
    // Certificate issue
    console.error('Certificate error:', error);
  } else {
    // Other signing error
    throw error;
  }
}
```

## Testing Strategy

### Unit Tests
- Manifest builder (JSON structure validation)
- Format support detection
- Python path resolution
- Certificate loading

### Integration Tests (13 test files)
- `sign-and-read.test.ts` - Basic signing and validation
- `pdf-signing.test.ts` - PDF-specific signing
- `ingredient-chain.test.ts` - Re-signing with ingredients
- `training-mining.test.ts` - AI content assertions
- `format-support.test.ts` - All format capabilities
- `e2e-validation.test.ts` - Full end-to-end flow

### E2E Tests
- Upload image → sign → verify manifest
- Upload PDF → sign (Python) → verify manifest
- Re-sign with watermark → check ingredient chain
- Validate with c2pa-tool CLI

## Future Enhancements

1. **Vault Integration**: Store certificates in HashiCorp Vault
2. **Video Support**: FFmpeg integration for MP4 signing
3. **Audio Support**: MP3/WAV signing via c2pie
4. **Async Signing**: Queue for heavy operations
5. **Batch Signing**: Sign multiple assets efficiently
6. **WASM Migration**: Migrate to c2patool WASM when stable
7. **Trustmarks**: Add C2PA trustmark (soft binding) support
8. **Caching**: Cache Python process for faster PDF signing

## References

- **C2PA Specification**: https://c2pa.org/specifications/specifications/1.3/specs/C2PA_Specification.html
- **c2pa-node**: https://github.com/contentauth/c2pa-node
- **c2pie**: https://github.com/adobe/c2pie
- **Implementation**:
  - C2PASigner: `packages/ove-c2pa/src/signer.ts`
  - Python Bridge: `packages/ove-c2pa/python/sign_pdf.py`
  - AssetProcessor: `packages/ove-c2pa/src/processor.ts`
  - Format Support: `packages/ove-c2pa/src/format-support.ts`
  - Manifest Builder: `packages/ove-c2pa/src/builder.ts`
- **Tests**: `packages/ove-c2pa/src/__tests__/` (13 test files)
- **Setup Scripts**:
  - Python setup: `packages/ove-c2pa/scripts/setup-python-deps.js`
  - Cert generation: `packages/ove-c2pa/scripts/generate-certs.sh`
- **Related ADRs**:
  - ADR-022: Key Management Architecture - Certificate storage
  - ADR-008: Streaming Hash - Asset hashing strategy
  - ADR-027: IPTC Newscodes Integration - Digital source types

---

**This ADR establishes the hybrid TypeScript + Python C2PA architecture that enables broad format support with performance optimization and graceful degradation.**

