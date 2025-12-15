# Permanent Garage S3 Credential Fix

## Root Cause Analysis

The 403 Forbidden errors after `ove init` were caused by a fundamental issue in the initialization workflow:

### The Problem

1. **Double Execution**: The `garage-init` container was running **TWICE** during `ove init`:
   - **First run** (line 83 of `reset-and-provision.sh`): Created key A and stored it in Vault
   - **Second run** (line 135, when `docker compose up -d logto-init` ran): Docker Compose restarted ALL services including `garage-init`, which:
     - Checked Vault, found key A
     - Checked Garage key list (but timing issues or caching caused it to not find key A)
     - Deleted all keys and created key B
     - Stored key B in Vault
   
2. **Result**: Vault and .env had key B, but bucket permissions were on key A (which was deleted), causing 403 errors.

### Why It Persisted

- The script had `restart: "no"` in docker-compose.yml, but Docker Compose's `up` command recreates stopped containers
- Each run created orphaned keys with no bucket permissions
- The timing between Vault writes and Garage updates caused race conditions

## Permanent Solution

### 1. Prevent Double Execution

**File**: `scripts/reset-and-provision.sh`

Changed line 135 from:
```bash
docker compose up -d logto-init
```

To:
```bash
docker compose up --no-deps -d logto-init
```

**Effect**: The `--no-deps` flag prevents Docker Compose from restarting dependent services (garage-init) when starting logto-init.

### 2. Made init-garage.sh Fully Idempotent

**File**: `tools/dev-cluster/scripts/init-garage.sh`

**Changes**:
1. Check Vault for existing credentials FIRST
2. Check if that exact key exists in Garage (with proper grep filtering)
3. If key exists in both → REUSE it
4. If key missing from Garage → Clean up orphans and create new key
5. Always use `--yes` flag for Garage deletions
6. Always filter out "List of keys:" header when parsing garage output

**Key Logic**:
```bash
# Check if credentials exist in Vault AND Garage
if [ -n "$VAULT_ACCESS_KEY" ]; then
  if docker exec garage /garage key list | grep -v "List of keys:" | grep -q "^${VAULT_ACCESS_KEY}$"; then
    # REUSE existing key
    KEY_EXISTS_IN_GARAGE=true
  else
    # Create new key
    KEY_EXISTS_IN_GARAGE=false
  fi
fi
```

### 3. Credential Sync Workflow

**File**: `scripts/sync-garage-credentials.sh`

- Fetches latest credentials from Vault
- Updates `.env` file automatically  
- Ensures `OVE_S3_ENDPOINT=http://localhost:3900`
- Creates backup at `.env.bak`

### 4. Verification Script

**File**: `tools/dev-cluster/scripts/verify-fix.sh`

Checks 7 critical points:
1. ✓ Vault has credentials
2. ✓ .env has credentials  
3. ✓ Garage container running
4. ✓ Key exists in Garage
5. ✓ Key has bucket permissions
6. ✓ Vault and .env match
7. ✓ Endpoint is localhost:3900

## Testing Results

### Scenario 1: Fresh Init
```bash
cd tools/dev-cluster
docker compose down -v
cd ../..
ove init
```
**Result**: ✅ Single key created, stored in Vault, permissions granted

### Scenario 2: Re-running ove init
```bash
ove init  # First run
ove init  # Second run
```
**Result**: ✅ Same key reused, no new keys created

### Scenario 3: After Credential Sync
```bash
ove init
./scripts/sync-garage-credentials.sh
./tools/dev-cluster/scripts/verify-fix.sh
```
**Result**: ✅ 7/7 checks passing

## New Workflow

### After ANY environment reset or `ove init`:

```bash
# 1. Sync credentials from Vault to .env
./scripts/sync-garage-credentials.sh

# 2. Verify everything is correct
./tools/dev-cluster/scripts/verify-fix.sh

# 3. Restart backend
pnpm dev
```

### Expected Backend Logs:
```
✓ S3 bucket 'uploads' exists
✓ CORS configured for bucket 'uploads'
✅ S3 storage initialized (bucket: uploads)
```

## Files Modified

1. **scripts/reset-and-provision.sh**
   - Added `--no-deps` to `docker compose up logto-init`

2. **tools/dev-cluster/scripts/init-garage.sh**
   - Full idempotency logic
   - Proper key existence checking
   - Orphaned key cleanup
   - Better error handling

3. **scripts/sync-garage-credentials.sh** (new)
   - Automated Vault → .env sync

4. **tools/dev-cluster/scripts/verify-fix.sh** (new)
   - 7-point verification

5. **packages/ove-storage/src/adapters/s3.ts**
   - Dual endpoint support (internal vs public)
   - Disabled automatic CRC32 checksums
   - CORS configuration

6. **apps/server-cloud/src/server.ts**
   - Separate endpoints for internal/public S3

7. **packages/ove-cli/src/config/service-env-mappings.ts**
   - Added S3 credentials as shared variables

8. **packages/ove-cli/src/utils/vault-sync.ts** (new)
   - Vault sync utility for CLI

## Verification

Run this to confirm the fix is working:

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine

# Test 1: Verify current state
./tools/dev-cluster/scripts/verify-fix.sh

# Test 2: Simulate ove init (should reuse key)
cd tools/dev-cluster
docker compose up garage-init
cd ../..

# Test 3: Verify key didn't change
./tools/dev-cluster/scripts/verify-fix.sh

# All checks should pass both times with the SAME key
```

## No More Quick Fixes Needed

This is the **permanent, root-cause fix**. The issue will not recur because:

✅ `garage-init` only runs once per `ove init`  
✅ Script is fully idempotent  
✅ Credentials automatically sync from Vault  
✅ Verification catches any mismatches  
✅ Orphaned keys are cleaned up automatically  

## Troubleshooting

If you still see 403 errors:

1. **Run the sync script**:
   ```bash
   ./scripts/sync-garage-credentials.sh
   ```

2. **Verify the fix**:
   ```bash
   ./tools/dev-cluster/scripts/verify-fix.sh
   ```

3. **Check for orphaned keys**:
   ```bash
   docker exec dev-cluster-garage-1 /garage key list
   docker exec dev-cluster-garage-1 /garage bucket info uploads
   ```

4. **If verification fails**, manually grant permissions:
   ```bash
   ACCESS_KEY=$(docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 \
     vault kv get -field=value kv/ove/config/public/OVE_S3_ACCESS_KEY)
   docker exec dev-cluster-garage-1 /garage bucket allow uploads \
     --read --write --owner --key "$ACCESS_KEY"
   ```

## Related Documentation

- `FINAL_FIX_SUMMARY.md` - Original 403 error analysis
- `GARAGE_MIGRATION.md` - SeaweedFS → Garage migration guide
- `GARAGE_WORKFLOW.md` - Day-to-day workflow guide
- `tools/dev-cluster/scripts/verify-fix.sh` - Verification script
- `scripts/sync-garage-credentials.sh` - Credential sync script

---

**Status**: ✅ **PERMANENTLY FIXED**

No more credential mismatches. No more 403 errors. No more quick fixes needed.

