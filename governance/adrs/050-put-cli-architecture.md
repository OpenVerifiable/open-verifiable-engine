# ADR 050: PUT CLI Architecture

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team, C2PA Conformance Team

## Context

PUT (Public Utility Tool) requires a CLI interface for C2PA signing, verification, and inspection operations. The CLI must provide:
1. **Deterministic Output**: Same inputs produce identical outputs
2. **Conformance-Grade Verification**: Outputs suitable for C2PA conformance submission
3. **Inspection Bundles**: Reproducible manifest extraction and verification transcripts
4. **Error Handling**: Clear exit codes and error messages
5. **Configuration Profiles**: Support for dev, test, and conformance profiles

C2PA Level 1 conformance requires:
- Reproducible signing operations
- Deterministic verification results
- Inspectable output bundles for evaluator review

## Decision

We will implement a **deterministic CLI architecture** for PUT with three primary commands: `sign`, `verify`, and `inspect`.

### 1. Command Structure

#### `ove-put sign`

**Purpose:** Sign an asset with a C2PA manifest

**Syntax:**
```bash
ove-put sign <input-file> [options]
```

**Required Options:**
- `--cert <path>`: Path to X.509 certificate (PEM format)
- `--key <path>`: Path to private key (PEM format) OR Vault path (e.g., `vault://transit/keys/c2pa-signing`)
- `--out <path>`: Output file path for signed asset

**Optional Options:**
- `--profile <name>`: Configuration profile (dev, test, conformance)
- `--assertions <json>`: Custom assertions JSON file
- `--manifest-label <string>`: Manifest label (default: "c2pa")
- `--timestamp <url>`: Timestamp authority URL (optional)
- `--sidecar`: Output manifest as sidecar file instead of embedding

**Example:**
```bash
ove-put sign image.jpg \
  --cert cert.pem \
  --key vault://transit/keys/c2pa-signing \
  --out image-signed.jpg \
  --profile conformance
```

**Output:**
- Signed asset file (or sidecar if `--sidecar` specified)
- Exit code: 0 on success, non-zero on error

#### `ove-put verify`

**Purpose:** Verify a signed asset and generate verification report

**Syntax:**
```bash
ove-put verify <signed-file> [options]
```

**Required Options:**
- `--out <path>`: Output path for verification report (JSON)

**Optional Options:**
- `--profile <name>`: Configuration profile
- `--trust-store <path>`: Path to trust store (certificate chain)
- `--detailed`: Include detailed verification transcript
- `--format <json|human>`: Output format (default: json)

**Example:**
```bash
ove-put verify image-signed.jpg \
  --out verification-report.json \
  --detailed \
  --profile conformance
```

**Output:**
- Verification report JSON file
- Exit code: 0 if valid, 1 if invalid, 2 if error

**Verification Report Schema:**
```json
{
  "valid": true,
  "validationState": "tampered" | "valid" | "invalid",
  "manifest": {
    "label": "c2pa",
    "claimGenerator": "OpenVerifiable PUT/1.0.0",
    "assertions": [...]
  },
  "signature": {
    "algorithm": "ES256",
    "certificate": {
      "issuer": "...",
      "subject": "...",
      "validFrom": "...",
      "validTo": "..."
    },
    "valid": true
  },
  "verificationTranscript": {
    "steps": [...],
    "warnings": [...],
    "errors": [...]
  },
  "toolVersions": {
    "put": "1.0.0",
    "c2pa": "...",
    "node": "..."
  }
}
```

#### `ove-put inspect`

**Purpose:** Extract manifest and generate inspection bundle for conformance submission

**Syntax:**
```bash
ove-put inspect <signed-file> [options]
```

**Required Options:**
- `--out <path>`: Output path for inspection bundle (ZIP file)

**Optional Options:**
- `--profile <name>`: Configuration profile
- `--include-raw`: Include raw manifest bytes
- `--include-normalized`: Include normalized manifest JSON

**Example:**
```bash
ove-put inspect image-signed.jpg \
  --out inspection-bundle.zip \
  --profile conformance
```

