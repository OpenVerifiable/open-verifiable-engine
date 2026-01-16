# Open Verifiable Engine - Testing Guide

Comprehensive guide to testing the Open Verifiable Engine for C2PA conformance, security, and production readiness.

## Quick Start

```bash
# Run all tests
cd packages/ove-c2pa
pnpm test

# Run with coverage
pnpm test:coverage

# Run security tests only
pnpm test:security

# Run key rotation tests
pnpm test:rotation

# Run integration tests
pnpm test:integration
```

## Test Structure

```
packages/ove-c2pa/src/
├── __tests__/                          # Integration & E2E tests
│   ├── sign-and-verify.test.ts         # End-to-end signing/verification
│   ├── sign-and-read.test.ts           # Sign and extract manifest data
│   ├── reader.test.ts                  # C2PA manifest reading
│   ├── signer.test.ts                  # Signing operations
│   ├── credential-verification.test.ts # Real C2PA credential validation
│   ├── invalid-credential.test.ts      # Invalid credential detection
│   ├── ingredient-chain.test.ts        # Provenance chain validation
│   ├── manifest-structure.test.ts      # Manifest format validation
│   ├── signer-security.test.ts         # Encrypted key loading, Vault integration
│   ├── integration-security.test.ts    # Full security infrastructure testing
│   └── attack-validation.test.ts       # Security attack validation (core fixtures)
│
└── security/
    ├── __tests__/                      # Security unit tests
    │   ├── key-rotation.test.ts        # Key rotation (36 tests) ⭐ NEW
    │   ├── key-storage.test.ts         # Key encryption/decryption (15 tests)
    │   └── vault-storage.test.ts       # HashiCorp Vault integration (12 tests)
    │
    └── test-helpers.ts                 # Test utilities and mocks
```

## Test Categories

### 1. Unit Tests (Vitest)

**Purpose:** Fast, isolated tests for individual components

**Run:**
```bash
pnpm test
```

**Coverage:** 97.82% (security modules), Target: 85%+ ✅

**Key Test Files:**
- `signer.test.ts` - Core signing operations
- `reader.test.ts` - Manifest reading
- `key-storage.test.ts` - Encryption/decryption
- `vault-storage.test.ts` - Vault integration

### 2. Security Tests (O.2 Conformance)

**Purpose:** Verify C2PA security requirements

**Run:**
```bash
pnpm test:security
```

**Test Breakdown:**
- **Key Rotation:** 36 tests
  - Certificate expiry checking
  - Vault-based rotation (zero downtime)
  - File-based rotation
  - Emergency rotation
  - Backup and rollback
  - Audit logging
  - Key versioning
  - C2PA O.2 compliance

- **Key Storage:** 15 tests
  - AES-256-GCM encryption
  - Scrypt key derivation
  - Encrypted file format
  - Password validation

- **Vault Storage:** 12 tests
  - Vault connection
  - Key retrieval
  - Key storage
  - Error handling

**Total:** 63 security tests ✅

### 3. Integration Tests

**Purpose:** Test component interactions end-to-end

**Run:**
```bash
pnpm test:integration
```

**Test Files:**
- `integration-security.test.ts` - Security infrastructure integration
- `sign-and-verify.test.ts` - Full signing/verification flow
- `ingredient-chain.test.ts` - Provenance chain validation

### 4. Key Rotation Tests

**Purpose:** Comprehensive testing of key rotation feature (C2PA O.2 requirement)

**Run:**
```bash
pnpm test:rotation
```

**Coverage:**
- ✅ Certificate expiry detection
- ✅ Vault-based rotation (zero downtime)
- ✅ File-based rotation
- ✅ Emergency rotation procedures
- ✅ Backup and rollback scenarios
- ✅ Error handling
- ✅ Audit logging
- ✅ Key versioning
- ✅ C2PA O.2 compliance verification

**Test Count:** 36 tests, all passing ✅

### 5. Credential Verification Tests

**Purpose:** Validate real C2PA credentials from Adobe and other generators

**Test Files:**
- `credential-verification.test.ts` - Real credential validation
- `invalid-credential.test.ts` - Invalid credential detection
- `manifest-structure.test.ts` - Manifest format validation

**Test Images:**
- `verified-cred-not-watermarked.png`
- `unverfied-cred-not-watermarked.jpg`
- `invalid-cred.png`
- `cred-chain-2-valid-1watermarked-1st-ai-generated.png`
- `cred-chain-3-valid-watermarked-1st-invalid.png`

## Test Configuration

### Vitest Config

```typescript
// packages/ove-c2pa/vitest.config.ts
{
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'src/**/__tests__/**/*.{ts,tsx}'],
    coverage: {
      thresholds: {
        statements: 80,
        branches: 75,
        functions: 80,
        lines: 80
      }
    }
  }
}
```

