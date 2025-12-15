# Fix for DID Import Issue

## Problem

The error "credential.issuer must be a DID managed by this agent. Error: Identifier not found" occurs because:

1. **The DID is not in the database** - The import function hasn't been run or failed
2. **Wrong `controllerKeyId` format** - Was using public key hex instead of DID-based identifier

## Fix Applied

Updated `import_test_issuer_did_to_veramo()` to use correct format:
- `controllerKeyId` now uses DID-based format: `did:cheqd:testnet:xxx#key-1`
- `kid` still uses public key hex (for key lookup)

## How to Fix Your Current Setup

### Step 1: Set DID in Vault

```bash
cd tools/dev-cluster

# Set the DID
docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault \
  vault kv put kv/ove/config/public/TEST_ISSUER_DID value="did:cheqd:testnet:d6f329f4-d1fd-527b-9708-0fc3ed01f960"

# Set the mnemonic (or private key hex)
docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault \
  vault kv put kv/ove/config/ISSUER_DID_KEY value="your 24-word mnemonic phrase here"

# Optional: Set public key (if you have it)
docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault \
  vault kv put kv/ove/config/ISSUER_PUBLIC_KEY_HEX value="your-public-key-hex"
```

### Step 2: Run Import

```bash
cd tools/dev-cluster/scripts
source lib/logto-bootstrap-lib.sh
import_test_issuer_did_to_veramo originvault
```

Or use the standalone script:
```bash
cd tools/dev-cluster/scripts
./import-did-to-veramo.sh
```

### Step 3: Verify

```bash
# Check DID is in database
docker compose exec postgres psql -U postgres -d originvault -c \
  "SELECT did, provider, \"controllerKeyId\" FROM identifier WHERE did = 'did:cheqd:testnet:d6f329f4-d1fd-527b-9708-0fc3ed01f960';"

# Check key relationship
docker compose exec postgres psql -U postgres -d originvault -c \
  "SELECT kid, \"identifierDid\", \"privateKeyHex\" IS NOT NULL as has_private FROM key WHERE \"identifierDid\" = 'did:cheqd:testnet:d6f329f4-d1fd-527b-9708-0fc3ed01f960';"

# Run verification script (from project root with node_modules)
cd /path/to/open-verifiable-engine
TEST_DID="did:cheqd:testnet:d6f329f4-d1fd-527b-9708-0fc3ed01f960" \
  node tools/dev-cluster/scripts/tests/verify-did-in-veramo.js
```

### Step 4: Fix Existing DID (if already imported with wrong format)

If the DID is already in the database but with wrong `controllerKeyId`:

```sql
-- Fix controllerKeyId to use DID-based format
UPDATE identifier 
SET "controllerKeyId" = did || '#key-1'
WHERE did = 'did:cheqd:testnet:d6f329f4-d1fd-527b-9708-0fc3ed01f960'
  AND "controllerKeyId" != did || '#key-1';
```

## What Changed

**Before:**
```bash
controller_key_id="$issuer_public_key"  # Wrong: just hex
```

**After:**
```bash
controller_key_id="${test_issuer_did}#key-1"  # Correct: DID-based format
```

This matches what Veramo expects when using `didManagerGet()`.

## Testing

After import, credential signing should work. The verification script will confirm if Veramo can retrieve the DID.

