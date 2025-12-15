# `ove init` Status - Will It Work?

## ✅ What's Fixed

1. **Mnemonic Conversion**: Now uses synchronous `@scure/bip39` conversion (no async issues)
2. **Vault Reading**: Properly reads multi-word mnemonics using `jq` with JSON format
3. **Function Integration**: `bootstrap_customer()` calls `import_test_issuer_did_to_veramo()` unconditionally
4. **Error Handling**: Gracefully handles missing values and provides helpful messages

## ⚠️ Potential Issues

### Issue 1: Key Relationship Format

The import function uses:
- `kid` = public key hex (or `did#key-1` if no public key)
- `controllerKeyId` = public key hex (or `did#key-1` if no public key)

**Problem**: Veramo might expect `controllerKeyId` to be a DID-based identifier (e.g., `did:cheqd:testnet:xxx#key-1`) rather than just the hex.

**Current Code** (line 298-300):
```bash
if [ -n "$issuer_public_key" ]; then
  kid="$issuer_public_key"
  controller_key_id="$issuer_public_key"  # ⚠️ Might need to be did#key-1
```

**Fix Needed**: If Veramo can't retrieve the DID, try:
```bash
# Use DID-based identifier for controllerKeyId
controller_key_id="${test_issuer_did}#key-1"
# But keep kid as public key hex for key lookup
kid="$issuer_public_key"
```

### Issue 2: Verification After Import

Even if the DID is imported, you should verify it works:

```bash
# After ove init completes, verify the DID:
cd tools/dev-cluster/scripts/tests
TEST_DID="did:cheqd:testnet:your-did" node verify-did-in-veramo.js
```

## ✅ What Will Work

1. **Mnemonic Reading**: ✅ Will read from Vault correctly
2. **Mnemonic Conversion**: ✅ Will convert to hex synchronously
3. **Database Insert**: ✅ Will insert into database
4. **Function Execution**: ✅ Will run during `bootstrap_customer()`

## ❓ What Might Not Work

1. **Veramo Retrieval**: The DID might be in the database but Veramo might not be able to retrieve it if:
   - `controllerKeyId` format is wrong
   - Key relationship doesn't match Veramo's expectations
   - Provider mismatch

## 🔍 How to Verify After `ove init`

1. **Check DID is in database**:
   ```bash
   docker compose exec postgres psql -U postgres -d originvault -c \
     "SELECT did, provider, \"controllerKeyId\" FROM identifier WHERE did = 'did:cheqd:testnet:your-did';"
   ```

2. **Check key relationship**:
   ```bash
   docker compose exec postgres psql -U postgres -d originvault -c \
     "SELECT kid, \"identifierDid\", \"privateKeyHex\" IS NOT NULL as has_private FROM key WHERE \"identifierDid\" = 'did:cheqd:testnet:your-did';"
   ```

3. **Run verification script**:
   ```bash
   cd tools/dev-cluster/scripts/tests
   TEST_DID="did:cheqd:testnet:your-did" node verify-did-in-veramo.js
   ```

4. **Test credential signing**: Try to issue a credential - if it fails with "must be a DID managed by this agent", the key relationship is wrong.

## 🛠️ If It Doesn't Work

If `ove init` runs but credential signing still fails:

1. **Check the error**: Look for "credential.issuer must be a DID managed by this agent"
2. **Run verification script**: This will tell you exactly what's wrong
3. **Fix key relationship**: Update `controllerKeyId` to use DID-based format:
   ```sql
   UPDATE identifier 
   SET "controllerKeyId" = did || '#key-1'
   WHERE did = 'did:cheqd:testnet:your-did';
   ```
4. **Re-test**: Run verification script again

## 📝 Summary

**Will `ove init` work?** 
- ✅ **Yes, for import**: The DID will be imported into the database
- ❓ **Maybe, for signing**: Depends on key relationship format matching Veramo's expectations

**Recommendation**: 
1. Run `ove init`
2. Immediately run the verification script to check if Veramo can retrieve the DID
3. If it fails, fix the `controllerKeyId` format and re-test

The tests we created will catch this issue before credential signing fails.

