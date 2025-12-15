# Garage S3 Credential Sync Workflow

## Problem

After running `ove init` or resetting the development environment, Garage generates new S3 credentials and stores them in Vault. However, the `.env` file still contains old credentials, causing 403 Forbidden errors when the backend tries to access S3.

## Solution

A sync script has been created to automatically pull the latest credentials from Vault and update your `.env` file.

## Usage

### After `ove init` or Environment Reset

Run this command to sync credentials:

```bash
./scripts/sync-garage-credentials.sh
```

This will:
1. Fetch the latest S3 access key and secret key from Vault
2. Update your `.env` file with the correct credentials
3. Ensure `OVE_S3_ENDPOINT` is set to `http://localhost:3900` (for internal operations)
4. Create a backup at `.env.bak`

### Manual Sync

If you ever suspect your S3 credentials are out of sync:

```bash
# 1. Sync credentials from Vault
./scripts/sync-garage-credentials.sh

# 2. Verify everything is correct
./tools/dev-cluster/scripts/verify-fix.sh

# 3. Restart your backend
pnpm dev
```

### What Gets Synced

The script syncs three critical variables from Vault:
- `OVE_S3_ACCESS_KEY` - Garage access key ID (e.g., `GKe90411e0fb3069fe5a9e90be`)
- `OVE_S3_SECRET_KEY` - Garage secret key
- `OVE_S3_ENDPOINT` - Internal S3 endpoint (`http://localhost:3900`)

### Vault Paths

The credentials are stored in Vault at:
- `kv/ove/config/public/OVE_S3_ACCESS_KEY`
- `kv/ove/config/OVE_S3_SECRET_KEY`
- `kv/ove/config/public/OVE_S3_ENDPOINT`

These are automatically populated by the `garage-init` Docker service during cluster initialization.

## Verification

After syncing, you can verify everything is configured correctly:

```bash
./tools/dev-cluster/scripts/verify-fix.sh
```

This checks:
1. ✓ Vault has valid credentials
2. ✓ .env has the same credentials
3. ✓ Garage container is running
4. ✓ The key exists in Garage
5. ✓ The key has bucket permissions
6. ✓ Vault and .env match
7. ✓ Endpoint is set to localhost:3900

All checks should pass (7/7) before starting the backend.

## S3 Endpoint Configuration

The backend now uses **dual endpoints**:
- **Internal**: `http://localhost:3900` - Used for HeadBucket, CreateBucket, CORS config
- **Public**: `https://open-verifiable-storage.ngrok.app` - Used for presigned URLs (browser uploads)

This separation ensures:
- The backend can access Garage directly on localhost (fast, no network overhead)
- Presigned URLs use the public ngrok URL for browser access

## Troubleshooting

### 403 Forbidden Errors

If you see `HeadBucket failed: 403` errors:

1. **Check if credentials are synced**:
   ```bash
   ./scripts/sync-garage-credentials.sh
   ```

2. **Verify permissions**:
   ```bash
   docker exec dev-cluster-garage-1 /garage bucket info uploads
   ```
   You should see your access key with `RWO` permissions.

3. **Check Garage keys**:
   ```bash
   docker exec dev-cluster-garage-1 /garage key list
   ```
   Your access key from Vault should be listed.

### Vault Not Accessible

If the sync script fails with "Vault is not accessible":

1. Ensure the dev cluster is running:
   ```bash
   pnpm dev:infra
   ```

2. Check Vault status:
   ```bash
   docker ps | grep vault
   docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault status
   ```

### Keys Don't Match

If Vault and .env have different keys:

1. Always trust Vault as the source of truth
2. Run the sync script to update .env
3. Restart the backend

## Integration with `ove init`

The sync functionality has been integrated into the `ove init` workflow via:
- **Shared variables**: S3 credentials are now part of `service-env-mappings.ts`
- **Vault sync utility**: New `utils/vault-sync.ts` module
- **Auto-sync on init**: `ove init` now automatically syncs S3 credentials from Vault

However, due to TypeScript compilation issues in the CLI, the standalone script is the recommended approach for now.

## Related Documentation

- `FINAL_FIX_SUMMARY.md` - Complete fix for 403 errors
- `GARAGE_MIGRATION.md` - Migration guide from SeaweedFS to Garage
- `tools/dev-cluster/scripts/verify-fix.sh` - Verification script
- `tools/dev-cluster/scripts/init-garage.sh` - Garage initialization script

## Quick Reference

```bash
# After ove init or environment reset
./scripts/sync-garage-credentials.sh

# Verify configuration
./tools/dev-cluster/scripts/verify-fix.sh

# Restart backend
pnpm dev
```

That's it! Your S3 credentials should now stay in sync. 🎉
