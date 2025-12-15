# DID Import Testing Guide

This document describes the test suite for DID import functionality, which helps prevent the error:
**"credential.issuer must be a DID managed by this agent. Error: Identifier not found"**

## Problem Statement

When importing a DID directly into the Veramo database using SQL, Studio's Veramo agent may not be able to retrieve it via `didManagerGet()`, causing credential signing to fail. This test suite verifies that:

1. DIDs are imported correctly into the database
2. Veramo agents can retrieve imported DIDs
3. The key relationships are correct
4. Credential signing works with imported DIDs

## Test Files

### 1. `test-did-import-veramo.sh`

Bash test suite that verifies:
- ✅ Function exists and is callable
- ✅ Database structure (identifier and key tables)
- ✅ Mnemonic conversion (12 and 24 words)
- ✅ Vault reading with jq
- ✅ Provider detection (testnet/mainnet)
- ✅ Missing value handling

**Run:**
```bash
cd tools/dev-cluster/scripts/tests
./test-did-import-veramo.sh
```

### 2. `verify-did-in-veramo.js`

Node.js script that performs the critical verification:
- Checks DID exists in database
- Verifies key relationship
- Creates Veramo agent with same database
- Attempts `didManagerGet()` - **this is where the error occurs**
- Provides diagnostic information if it fails

**Run:**
```bash
# IMPORTANT: Run from a directory with node_modules (e.g., project root or packages/ove-vc)
# Option 1: From open-verifiable-engine root
cd /path/to/open-verifiable-engine
TEST_DID="did:cheqd:testnet:your-did" node tools/dev-cluster/scripts/tests/verify-did-in-veramo.js

# Option 2: From packages/ove-vc (has typeorm and veramo dependencies)
cd packages/ove-vc
node ../../tools/dev-cluster/scripts/tests/verify-did-in-veramo.js "did:cheqd:testnet:your-did"

# Option 3: With custom database URL
DB_URL="postgres://user:pass@host:5432/db" TEST_DID="did:cheqd:testnet:your-did" \
  node tools/dev-cluster/scripts/tests/verify-did-in-veramo.js
```

**Note:** This script requires Node.js packages (`typeorm`, `@veramo/*`). If they're not available, use the bash tests instead which don't require Node.js dependencies.

**Expected Output (Success):**
```
🔍 Verifying DID in Veramo: did:cheqd:testnet:your-did

✅ Database connection established
✅ DID found in database
   Provider: did:cheqd:testnet
   Controller Key ID: <key-id>
✅ Key found in database
   KID: <kid>
   Type: Ed25519
   KMS: local
   Has Private Key: yes
   Has Public Key: yes

🔍 Attempting to retrieve DID via Veramo agent...
✅ SUCCESS: DID retrieved via Veramo agent
   DID: did:cheqd:testnet:your-did
   Provider: did:cheqd:testnet
   Keys: 1
   Services: 0

✅ DID is ready for credential signing
   The DID can be used as a credential issuer
```

**Expected Output (Failure):**
```
❌ FAILED: Error retrieving DID via Veramo agent
   Error: Identifier not found

💡 This is the error that causes:
   "credential.issuer must be a DID managed by this agent"

💡 Possible causes:
   1. Key relationship mismatch (kid or controllerKeyId)
   2. Missing or incorrect private key
   3. Provider mismatch
   4. Database connection mismatch
```

### 3. `test-did-import-integration.sh`

Integration test that:
- Reads DID from Vault
- Verifies it's in the database
- Runs the Node.js verification script
- Tests credential signing readiness

**Run:**
```bash
cd tools/dev-cluster/scripts/tests
./test-did-import-integration.sh
```

## Common Issues and Fixes

### Issue 1: "Identifier not found"

**Symptoms:**
- DID exists in database
- `didManagerGet()` fails
- Credential signing fails with "must be a DID managed by this agent"

**Possible Causes:**
1. **Key relationship mismatch**: The `kid` in the key table doesn't match `controllerKeyId` in identifier table
2. **Missing private key**: Key exists but `privateKeyHex` is NULL
3. **Provider mismatch**: Provider in identifier table doesn't match DID format
4. **Database connection**: Studio uses different database connection

**Fix:**
```sql
-- Check the relationship
SELECT i.did, i."controllerKeyId", k.kid, k."identifierDid"
FROM identifier i
LEFT JOIN key k ON k."identifierDid" = i.did
WHERE i.did = 'did:cheqd:testnet:your-did';

-- Fix controllerKeyId if needed
UPDATE identifier 
SET "controllerKeyId" = (SELECT kid FROM key WHERE "identifierDid" = 'did:cheqd:testnet:your-did' LIMIT 1)
WHERE did = 'did:cheqd:testnet:your-did';
```

### Issue 2: Mnemonic conversion fails

**Symptoms:**
- Import script fails to convert mnemonic
- "Failed to convert mnemonic to hex"

**Fix:**
- Ensure `@scure/bip39` is installed: `npm install @scure/bip39`
- Verify mnemonic is valid (12 or 24 words)
- Check Node.js is available: `command -v node`

### Issue 3: Vault reading fails

**Symptoms:**
- Can't read mnemonic from Vault
- Multi-word values not read correctly

**Fix:**
- Ensure `jq` is installed: `apt-get install jq` or `brew install jq`
- Use JSON format: `vault kv get -format=json kv/ove/config`
- Check Vault is running: `docker compose ps vault`

## Running Tests in CI/CD

Add to your CI pipeline:

```yaml
# Example GitHub Actions
- name: Test DID Import
  run: |
    cd tools/dev-cluster/scripts/tests
    ./test-did-import-veramo.sh
    
- name: Verify DID in Veramo
  env:
    TEST_DID: ${{ secrets.TEST_ISSUER_DID }}
    DB_URL: postgres://postgres:password@localhost:5432/originvault
  run: |
    cd tools/dev-cluster/scripts/tests
    node verify-did-in-veramo.js
```

## Manual Verification

After importing a DID, verify it works:

```bash
# 1. Check DID is in database
docker compose exec postgres psql -U postgres -d originvault -c \
  "SELECT did, provider, \"controllerKeyId\" FROM identifier WHERE did = 'did:cheqd:testnet:your-did';"

# 2. Check key exists
docker compose exec postgres psql -U postgres -d originvault -c \
  "SELECT kid, type, kms, \"identifierDid\" FROM key WHERE \"identifierDid\" = 'did:cheqd:testnet:your-did';"

# 3. Run verification script
cd tools/dev-cluster/scripts/tests
TEST_DID="did:cheqd:testnet:your-did" node verify-did-in-veramo.js

# 4. Test credential signing (if Studio is running)
# This should not fail with "must be a DID managed by this agent"
```

## Test Coverage

- ✅ Database structure validation
- ✅ Mnemonic conversion (12 and 24 words)
- ✅ Vault reading (with and without jq)
- ✅ Provider detection
- ✅ DID retrieval via Veramo agent
- ✅ Key relationship verification
- ✅ Error handling and diagnostics

## Future Improvements

- [ ] Add test for credential signing end-to-end
- [ ] Add test for multiple DIDs
- [ ] Add performance tests
- [ ] Add test for DID update scenarios
- [ ] Add test for key rotation

