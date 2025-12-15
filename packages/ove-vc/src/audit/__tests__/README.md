# Credential Audit Service Tests

## Test Coverage

### Unit Tests (`credential-audit-service.test.ts`)

**Privacy-Preserving Hash Computation:**
- ✅ Hash excludes credentialSubject (PII)
- ✅ Hash includes credential ID, issuer, issuance date, type
- ✅ Same credential produces same hash

**Audit Log Storage:**
- ✅ Stores privacy-preserving record on Cheqd (no PII)
- ✅ Caches pointer in DB (not duplicate data)
- ✅ Supports optional metadata (only if explicitly requested)

**Verification:**
- ✅ Verifies credential against Cheqd audit log
- ✅ Uses cached pointer for fast lookup
- ✅ Rejects if hash mismatch
- ✅ Rejects if credential not found
- ✅ Invalidates expired cache (> 24 hours)

**Revocation:**
- ✅ Creates new revoked version on Cheqd
- ✅ Updates cache pointer to revoked status
- ✅ Throws if credential not found

**Collection ID:**
- ✅ Extracts collection ID from issuer DID
- ✅ Falls back to hashed DID if format unexpected

### Integration Tests (`credential-audit-cache.test.ts`)

**Database Schema:**
- ✅ Table structure (pointers only, no duplicate data)
- ✅ Primary key on (audit_hash, issuer_did)
- ✅ Indexes for fast lookup

**Cache Operations:**
- ✅ Stores pointer (not credential data)
- ✅ Supports upsert (ON CONFLICT)
- ✅ Tracks cache age for expiration

**Cleanup:**
- ✅ Cleanup function defined
- ✅ Deletes entries older than 30 days

### E2E Tests (`tenant-membership-audit.e2e.test.ts`)

**Full Flow:**
- ✅ Issue credential and store audit hash
- ✅ Verify credential against audit log
- ✅ No duplicate data in DB
- ✅ Revoke credential and update audit log

**Cache Management:**
- ✅ Uses cached pointer for fast lookup
- ✅ Invalidates expired cache

## Running Tests

```bash
# Run all audit service tests
pnpm test --filter @ove/vc -- credential-audit

# Run specific test file
pnpm test packages/ove-vc/src/audit/__tests__/credential-audit-service.test.ts

# Run with coverage
pnpm test --filter @ove/vc -- --coverage
```

## Test Requirements

- **Postgres**: Required for integration tests (uses test database)
- **Cheqd Agent Mock**: Unit tests mock Cheqd agent methods
- **Pool Mock**: Unit tests mock Postgres pool

## Privacy Guarantees Verified

1. ✅ No PII stored on Cheqd blockchain
2. ✅ Hash excludes credentialSubject
3. ✅ DB only stores pointers, not duplicate data
4. ✅ Cache expiration prevents stale data
5. ✅ Always verifies against Cheqd (source of truth)














