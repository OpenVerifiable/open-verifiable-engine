# Integration Test Plan - Real Dependencies

**Goal**: Add meaningful integration tests that use real dependencies (no mocks) to ensure production readiness.

## Philosophy

- ✅ **Real dependencies**: Use actual Postgres, S3, Studio API when available
- ✅ **Graceful degradation**: Skip tests if services unavailable (with clear warnings)
- ✅ **Test real flows**: End-to-end user journeys, not just unit logic
- ✅ **Production confidence**: If tests pass, code works in production

## Priority Test Areas

### 1. Engine Ingestion Flow (CRITICAL)
**File**: `packages/ove-engine-core/src/__tests__/engine.integration.test.ts`

**What to test**:
- Real file ingestion with actual SHA-256 hashing
- Real pHash calculation for images
- Real C2PA manifest detection
- Real VC creation and signing (LocalSigner with real keys)
- Real database storage
- Real S3 storage
- DID resolution and validation

**Dependencies**: Postgres, S3, real test files

### 2. Studio API Integration (CRITICAL)
**File**: `packages/ove-vc/src/__tests__/studio-signer.integration.test.ts`

**What to test**:
- Real Studio API calls (when Studio available)
- Real VC issuance with cheqd DIDs
- Real error handling (invalid DIDs, network errors)
- DID validation (did:cheqd only)
- Subject DID validation

**Dependencies**: Studio API (optional, skips if unavailable)

### 3. DID Resolution & Validation (HIGH)
**File**: `packages/ove-storage/src/__tests__/did-resolution.integration.test.ts`

**What to test**:
- Real DID resolution via universal resolver
- did:key generation and validation
- did:cheqd resolution
- Error handling for invalid DIDs
- DID document parsing

**Dependencies**: Universal resolver (optional)

### 4. Complete Upload Flow (HIGH)
**File**: `apps/server-cloud/src/__tests__/upload-flow.integration.test.ts`

**What to test**:
- Real HTTP upload endpoint
- Real file processing
- Real VC issuance
- Real database storage
- Real S3 storage
- Real verification endpoint

**Dependencies**: Fastify server, Postgres, S3

### 5. DIDComm Flow (MEDIUM)
**File**: `apps/server-cloud/src/__tests__/didcomm-flow.integration.test.ts`

**What to test**:
- Real DIDComm message packing/unpacking
- Real relationship establishment
- Real credential issuance via DIDComm
- Real message encryption/decryption

**Dependencies**: Postgres, Credo agent

## Implementation Strategy

### Test Utilities

Create shared test utilities for:
- Database setup/teardown
- S3 setup/teardown
- Test file generation
- Service availability checks

### Test Structure

```typescript
describe('Integration Tests', () => {
  let db: PostgresAdapter;
  let s3: S3Adapter;
  let engine: Engine;
  
  beforeAll(async () => {
    // Setup real services
    db = await setupTestDatabase();
    s3 = await setupTestS3();
    engine = new Engine(s3, db, { issuerDid: 'did:cheqd:testnet:...' });
  });
  
  afterAll(async () => {
    // Cleanup
    await cleanupTestDatabase();
    await cleanupTestS3();
  });
  
  it('should ingest real file and create VC', async () => {
    // Use real file, real hashing, real VC creation
  });
});
```

## Next Steps

1. Create test utilities for real service setup
2. Implement Engine integration tests
3. Implement Studio API integration tests
4. Implement upload flow integration tests
5. Add CI/CD configuration for integration tests