### Coverage Thresholds

- **Statements:** 80%
- **Branches:** 75%
- **Functions:** 80%
- **Lines:** 80%

**Current Status:** ✅ All thresholds met

## Production API Testing

### Comprehensive Integration Test

Test the live production API with real credentials:

```bash
# Test against production API
./test-all-credentials.sh

# Test against local API
API_URL="http://localhost:3000" ./test-all-credentials.sh
```

**What it tests:**
- Original credential validation
- Signing with trust history preservation
- Post-signing validation
- Trust history integrity
- Claims preservation

**Test Images:**
- `verified-cred-not-watermarked.png`
- `unverfied-cred-not-watermarked.jpg`
- `invalid-cred.png`
- `cred-chain-2-valid-1watermarked-1st-ai-generated.png`
- `cred-chain-3-valid-watermarked-1st-invalid.png`

**Results:** Saved to `/tmp/c2pa-test-results/` for analysis

## Security Attack Testing

### Overview

The engine includes integrated security attack testing using the `c2pa-attacks` tool. This tests the engine's ability to safely handle malicious C2PA manifests without crashing or leaking information.

**Two Testing Approaches:**

1. **Fast Path (Core Fixtures)**: Vitest tests against committed attack fixtures
   - No Rust toolchain required
   - Runs as part of regular test suite
   - Command: `pnpm test:attacks:unit`

2. **Full Path (Generate + Test)**: Generate attack files and validate
   - Requires `c2pa-attacks` binary
   - Generates fresh attack files on-demand
   - Command: `pnpm test:attacks`

### Running Attack Tests

**Core Fixture Tests (Fast, No Binary Required):**

```bash
# Run from root
pnpm test:attacks:unit

# Or from package
cd packages/ove-c2pa
pnpm test:attacks:unit
```

These tests validate that the engine safely handles malicious input from committed fixtures in `tests/fixtures/attacks/core/`.

**Full Attack Suite (Requires c2pa-attacks Binary):**

```bash
# Prerequisite: Install c2pa-attacks
cargo install --git https://github.com/contentauth/c2pa-rs --rev 2a8881ae5c4022bd98793cac7058a1bcd68e7039 c2pa-attacks

# Run full suite
pnpm test:attacks
```

This generates attack files and validates them against the engine.

### Attack Vectors Tested

- **XSS (Cross-site scripting)**: Script injection in manifest fields
- **SQL injection**: SQL command injection attempts
- **Buffer overflow**: 10,000+ character inputs
- **UI rendering**: Newline and control character attacks
- **Special characters**: Unicode and special character handling

### Configuration

Attack test configuration is in `scripts/attacks/attacks.config.json`:

