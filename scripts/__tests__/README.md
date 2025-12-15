# Provisioning Script Tests

This directory contains tests for the `reset-and-provision.sh` script.

## Test Coverage

The tests cover the key changes made to the provisioning script:

1. **Vault Storage Operations**
   - Verifies correct KV v2 path format (`kv/data/ove/config`)
   - Tests fallback from `kv patch` to `kv put`
   - Validates storage of `SYSTEM_ADMIN_CUSTOMER_ID`, `LOGTO_ENDPOINT`, and M2M credentials

2. **M2M Token Handling**
   - Tests extraction of `LOGTO_M2M_APP_ID` and `LOGTO_M2M_APP_SECRET` from shared config
   - Validates base64 encoding of credentials for token requests
   - Tests fetching M2M token from Logto and storing in Vault

3. **Customer ID Extraction**
   - Tests extraction from bootstrap response body
   - Tests handling of "customer already exists" scenario
   - Tests database fallback when customer ID not in response

4. **Error Handling**
   - Tests graceful handling of Vault storage failures
   - Tests handling of missing M2M credentials
   - Tests handling of M2M token fetch failures

5. **Integration Scenarios**
   - Tests complete provisioning flow with all Vault operations

## Running Tests

From the project root:

```bash
# Run all tests
pnpm test

# Run only provisioning script tests
pnpm test scripts/__tests__/reset-and-provision.test.ts

# Run with coverage
pnpm test:coverage
```

## Test Structure

The tests use Vitest and mock `execa` to simulate Docker Compose and Vault commands without requiring actual Docker containers or Vault instances.

## Adding New Tests

When adding new functionality to `reset-and-provision.sh`, add corresponding tests here to ensure:

1. Vault operations use the correct path format (`kv/data/ove/config`)
2. Error handling is graceful
3. Fallback mechanisms work correctly
4. All configuration values are stored properly









