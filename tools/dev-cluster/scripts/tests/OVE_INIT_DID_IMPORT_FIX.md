# ove init DID Import Fix - Complete Analysis

## What Went Wrong

When running `ove init`, the test issuer DID import failed because:

1. **Missing Public Key**: The `import_test_issuer_did_to_veramo()` function inserted keys with **empty `publicKeyHex`** when only a mnemonic/private key was provided
2. **Missing Node.js**: The `logto-init` container (Alpine) didn't have Node.js installed, so public key derivation couldn't run
3. **Missing Customer Association**: Keys and identifiers weren't associated with the system admin customer, so Studio's `KeyService.find()` couldn't find them
4. **Wrong KMS Name**: Keys were inserted with `kms='local'` but Studio uses `kms='postgres'`

## Root Cause Flow

```
ove init
  └─> reset-and-provision.sh
      └─> logto-init container (Alpine)
          └─> init-logto.sh
              └─> import_test_issuer_did_to_veramo()
                  └─> ❌ Tries to derive public key but Node.js not available
                  └─> ❌ Inserts key with empty publicKeyHex
                  └─> ❌ Uses wrong KMS name ('local' instead of 'postgres')
                  └─> ❌ Doesn't associate with customer
```

## Fixes Applied

### 1. Added Node.js to logto-init Container
**File**: `tools/dev-cluster/scripts/init-logto.sh`
```bash
# Before:
apk add --no-cache jq curl postgresql-client

# After:
apk add --no-cache jq curl postgresql-client nodejs npm
```

### 2. Enhanced Public Key Derivation
**File**: `tools/dev-cluster/scripts/lib/logto-bootstrap-lib.sh`
- Checks if `@noble/curves` is available
- Installs it on-demand if missing
- Derives Ed25519 public key from private key
- Falls back gracefully if derivation fails

### 3. Fixed KMS Name
**File**: `tools/dev-cluster/scripts/lib/logto-bootstrap-lib.sh`
- Changed from `kms='local'` to `kms='postgres'` to match Studio

### 4. Added Customer Association
**File**: `tools/dev-cluster/scripts/lib/logto-bootstrap-lib.sh`
- Associates both `identifier` and `key` with system admin customer
- Ensures Studio's `KeyService.find({ kid, customer })` can find the key

### 5. Database Schema Updates
- Added `customerId` column to `identifier` table (if missing)
- Added `customerId` column to `key` table (if missing)
- Added foreign key constraints

## Tests Created

### 1. `test-public-key-derivation.sh`
Tests that:
- `@noble/curves/ed25519` is available
- Public key derivation logic works
- Import function includes derivation code
- Database schema requires `publicKeyHex`

### 2. `test-veramo-key-retrieval.sh`
Tests that:
- Key exists with all required fields
- Veramo `KeyStore.getKey()` can find the key
- Studio `KeyService.find()` can find the key with customer filter
- Identifier is associated with customer

### 3. `test-ove-init-complete.sh`
End-to-end test that:
- Verifies Node.js is available in container
- Verifies `@noble/curves` can be installed/used
- Checks all required fields after import
- Simulates Veramo key retrieval

## Running the Tests

```bash
cd tools/dev-cluster/scripts/tests

# Test public key derivation capability
./test-public-key-derivation.sh

# Test Veramo can retrieve keys
./test-veramo-key-retrieval.sh

# Complete end-to-end test
./test-ove-init-complete.sh
```

## Verification After ove init

After running `ove init`, verify the import worked:

```bash
cd tools/dev-cluster

# Check key has public key
docker compose exec -T postgres psql -U postgres -d originvault -c "
  SELECT 
    kid,
    kms,
    LENGTH(\"publicKeyHex\") as public_key_len,
    LENGTH(\"privateKeyHex\") as private_key_len,
    \"customerId\" IS NOT NULL as has_customer
  FROM key 
  WHERE kid LIKE '%your-did%#key-1';
"

# Check identifier has customer
docker compose exec -T postgres psql -U postgres -d originvault -c "
  SELECT 
    did,
    \"customerId\" IS NOT NULL as has_customer
  FROM identifier 
  WHERE did = 'your-did';
"
```

## Prevention Checklist

Before considering DID import "complete", verify:

- [ ] **Node.js available** in execution context (for public key derivation)
- [ ] **Public key derived** or provided (64 hex characters)
- [ ] **Private key present** (64 hex characters)
- [ ] **KMS name correct** (`postgres` for Studio)
- [ ] **Customer association** set for both identifier and key
- [ ] **Veramo can retrieve** key (test with `KeyStore.getKey()`)
- [ ] **Studio can find** key (test with `KeyService.find()`)

## Next Steps

1. **Rebuild logto-init container** to include Node.js:
   ```bash
   cd tools/dev-cluster
   docker compose build logto-init  # If using custom image
   # Or just restart (Alpine will install nodejs on next run)
   ```

2. **Re-run ove init** to test the fixes:
   ```bash
   ove init
   ```

3. **Run tests** to verify:
   ```bash
   cd tools/dev-cluster/scripts/tests
   ./test-ove-init-complete.sh
   ```

4. **Test credential signing** to confirm it works end-to-end







