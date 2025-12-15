# Runtime API Key E2E Tests - Summary

## Overview

Added comprehensive E2E tests that verify API keys are correctly sent from consumers (studio-node, server-cloud) to Studio during runtime operations. These tests catch the "Invalid API key" runtime error that occurs when Vault and database keys are out of sync.

## Test Coverage

### Mock Studio Server
- **Location**: `tools/dev-cluster/test/api-key-e2e.test.ts`
- **Purpose**: Captures incoming HTTP headers to verify API key authentication
- **Features**:
  - Records all request headers
  - Validates API key in `Authorization: Bearer <key>` header
  - Can be configured to accept/reject specific keys
  - Simulates Studio's API key verification behavior

### Test Cases

1. **`should capture API key header from CheqdStudioClient`**
   - Verifies that `CheqdStudioClient` sends API key in correct format
   - Checks both `Authorization: Bearer <key>` and `x-api-key` headers
   - ✅ **Status**: Passing

2. **`should reject requests with incorrect API key`**
   - Tests that wrong API keys are rejected with 401 error
   - Simulates the "Invalid API key" error scenario
   - ✅ **Status**: Passing

3. **`should accept requests with correct API key`**
   - Tests that correct API keys are accepted
   - Verifies successful credential issuance flow
   - ✅ **Status**: Passing

4. **`should verify API key from Vault matches database fingerprint`**
   - Tests Vault/DB consistency at runtime
   - Verifies that API key from Vault can be used successfully
   - Computes fingerprint and matches against database
   - ✅ **Status**: Passing

5. **`should fail when Vault key does not match database`**
   - Tests the exact bug scenario: Vault has key K1, DB has key K2
   - Verifies that mismatched keys cause 401 errors
   - ✅ **Status**: Passing

## How These Tests Catch the Bug

### The Runtime Bug
When `ove init` runs multiple times:
1. New API key is created and stored in Vault
2. Old API key remains in database (if cleanup fails)
3. studio-node/server-cloud use key from Vault
4. Studio verifies key against database
5. **Result**: "Invalid API key" error (key in Vault doesn't exist in DB)

### How Tests Catch It

**Test 5** specifically reproduces this:
- Mock Studio expects the correct key (simulating DB)
- Client uses a wrong key (simulating Vault/DB mismatch)
- Test verifies that 401 error is thrown

**Test 4** verifies the fix works:
- Gets key from Vault
- Computes fingerprint
- Verifies fingerprint exists in database
- Uses key successfully with mock Studio

## Test Results

```
Test Files  1 passed (1)
Tests  5 passed (5)
```

All tests passing ✅

## Integration with Existing Tests

These runtime tests complement the existing consistency tests:
- **`create-api-key.test.ts`**: Tests DB/Vault consistency (static state)
- **`api-key-e2e.test.ts`**: Tests runtime behavior (actual API calls)

Together, they provide:
1. **Static verification**: Keys are consistent in storage
2. **Runtime verification**: Keys work correctly in actual API calls

## Files Created

1. **`tools/dev-cluster/test/api-key-e2e.test.ts`**
   - Mock Studio server implementation
   - 5 E2E test cases
   - ~430 lines of test code

## Usage

### Run All Runtime Tests
```bash
cd tools/dev-cluster
npm test -- api-key-e2e.test.ts
```

### Run Specific Test
```bash
npm test -- api-key-e2e.test.ts -t "should verify API key from Vault"
```

## Key Insights

1. **Direct Testing**: Tests `CheqdStudioClient` directly, which is used by both studio-node and server-cloud
2. **Header Verification**: Captures actual HTTP headers to verify API key format
3. **Mismatch Detection**: Specifically tests Vault/DB mismatch scenario
4. **Mock Studio**: Lightweight mock server that simulates Studio's API key verification

## Next Steps

These tests will:
- ✅ Catch the bug if it regresses (wrong key sent → test fails)
- ✅ Verify the fix works (correct key sent → test passes)
- ✅ Document the expected behavior (API key format, error handling)

The tests are ready and passing. They provide runtime verification that complements the static consistency tests.

---

**Date**: 2024-12-13  
**Status**: ✅ Complete - All 5 tests passing  
**Coverage**: Runtime API key authentication E2E tests