**Output:**
- ZIP file containing inspection bundle
- Exit code: 0 on success, non-zero on error

**Inspection Bundle Contents:**
```
inspection-bundle.zip
├── manifest.json              # Extracted C2PA manifest (JSON)
├── manifest-normalized.json    # Normalized manifest (canonical JSON)
├── verification-report.json    # Verification transcript
├── tool-versions.json          # Tool and library versions
├── config-hash.txt             # Configuration hash (for reproducibility)
└── README.txt                  # Bundle metadata and instructions
```

### 2. Deterministic Output Requirements

**Reproducibility:**
- Same input asset + same certificate + same key = identical signed output
- Same signed asset = identical verification report
- Same signed asset = identical inspection bundle

**Implementation:**
- Fixed manifest structure (no random UUIDs in manifest)
- Deterministic JSON serialization (sorted keys, no whitespace)
- Fixed timestamp handling (use provided timestamp or deterministic placeholder)
- Version-locked dependencies (exact versions in `package-lock.json`)

### 3. Configuration Profiles

**Profile Types:**

#### `dev` (Development)
- File-based keys allowed
- Relaxed validation
- Verbose logging
- Development certificates accepted

#### `test` (Testing)
- File-based or Vault keys
- Strict validation
- Test certificates accepted
- Deterministic output required

#### `conformance` (C2PA Conformance)
- Vault keys required (no file-based keys)
- Production certificates only
- Strictest validation
- Deterministic output required
- Full inspection bundle generation
- All conformance checks enabled

**Profile Configuration:**
```json
{
  "profiles": {
    "conformance": {
      "keyManagement": "vault",
      "certificateValidation": "strict",
      "deterministicOutput": true,
      "inspectionBundle": true,
      "vulnerabilityChecks": true
    },
    "test": {
      "keyManagement": "file|vault",
      "certificateValidation": "strict",
      "deterministicOutput": true,
      "inspectionBundle": true
    },
    "dev": {
      "keyManagement": "file",
      "certificateValidation": "relaxed",
      "deterministicOutput": false,
      "inspectionBundle": false
    }
  }
}
```

### 4. Error Handling and Exit Codes

**Exit Codes:**
- `0`: Success
- `1`: Verification failed (invalid signature, tampered manifest)
- `2`: Error (file not found, invalid arguments, key access failure)
- `3`: Configuration error (invalid profile, missing dependencies)

**Error Output:**
- Errors written to `stderr`
- JSON errors include error code, message, and context
- Human-readable errors for `--format human`

**Example Error Output:**
```json
{
  "error": {
    "code": "KEY_ACCESS_FAILED",
    "message": "Failed to access signing key from Vault",
    "details": {
      "vaultPath": "vault://transit/keys/c2pa-signing",
      "vaultError": "permission denied"
    }
  }
}
```

### 5. Inspection Bundle Schema

**Bundle Structure:**
```typescript
interface InspectionBundle {
  manifest: C2PAManifest;              // Extracted manifest
  manifestNormalized: object;          // Canonical JSON form
  verificationReport: VerificationReport;
  toolVersions: {
    put: string;
    c2pa: string;
    node: string;
    dependencies: Record<string, string>;
  };
  configHash: string;                  // SHA-256 of configuration
  metadata: {
    generatedAt: string;               // ISO 8601 timestamp
    inputFile: string;                 // Original file path
    inputHash: string;                 // SHA-256 of input
    outputHash: string;                // SHA-256 of signed output
  };
}
```

**Bundle Generation:**
- ZIP file with deterministic compression
- All JSON files use canonical JSON (sorted keys, no whitespace)
- README.txt includes bundle generation instructions
- Config hash enables reproducibility verification

### 6. Integration with OVE

**Dependencies:**
- `@ove/c2pa`: C2PA signing and reading
- `@ove/engine-core`: Asset processing utilities
- HashiCorp Vault client (for production key management)

