# Test Coverage for @ove/hashicorp-vault

## Overview

Comprehensive test suite for the Vault Configuration Manager package.

## Test Files

### Unit Tests

1. **`vault-config-manager.test.ts`** (20 tests)
   - ✅ Vault initialization (success, failure, missing token)
   - ✅ Configuration retrieval (Vault, env fallback, defaults)
   - ✅ Secret handling (correct paths)
   - ✅ Caching behavior
   - ✅ Multiple value retrieval
   - ✅ Setting values in Vault
   - ✅ Environment fallback logic
   - ✅ Custom configuration paths

2. **`singleton.test.ts`** (5 tests)
   - ✅ Singleton pattern
   - ✅ Helper functions
   - ✅ Initialization handling

### Integration Tests

3. **`integration.test.ts`** (6 tests - requires Vault)
   - ⚠️ Requires running Vault instance
   - Set `RUN_VAULT_TESTS=true` to enable
   - Tests real Vault connectivity and operations

## Running Tests

### Unit Tests (No Vault Required)

```bash
cd packages/ove-hashicorp-vault
pnpm test
```

### With Coverage

```bash
pnpm test:coverage
```

### Integration Tests (Requires Vault)

```bash
# Start Vault first
cd tools/dev-cluster
docker-compose up vault vault-init

# Then run integration tests
cd ../../packages/ove-hashicorp-vault
RUN_VAULT_TESTS=true pnpm test
```

## Test Coverage Goals

- **Lines**: 80%+
- **Functions**: 80%+
- **Branches**: 75%+
- **Statements**: 80%+

## Current Status

✅ **Unit Tests**: All passing (25/25)
⚠️ **Integration Tests**: Require Vault instance (skipped by default)

## Test Scenarios Covered

### Configuration Loading
- ✅ Load from Vault KV store
- ✅ Fallback to environment variables
- ✅ Use default values
- ✅ Handle missing values

### Secrets Management
- ✅ Store secrets in correct Vault path
- ✅ Store public config in separate path
- ✅ Retrieve secrets securely

### Error Handling
- ✅ Vault connection failures
- ✅ Missing tokens
- ✅ Invalid paths
- ✅ Network errors

### Caching
- ✅ Cache values after first read
- ✅ Update cache after setting values
- ✅ Track configuration source

### Environment Fallback
- ✅ Development mode fallback
- ✅ Production mode (no fallback)
- ✅ .env file loading

## Server Cloud Config Tests

The `server-cloud/src/__tests__/config.test.ts` file tests the wrapper module that uses `@ove/hashicorp-vault`:

- ✅ Configuration initialization
- ✅ Single value retrieval
- ✅ Multiple value retrieval
- ✅ Vault availability checks
- ✅ Configuration key constants

## Notes

- Integration tests are skipped by default (require Vault)
- All unit tests use mocks and don't require Vault
- Tests are fast and can run in CI/CD without external dependencies







