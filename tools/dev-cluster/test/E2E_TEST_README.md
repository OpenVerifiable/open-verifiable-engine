# E2E API Key Tests

## Overview

Real end-to-end tests that use actual dev-cluster services to verify API key authentication works correctly in production-like scenarios.

## Prerequisites

**Services must be running:**
```bash
cd tools/dev-cluster
docker compose up -d
```

**Provisioning must be complete:**
```bash
npm run reset-and-provision
```

**Required services:**
- Studio (port 3003)
- studio-node (port 3004)
- PostgreSQL (port 5432)
- Vault (port 8200)

## Running Tests

### Run all E2E tests
```bash
npm run test:e2e
```

### Run with watch mode
```bash
npm run test:e2e:watch
```

### Run specific test
```bash
npm test -- api-key-e2e.test.ts -t "should successfully issue credential"
```

## Test Cases

### 1. Service Health Check
Verifies all required services are running and healthy. Tests are skipped if services aren't available (CI-friendly).

### 2. Real Credential Issuance
Tests the actual DIDComm credential issuance flow:
- Gets API key from Vault
- Creates CheqdStudioClient pointing to real studio-node
- Issues credential via real Studio API
- Verifies credential returned successfully

**This test catches the "Invalid API key" runtime error.**

### 3. API Key Consistency
Verifies API key consistency after `ove init`:
- Gets API key from Vault
- Computes fingerprint
- Verifies fingerprint exists in database
- Tests credential issuance works
- Verifies only one API key exists (cleanup worked)

### 4. Wrong API Key Rejection
Tests that wrong API keys are properly rejected:
- Uses a fake/wrong API key
- Attempts credential issuance
- Verifies 401/Invalid API key error

### 5. Service Restart Flow
Tests that services maintain API key consistency after restart:
- Records current API key
- Restarts studio-node
- Verifies same key still works

## What These Tests Catch

✅ **Runtime API key mismatches** - Vault key doesn't match database  
✅ **Service restart issues** - Services not picking up new keys  
✅ **Authentication failures** - Studio rejecting valid keys  
✅ **DIDComm flow errors** - End-to-end credential issuance failures  

## Differences from Mock Tests

| Mock Tests (old) | Real E2E Tests (new) |
|------------------|---------------------|
| Mock Studio server | Real Studio service |
| Fake responses | Actual credential issuance |
| No service dependencies | Requires running services |
| Fast (~1s per test) | Slower (~5-10s per test) |
| Tests client library | Tests entire system |
| Always passes if code correct | **Fails if runtime config wrong** |

## Troubleshooting

### Tests skipped - services not healthy
```
⚠️  Services not all healthy
💡 Start services with: docker compose up -d
💡 Run ove init to provision: npm run reset-and-provision
```

### "Invalid API key" error in tests
This means the test is working! It's catching a real bug:
1. Check Vault: `docker compose exec vault vault kv get kv/ove/config SYSTEM_ADMIN_API_KEY`
2. Check database: `docker compose exec postgres psql -U postgres -d originvault -c "SELECT fingerprint FROM \"apiKey\" WHERE name = 'System Admin API Key (Auto-Init)';"`
3. Compute fingerprint: `echo -n "<key>" | sha256sum`
4. Verify they match
5. If mismatch: Run `npm run reset-and-provision` again

### Studio not responding
```bash
# Check Studio logs
docker compose logs studio

# Restart Studio
docker compose restart studio
```

### studio-node not responding
```bash
# Check studio-node logs
docker compose logs studio-node

# Restart studio-node
docker compose restart studio-node
```

## CI/CD Integration

These tests are designed to be CI-friendly:
- Tests gracefully skip if services aren't running
- No hard failures if prerequisites aren't met
- Can be run conditionally based on environment

Example CI configuration:
```yaml
# Only run E2E tests if services are available
- name: Run E2E tests
  run: npm run test:e2e
  continue-on-error: true  # Don't fail CI if services unavailable
```

## Related Tests

- **`create-api-key.test.ts`**: Static DB/Vault consistency tests (no service dependencies)
- **`api-key-e2e.test.ts`**: Real E2E tests with actual services (this file)