**CLI Package Structure:**
```
packages/ove-put-cli/
├── src/
│   ├── commands/
│   │   ├── sign.ts
│   │   ├── verify.ts
│   │   └── inspect.ts
│   ├── config/
│   │   └── profiles.ts
│   ├── output/
│   │   ├── bundle-generator.ts
│   │   └── report-generator.ts
│   └── cli.ts                    # Main entry point
├── bin/
│   └── ove-put                  # CLI executable
└── package.json
```

## Rationale

### Why Deterministic Output

1. **Conformance Requirement**: C2PA evaluators need reproducible evidence
2. **Debugging**: Deterministic output enables easier troubleshooting
3. **Testing**: Reproducible outputs enable reliable test suites
4. **Auditability**: Same inputs produce same outputs, enabling verification

### Why Three Commands

1. **Separation of Concerns**: Sign, verify, and inspect are distinct operations
2. **CLI Simplicity**: Each command has clear, focused purpose
3. **Conformance Alignment**: Matches C2PA tooling patterns (`c2patool` has similar structure)
4. **Extensibility**: Easy to add new commands without breaking existing ones

### Why Configuration Profiles

1. **Environment Separation**: Dev, test, and production have different requirements
2. **Conformance Safety**: Conformance profile enforces strict requirements
3. **Developer Experience**: Dev profile allows faster iteration
4. **Operational Flexibility**: Different profiles for different deployment contexts

## Consequences

### Positive

- **Conformance-Grade Output**: Inspection bundles meet C2PA evaluator requirements
- **Deterministic Verification**: Reproducible results enable reliable testing
- **Clear CLI Interface**: Simple, focused commands with clear purposes
- **Profile-Based Configuration**: Flexible configuration for different environments
- **Integration Ready**: CLI can be integrated into CI/CD pipelines

### Negative

- **CLI Maintenance**: Additional package to maintain
- **Profile Complexity**: Multiple profiles add configuration complexity
- **Deterministic Constraints**: Some operations must be constrained for determinism

### Trade-offs

- **Simplicity vs. Flexibility**: Trading complex CLI for simple, focused commands
- **Speed vs. Determinism**: Trading fast operations for deterministic outputs

## Implementation Notes

### CLI Framework

**Recommendation:** Use `commander` or `yargs` for CLI argument parsing

**Example Structure:**
```typescript
import { Command } from 'commander';

const program = new Command();

program
  .name('ove-put')
  .description('OpenVerifiable PUT - C2PA Generator (Level 1)')
  .version('1.0.0');

program
  .command('sign')
  .description('Sign an asset with C2PA manifest')
  .argument('<input>', 'Input file path')
  .requiredOption('--cert <path>', 'Certificate path')
  .requiredOption('--key <path>', 'Private key path or Vault path')
  .requiredOption('--out <path>', 'Output file path')
  .option('--profile <name>', 'Configuration profile', 'conformance')
  .action(async (input, options) => {
    // Signing logic
  });

// Similar for verify and inspect commands
```

### Deterministic JSON Serialization

**Implementation:**
```typescript
import { stringify } from 'json-stable-stringify';

function deterministicJSON(obj: any): string {
  return stringify(obj, { space: 0 });
}
```

### Inspection Bundle Generation

**Implementation:**
```typescript
import archiver from 'archiver';
import { createWriteStream } from 'fs';

async function generateInspectionBundle(
  manifest: C2PAManifest,
  verificationReport: VerificationReport,
  outputPath: string
): Promise<void> {
  const archive = archiver('zip', { zlib: { level: 9 } });
  const stream = createWriteStream(outputPath);
  
  archive.pipe(stream);
  
  archive.append(deterministicJSON(manifest), { name: 'manifest.json' });
  archive.append(deterministicJSON(verificationReport), { name: 'verification-report.json' });
  // ... other files
  
  await archive.finalize();
}
```

## References

- ADR-045: C2PA Level 1 Conformance Execution Strategy
- ADR-046: Production Key Management with HashiCorp Vault
- ADR-048: Format Support Matrix & Test Evidence Strategy
- ADR-049: PUT as C2PA Conforming Product Definition
- C2PA Specification: Manifest structure and verification requirements
- `c2patool` reference implementation: Command structure patterns


