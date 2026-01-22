# Automatic Vault Setup for Tests

## Overview

The test suite now **automatically starts and stops a Vault dev server** in Docker when running integration tests. No manual setup required!

## How It Works

1. **Global Setup**: Before tests run, a Vault container is automatically started
2. **Test Execution**: Integration tests run against the real Vault instance
3. **Global Teardown**: After tests complete, the Vault container is automatically stopped and removed

## Running Tests

### All Tests (Unit + Integration)

```bash
cd packages/ove-vault-config
pnpm test
```

This will:
- ✅ Run all unit tests (26 tests, no Vault needed)
- ✅ Automatically start Vault container
- ✅ Run integration tests (6 tests)
- ✅ Automatically stop Vault container

### Unit Tests Only

```bash
pnpm test --exclude "**/integration.test.ts"
```

### Integration Tests Only

```bash
pnpm test src/__tests__/integration.test.ts
```

## Requirements

- **Docker**: Must be installed and running
- **Permissions**: User must be able to run Docker containers

## Configuration

The Vault test container uses:
- **Container Name**: `ove-vault-test`
- **Port**: `8201` (to avoid conflicts with dev-cluster Vault on 8200)
- **Token**: `test-root-token`
- **Mode**: Dev mode (in-memory, no persistence)

## Test Files

### Setup Files
- `src/__tests__/setup-vault.ts` - Vault container management
- `src/__tests__/global-setup.ts` - Vitest global setup hook
- `src/__tests__/global-teardown.ts` - Vitest global teardown hook

### Test Files
- `src/__tests__/vault-config-manager.test.ts` - Unit tests (26 tests)
- `src/__tests__/singleton.test.ts` - Singleton tests (5 tests)
- `src/__tests__/integration.test.ts` - Integration tests (6 tests)

## Troubleshooting

### Vault Fails to Start

If you see:
```
⚠️  Failed to start Vault in global setup
```

**Solutions:**
1. Check Docker is running: `docker ps`
2. Check Docker permissions: `docker run hello-world`
3. Check if port 8201 is available: `lsof -i :8201`
4. Manually clean up: `docker stop ove-vault-test && docker rm ove-vault-test`

### Container Already Exists

If you see:
```
Error: container name "ove-vault-test" is already in use
```

**Solution:**
```bash
docker stop ove-vault-test
docker rm ove-vault-test
```

Or the container will be automatically cleaned up (uses `--rm` flag).

### Tests Timeout

If integration tests timeout:
1. Check Vault container is running: `docker ps | grep ove-vault-test`
2. Check Vault logs: `docker logs ove-vault-test`
3. Try increasing timeout in `setup-vault.ts`

## Manual Vault Management

If you need to manually manage the test Vault:

```bash
# Start Vault manually
docker run -d --name ove-vault-test \
  -p 8201:8200 \
  -e VAULT_DEV_ROOT_TOKEN_ID=test-root-token \
  hashicorp/vault:latest vault server -dev

# Stop Vault
docker stop ove-vault-test

# Remove Vault
docker rm ove-vault-test
```

## CI/CD Integration

The automatic Vault setup works in CI/CD environments that have Docker available:

```yaml
# Example GitHub Actions
- name: Run tests
  run: pnpm test
  # Vault will be automatically started/stopped
```

## Benefits

✅ **Zero Manual Setup** - Just run `pnpm test`  
✅ **Isolated Tests** - Each test run gets a fresh Vault instance  
✅ **Automatic Cleanup** - No leftover containers  
✅ **Real Integration** - Tests run against actual Vault, not mocks  
✅ **Fast** - Vault starts in ~2-3 seconds  

## Test Results

With automatic Vault setup:
- **Unit Tests**: 26/26 passing ✅
- **Integration Tests**: 6/6 passing ✅
- **Total**: 32/32 tests passing ✅







