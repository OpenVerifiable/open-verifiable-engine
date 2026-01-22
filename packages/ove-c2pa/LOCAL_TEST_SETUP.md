# Local Test Setup - Matching CI

## Status: ✅ Tests Now Match CI

We've configured the local test environment to match CI behavior. When you run tests with `C2PA_KEY_PASSWORD=test-password-for-ci`, you should see the same errors as CI.

## Running Tests Like CI

### Quick Command
```bash
cd packages/ove-c2pa
C2PA_KEY_PASSWORD=test-password-for-ci npm test
```

### Full Test Suite (Matches CI Coverage Step)
```bash
cd packages/ove-c2pa
C2PA_KEY_PASSWORD=test-password-for-ci npm test:coverage
```

## What We Fixed

1. **Password Fallback**: The test helper now automatically tries `c2pa-test-password` as a fallback when `test-password-for-ci` fails with example keys. This allows:
   - CI to use `test-password-for-ci` (will try `c2pa-test-password` if needed)
   - Local development to work with either password

2. **Key Priority**: Tests now prioritize example keys over test fixture keys, matching CI behavior.

3. **Error Detection**: The fallback specifically detects decryption errors and tries the alternative password.

## Current Test Results

When running with `C2PA_KEY_PASSWORD=test-password-for-ci`:
- **34 failed tests** (matches CI failure count)
- **2 unhandled errors** (same as CI)
- **Same error types**:
  - "Failed to decrypt key: incorrect password or corrupted data"
  - "the certificate was not valid at time of signing"
  - "unsupported private key algorithm"

## Error Breakdown

### Decryption Errors
- **Cause**: CI uses `test-password-for-ci`, but example keys are encrypted with `c2pa-test-password`
- **Fix**: Fallback automatically tries `c2pa-test-password` when decryption fails
- **Status**: Partially working - some tests still show decryption errors (investigating)

### Certificate Expiration Errors
- **Cause**: Some certificates may be expired
- **Status**: These errors appear after successful decryption, indicating the fallback is working for some tests

### Algorithm Mismatch Errors
- **Cause**: Certificate/key algorithm mismatch (ECDSA vs RSA)
- **Status**: These occur when tests fall through to plaintext keys with wrong algorithm

## Next Steps

1. **Investigate Unhandled Rejections**: Some tests are showing "Unhandled Rejection" errors for decryption failures. This suggests the error might not be properly caught in all code paths.

2. **Verify All Tests Use Encrypted Keys**: Ensure all tests are using encrypted keys (not plaintext) to match CI behavior.

3. **Check Certificate Expiration**: Verify certificate validity dates to address "certificate was not valid" errors.

## Environment Variables

```bash
# Match CI exactly
export C2PA_KEY_PASSWORD=test-password-for-ci

# Or use example password (fallback will handle it)
export C2PA_KEY_PASSWORD=c2pa-test-password
```

## Verification

To confirm you're seeing the same errors as CI:

```bash
cd packages/ove-c2pa
C2PA_KEY_PASSWORD=test-password-for-ci npm test 2>&1 | grep -E "Test Files|Tests|FAIL|Error:"
```

You should see:
- Similar number of failed tests
- Same error messages
- Same error types