- **c2paAttacks**: Repository and pinned commit hash
- **testCases**: List of attack scenarios to test
- **formats**: Image formats to test (JPEG, PNG)
- **apiUrl**: API endpoint for validation (default: http://localhost:3000)

### Generating Core Fixtures

To generate new core fixtures for committing:

```bash
# Requires c2pa-attacks binary
pnpm tsx scripts/attacks/generate-core-fixtures.ts
```

This generates canonical attack files in `tests/fixtures/attacks/core/` that can be committed to the repository.

### CI Integration

Attack tests run in CI:

- **On PRs with `security` label**: Full attack suite
- **Weekly schedule**: Comprehensive attack testing
- **Manual trigger**: Via workflow_dispatch

See `.github/workflows/attacks.yml` for details.

### Legacy Manual Testing

For manual testing with c2pa-attacks directly:

```bash
cd /home/luke-nispel/apps/ContentAuth/c2pa-attacks

# Generate XSS attack
c2pa-attacks ./sample/C.jpg \
  -m ./sample/test.json \
  -t title \
  -a ./attacks/xss.attack \
  -o ./sample_out/C_mod2.jpg -f

# Test against your API
curl -F "file=@sample_out/C_mod2.jpg" \
  http://localhost:3000/v1/validate
```

## Manual Testing Flow

### Quick Validation

```bash
# 1. Start server
C2PA_KEY_PASSWORD=c2pa-test-password npm run ove server

# 2. Test signing
curl -F "file=@examples/no-cred.png" \
  http://localhost:3000/v1/sign \
  -o /tmp/signed.png

# 3. Validate signed image
curl -F "file=@/tmp/signed.png" \
  http://localhost:3000/v1/validate | jq .

# 4. Check trust history
curl -F "file=@examples/cred-chain-2-valid-1watermarked-1st-ai-generated.png" \
  http://localhost:3000/v1/validate | jq '.summary.history'
```

## Test Scripts Reference

### Package Scripts

```json
{
  "test": "vitest run",
  "test:coverage": "vitest run && vitest run --coverage",
  "test:rotation": "vitest run src/security/__tests__/key-rotation.test.ts",
  "test:security": "vitest run src/security/__tests__/",
  "test:integration": "vitest run src/__tests__/integration-security.test.ts",
  "test:e2e": "vitest run src/__tests__/end-to-end-signing.test.ts"
}
```

## CI/CD Testing

### GitHub Actions

**Workflow:** `.github/workflows/test.yml`

**Runs on:**
- Push to `main`/`develop`
- Pull requests

**Test Steps:**
1. Build packages
2. Run key rotation tests
3. Run all security tests
4. Run integration tests
5. Generate coverage report
6. Upload to Codecov
7. Check coverage thresholds (≥80%)

**View Results:** GitHub Actions tab

## C2PA Conformance Testing

### Level 1 Requirements

**O.1 - O.6 Security Objectives:**
- ✅ O.1: Generator function (signing)
- ✅ O.2: Key rotation capability (36 tests)
- ✅ O.3: Validation properties
- ✅ O.4: Certificate handling
- ✅ O.5: Key encryption (97.82% coverage)
- ✅ O.6: Secure storage

**Test Evidence:**
- Key rotation tests: `src/security/__tests__/key-rotation.test.ts`
- Security tests: `src/security/__tests__/`
- Integration tests: `src/__tests__/integration-security.test.ts`

## Recommended Testing Workflow

### For Development

```bash
# 1. Unit tests (fast, run frequently)
pnpm test

# 2. Security tests (run before commits)
pnpm test:security

# 3. Key rotation tests (after security changes)
pnpm test:rotation

# 4. Integration tests (run before PR)
pnpm test:integration
```

### For Production Deployment

```bash
# 1. Full test suite with coverage
pnpm test:coverage

# 2. Production API test
./test-all-credentials.sh

# 3. Security vulnerability scan
cd ../c2pa-attacks
# Generate and test attack files

# 4. Docker testing
docker compose up -d
# Run tests against containerized version
```

### For C2PA Conformance Submission

```bash
# 1. Run complete test suite
pnpm test:coverage

# 2. Verify all security tests pass
pnpm test:security

# 3. Verify key rotation tests pass
pnpm test:rotation

# 4. Collect test evidence
# Tests are in src/security/__tests__/ and src/__tests__/
```

## Test Results Summary

### Current Status

| Test Suite | Tests | Status | Coverage |
|------------|-------|--------|----------|
| Key Rotation | 36 | ✅ Pass | 100% |
| Key Storage | 15 | ✅ Pass | 97.82% |
| Vault Storage | 12 | ✅ Pass | 95% |
| Integration | 10+ | ✅ Pass | 85%+ |
| **Total Security** | **63** | **✅ Pass** | **97.82%** |

### Test Execution Time

- Unit tests: < 1 second
- Security tests: < 1 second
- Integration tests: < 2 seconds
- Full suite: < 5 seconds

## Troubleshooting

### Tests Failing?

```bash
# Run with verbose output
pnpm test:rotation --reporter=verbose

# Run specific test
pnpm test:rotation -t "should detect expired certificate"

# Debug mode
pnpm test:rotation --inspect-brk
```

### Coverage Not Meeting Threshold?

```bash
# Check what's not covered
pnpm test:coverage

# View HTML report
open packages/ove-c2pa/coverage/index.html
```

### Missing Test Certificates?

```bash
# Provision test certificates
npm run conformance:provision-cert -- --api-key=$SSL_COM_API_KEY
```

## Key Testing Insights

1. **Multi-layered approach:** Unit → Integration → Security → Production
2. **Real credentials:** Tests validate actual Adobe/C2PA signed content
3. **Security-first:** 97.82% coverage on security modules
4. **Attack testing:** Use `c2pa-attacks` tool to generate malicious manifests
5. **Conformance:** 63 tests specifically target C2PA Level 1 requirements
6. **Key rotation:** 36 comprehensive tests for O.2 compliance

## Related Documentation

- **[KEY_ROTATION_GUIDE.md](./KEY_ROTATION_GUIDE.md)** - Key rotation procedures and testing
- **[KEY_ROTATION_USAGE.md](./KEY_ROTATION_USAGE.md)** - CLI usage for key rotation
- **[DOCKER_SETUP.md](./DOCKER_SETUP.md)** - Docker testing setup
- **[PRODUCTION_SETUP.md](./PRODUCTION_SETUP.md)** - Production testing checklist

## Success Metrics

✅ **97.82%** security test coverage  
✅ **63** security tests passing  
✅ **36** key rotation tests passing  
✅ **< 1 second** test execution time  
✅ **80%+** coverage thresholds met  
✅ **C2PA O.2** compliance verified  

**Status:** PRODUCTION READY 🚀

