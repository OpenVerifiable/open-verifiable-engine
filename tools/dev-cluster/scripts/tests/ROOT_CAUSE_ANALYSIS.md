# Root Cause Analysis: Missing Public Key in DID Import

## Problem Summary

When running `ove init`, the test issuer DID was imported into the Veramo database, but credential signing failed with:
```
Error: key_not_found: No key entry found for kid=did:cheqd:testnet:xxx#key-1
```

## Root Cause

The `import_test_issuer_did_to_veramo()` function was inserting keys with **empty `publicKeyHex`** when the public key wasn't explicitly provided. Veramo's `KeyStore.getKey()` requires `publicKeyHex` to be non-null and non-empty, so it couldn't find the key.

## What Went Wrong in `ove init`

### Flow Analysis

1. **`ove init`** → calls `reset-and-provision.sh`
2. **`reset-and-provision.sh`** → calls `logto-init` service (line 895-902)
3. **`logto-init`** → runs `init-logto.sh` (line 334)
4. **`init-logto.sh`** → calls `import_test_issuer_did_to_veramo()` (line 334)
5. **`import_test_issuer_did_to_veramo()`** → inserts key with empty `publicKeyHex` ❌

### The Bug

In `logto-bootstrap-lib.sh`, the original code was:
```bash
local public_key_hex_value="${issuer_public_key:-}"  # Empty string if not provided
# ... later ...
INSERT INTO key (..., "publicKeyHex", ...) VALUES (..., '$public_key_hex_value', ...)
```

**Problem**: When `ISSUER_PUBLIC_KEY_HEX` wasn't set (only `ISSUER_DID_KEY` mnemonic was provided), `public_key_hex_value` was an empty string. Veramo's `Key` entity requires `publicKeyHex` to be non-null.

### Why It Wasn't Caught

1. **No validation**: The function didn't verify that `publicKeyHex` was non-empty before inserting
2. **Silent failure**: The database insert succeeded (empty string is valid SQL), but Veramo couldn't retrieve the key
3. **Missing test**: No test verified that Veramo could actually retrieve imported keys

## Fixes Applied

### 1. Public Key Derivation
Added logic to derive public key from private key when not provided:
```bash
if [ -z "$public_key_hex_value" ] && [ -n "$issuer_private_key" ] && [ ${#issuer_private_key} -eq 64 ]; then
  # Derive Ed25519 public key using @noble/curves
  public_key_hex_value=$(node -e "... ed25519.getPublicKey(...) ...")
fi
```

### 2. Customer Association
Added `customerId` to both `identifier` and `key` tables so Studio's `KeyService.find({ kid, customer })` can find the key.

### 3. KMS Name
Changed from `local` to `postgres` to match Studio's KMS configuration.

## Tests to Prevent This

### 1. `test-public-key-derivation.sh`
- Verifies `@noble/curves/ed25519` is available
- Tests public key derivation logic
- Confirms import function includes derivation code
- Validates database schema requires `publicKeyHex`

### 2. `test-veramo-key-retrieval.sh`
- Verifies key exists with all required fields
- Simulates Veramo `KeyStore.getKey()` lookup
- Tests Studio `KeyService.find()` with customer filter
- Ensures identifier is associated with customer

### 3. Integration Test
Run after `ove init`:
```bash
cd tools/dev-cluster/scripts/tests
./test-public-key-derivation.sh
./test-veramo-key-retrieval.sh
```

## Prevention Checklist

When importing DIDs/keys, ensure:

- [ ] **Public key is derived** if not provided (for Ed25519 keys)
- [ ] **Public key is non-empty** before database insert
- [ ] **KMS name matches** Studio's configuration (`postgres`)
- [ ] **Customer association** is set for both identifier and key
- [ ] **Veramo can retrieve** the key after import (test with `keyManagerGet()`)
- [ ] **Studio can find** the key via `KeyService.find()` (test with customer filter)

## Dependencies Required

For public key derivation to work:
- **Node.js** must be installed in the `logto-init` container (added to `init-logto.sh`)
- **@noble/curves** package must be available (will be installed on-demand if needed)
- The import function must handle derivation failures gracefully

### Fix Applied

1. **Added Node.js to logto-init container**: Updated `init-logto.sh` to install `nodejs npm` via `apk add`
2. **Enhanced public key derivation**: Updated `import_test_issuer_did_to_veramo()` to:
   - Check if `@noble/curves` is available
   - Install it on-demand if missing
   - Try multiple locations to find the package
   - Fall back gracefully if derivation fails

## Related Files

- `tools/dev-cluster/scripts/lib/logto-bootstrap-lib.sh` - Import function
- `tools/dev-cluster/scripts/init-logto.sh` - Calls import function
- `scripts/reset-and-provision.sh` - Orchestrates `ove init`
- `tools/dev-cluster/scripts/tests/test-public-key-derivation.sh` - Tests derivation
- `tools/dev-cluster/scripts/tests/test-veramo-key-retrieval.sh` - Tests retrieval

