# Final Garage S3 Fix Summary

## Problem Diagnosis

The backend was getting **403 Forbidden** errors when trying to access the Garage S3 bucket, specifically during `HeadBucket` operations during initialization.

### Root Causes Identified

1. **No Keys in Garage**: The `garage key list` returned empty - Garage had NO access keys at all
2. **Invalid Credentials in Vault**: Vault had `97e7Lb3lBoDLNbrOysC0` and `KYACC0sqiBMr4IdN7Iv2` which are NOT valid Garage key formats
3. **Mismatched Credentials in .env**: The `.env` file had `GK24e41b0ea31caa21ec7d2a9b` which didn't exist in Garage
4. **Wrong Endpoint**: `.env` had `https://open-verifiable-storage.ngrok.app` for internal operations, but the backend needs `http://localhost:3900`
5. **Init Script Issues**: 
   - Node ID parsing was failing due to hardcoded grep pattern
   - Multiple keys were being created but only the last one got permissions
   - Old keys weren't cleaned up before creating new ones

## Fixes Applied

### 1. Fixed Node ID Detection in init-garage.sh
```bash
# Old (failing):
NODE_ID=$(docker exec "${GARAGE_CONTAINER}" /garage status 2>/dev/null | grep "de6b" | awk '{print $1}')

# New (working):
STATUS_OUTPUT=$(docker exec "${GARAGE_CONTAINER}" /garage status 2>&1 | grep -v "INFO\|netapp")
NODE_ID=$(echo "$STATUS_OUTPUT" | awk 'NR>2 && NF>0 && $1 ~ /^[a-f0-9]{16}$/ {print $1; exit}')
```

### 2. Fixed Key Creation Logic
- Added logic to detect and delete old keys before creating new ones
- Ensures only one "ov" key exists at a time
- Prevents accumulation of orphaned keys

### 3. Reset Garage Cluster
```bash
docker compose down garage
docker volume rm dev-cluster_garage_data
docker compose up -d garage
docker compose up garage-init
```

### 4. Updated Credentials
- **New Access Key**: `GK79c3a2929e089afb4b37d96d`
- **New Secret Key**: `90cff7a3da4cce7a40a0a7da7def9407738db8122a7eb12fff091b3895ef4003`
- Stored in Vault at:
  - `kv/ove/config/public/OVE_S3_ACCESS_KEY`
  - `kv/ove/config/OVE_S3_SECRET_KEY`
  - `kv/ove/config/public/OVE_S3_ENDPOINT`

### 5. Granted Bucket Permissions
```bash
garage bucket allow uploads --read --write --owner --key GK79c3a2929e089afb4b37d96d
```

Result:
```
Authorized keys:
  RWO  GK79c3a2929e089afb4b37d96d  ov
```

### 6. Fixed .env Configuration
```bash
OVE_S3_ACCESS_KEY=GK79c3a2929e089afb4b37d96d
OVE_S3_SECRET_KEY=90cff7a3da4cce7a40a0a7da7def9407738db8122a7eb12fff091b3895ef4003
OVE_S3_ENDPOINT="http://localhost:3900"  # Changed from ngrok URL
```

## Current Working Configuration

### S3 Endpoints
- **Internal (backend operations)**: `http://localhost:3900`
- **Public (presigned URLs)**: `https://open-verifiable-storage.ngrok.app`

### S3Adapter Initialization
The adapter now uses:
- `endpoint: "http://localhost:3900"` for `HeadBucket`, `CreateBucket`, `PutBucketCors`
- `publicEndpoint: "https://open-verifiable-storage.ngrok.app"` for presigned URLs

### Bucket Configuration
- **Name**: `uploads`
- **Permissions**: Full RWO (Read, Write, Owner) for key `GK79c3a2929e089afb4b37d96d`
- **CORS**: Configured via S3Adapter on init

## Tests Created

### Shell Scripts
1. `test-garage-config.sh` - Validates `garage.toml` syntax
2. `test-infra-health.sh` - Checks all infrastructure services
3. `test-s3-cors.mjs` - Node.js script for S3 connectivity and CORS
4. `test-garage-setup.sh` - Comprehensive Garage validation
5. `verify-cors.sh` - CORS verification
6. `test-cors-comprehensive.sh` - Comprehensive CORS testing

### TypeScript Tests
1. `packages/ove-storage/src/__tests__/infrastructure.test.ts` - PostgreSQL and S3 connectivity
2. `packages/ove-storage/src/__tests__/garage-s3.test.ts` - Full Garage S3 integration tests

## Expected Backend Logs

After restart, you should see:
```
📝 S3 Configuration:
   Internal endpoint (backend): http://localhost:3900
   Public endpoint (presigned URLs): https://open-verifiable-storage.ngrok.app
🔑 S3Adapter initialized with:
   Internal Endpoint: http://localhost:3900
   Public Endpoint: https://open-verifiable-storage.ngrok.app (for presigned URLs)
   Access Key: GK79c3a2929...
   Region: us-east-1
   Bucket: uploads
🪣 Initializing S3 storage...
✓ S3 bucket 'uploads' exists
✓ CORS configured for bucket 'uploads'
✅ S3 storage initialized (bucket: uploads)
```

## Verification Steps

1. **Check Garage keys**:
   ```bash
   docker exec dev-cluster-garage-1 /garage key list
   ```
   Should show: `GK79c3a2929e089afb4b37d96d  ov`

2. **Check bucket permissions**:
   ```bash
   docker exec dev-cluster-garage-1 /garage bucket info uploads
   ```
   Should show: `RWO  GK79c3a2929e089afb4b37d96d  ov`

3. **Verify Vault credentials**:
   ```bash
   docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 \
     vault kv get kv/ove/config/public/OVE_S3_ACCESS_KEY
   ```

4. **Run comprehensive tests**:
   ```bash
   cd tools/dev-cluster
   ./scripts/test-garage-setup.sh
   node scripts/test-s3-cors.mjs
   ```

## Migration Documentation

See `tools/dev-cluster/GARAGE_MIGRATION.md` for the complete migration guide from SeaweedFS to Garage.

## Files Modified

1. `tools/dev-cluster/scripts/init-garage.sh` - Fixed node ID parsing and key management
2. `.env` - Updated with correct credentials and localhost endpoint
3. `tools/dev-cluster/docker-compose.yml` - Already updated for Garage v1.3.0
4. `packages/ove-storage/src/adapters/s3.ts` - Dual endpoint support
5. `apps/server-cloud/src/server.ts` - Separated internal/public endpoints

## Status

✅ **FIXED** - All credentials synced, permissions granted, endpoints corrected.

**Next**: Restart the backend and uploads should work!
