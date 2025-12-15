# Test Suite for Refactored init-logto.sh

This directory contains comprehensive tests for the refactored `init-logto.sh` script and its library modules.

## Test Structure

```
tests/
├── test-runner.sh          # Main test runner
├── mocks.sh                # Mock utilities for external dependencies
├── test-logto-api-lib.sh  # Tests for API helper functions
├── test-logto-apps-lib.sh # Tests for application creation
├── test-logto-config-lib.sh # Tests for configuration functions
├── test-logto-bootstrap-lib.sh # Tests for bootstrap functions
├── test-did-import-veramo.sh # Tests for DID import functionality
├── test-did-import-integration.sh # Integration tests for DID import
├── verify-did-in-veramo.js # Node.js script to verify DID in Veramo
├── test-integration.sh     # Integration tests for full flow
├── test-comparison.sh      # Comparison tests vs original script
└── README.md              # This file
```

## Running Tests

### Run All Tests
```bash
cd tools/dev-cluster/scripts/tests
./test-runner.sh
```

### Run Specific Test File
```bash
./test-runner.sh test-logto-api-lib.sh
```

### Run Individual Test
```bash
. ./test-runner.sh
. ./test-logto-api-lib.sh
```

## Test Categories

### 1. Unit Tests
- **test-logto-api-lib.sh**: Tests for API helper functions
  - `logto_api()` function
  - `vault_upsert()` function
  - `wait_for_logto()` function
  - `wait_for_studio()` function

- **test-logto-apps-lib.sh**: Tests for application creation
  - `create_spa_application()` function
  - `create_studio_m2m_application()` function
  - Return value verification

- **test-logto-config-lib.sh**: Tests for configuration
  - `configure_urls()` function
  - `save_configuration()` function
  - File writing verification

### 2. Integration Tests
- **test-integration.sh**: Full flow tests
  - Script structure verification
  - Library loading
  - Function call order
  - Error handling

### 3. DID Import Tests
- **test-did-import-veramo.sh**: Tests for DID import functionality
  - Database structure verification
  - Mnemonic conversion (12 and 24 words)
  - Vault reading with jq
  - Provider detection
  - Missing value handling

- **test-did-import-integration.sh**: Integration tests for DID import
  - End-to-end DID import and Veramo retrieval
  - Credential signing readiness verification

- **verify-did-in-veramo.js**: Node.js script to verify DID in Veramo
  - Checks DID exists in database
  - Verifies Veramo agent can retrieve DID
  - Catches "credential.issuer must be a DID managed by this agent" errors

### 4. Comparison Tests
- **test-comparison.sh**: Verify refactored matches original
  - Function presence
  - API call counts
  - Database operations
  - File operations

## Mock System

The `mocks.sh` file provides mock implementations for:
- `curl` - HTTP requests
- `psql` - Database queries
- `jq` - JSON parsing
- `wget` - Health checks

Mocks can be configured with `set_mock_response()`:
```bash
set_mock_response curl '{"id":"test-123"}'
```

## Writing New Tests

1. Create a new test file: `test-<library-name>.sh`
2. Source the test runner and mocks:
   ```bash
   . "$(dirname "$0")/test-runner.sh"
   . "$(dirname "$0")/mocks.sh"
   ```
3. Write test functions:
   ```bash
   test_my_function() {
     setup_mocks
     # Your test code
     print_result "Test name" "PASS"  # or "FAIL" with error message
     cleanup_mocks
   }
   ```
4. Register tests:
   ```bash
   run_test "Test name" test_my_function
   ```

## Test Assertions

Available assertion functions:
- `assert_equal expected actual [message]` - Verify two values are equal
- `assert_not_empty value [message]` - Verify value is not empty
- `assert_file_exists file [message]` - Verify file exists
- `assert_file_contains file pattern [message]` - Verify file contains pattern

## Example Test

```bash
test_example() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  
  local result=$(logto_api GET "/test" "" 2>&1)
  
  if echo "$result" | grep -q "GET"; then
    print_result "Example test" "PASS"
  else
    print_result "Example test" "FAIL" "API call not made"
  fi
  
  cleanup_mocks
}

run_test "Example test" test_example
```

## Continuous Integration

These tests can be integrated into CI/CD pipelines:

```yaml
# Example GitHub Actions
- name: Run init-logto tests
  run: |
    cd tools/dev-cluster/scripts/tests
    ./test-runner.sh
```

## Coverage Goals

- [x] All library functions have existence tests
- [x] Critical functions have behavior tests
- [x] Integration flow is tested
- [x] Comparison with original script
- [ ] End-to-end tests with real services (optional)
- [ ] Performance tests (optional)

## Troubleshooting

### Tests fail with "command not found"
- Ensure all test files are executable: `chmod +x tests/*.sh`
- Check that library paths are correct

### Mocks not working
- Verify `setup_mocks` is called before using mocks
- Check that `PATH` includes mock directory

### Test output not showing
- Tests redirect output to temporary files
- Check `TEST_OUTPUT` and `TEST_ERRORS` variables

## Contributing

When adding new functions to libraries:
1. Add corresponding test functions
2. Update this README
3. Ensure tests pass before committing

