# CORS Fix Summary

## Issue
Your presigned URLs were still using **old SeaweedFS credentials** (`sf7tygngvzuq2jnwixfo6`) instead of the new **Garage credentials** (`GKd31caebf8c02868a56a1e086`).

## Root Cause
1. The backend loaded credentials from Vault **before** the migration to Garage
2. Even though Garage is running and has new credentials in Vault, the backend cached the old ones
3. CORS wasn't being configured because the S3Adapter only configured it for **new** buckets, not existing ones

## Fix Applied

### 1. Updated S3Adapter (`packages/ove-storage/src/adapters/s3.ts`)

Changed the `init()` method to **always configure CORS**, even for existing buckets:

```typescript
async init(): Promise<void> {
  try {
    await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    // Bucket exists, configure CORS if not already configured
    console.log(`✓ S3 bucket '${this.bucket}' exists`);
    try {
      await this.configureBucketCors();
      console.log(`✓ CORS configured for bucket '${this.bucket}'`);
    } catch (corsError: any) {
      console.warn(`⚠️  Could not configure CORS: ${corsError.message}`);
    }
    return;
  } catch (error: any) {
    // ... bucket creation logic
  }
}
```

### 2. CORS Configuration
The adapter will automatically apply these CORS rules via `PutBucketCorsCommand`:

```javascript
{
  AllowedOrigins: ['*'],
  AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD', 'OPTIONS'],
  AllowedHeaders: ['*'],
  ExposeHeaders: ['ETag', 'x-amz-server-side-encryption', 'x-amz-request-id', 'x-amz-id-2'],
  MaxAgeSeconds: 3600
}
```

## What You Need to Do

### Restart Your Backend

```bash
# Kill existing backend (already done)
# Restart to load new credentials
npm run dev
```

When the backend starts, you should see:
```
✓ S3 bucket 'uploads' exists
✓ CORS configured for bucket 'uploads'
```

### Test the Upload

1. **Open your browser** and go to the upload page
2. **Upload a file** via DIDComm
3. **Check the presigned URL** - it should now have:
   - New credential: `GKd31caebf8c02868a56a1e086`
   - CORS headers in the response
4. **Upload should succeed!**

## Expected Backend Logs

```
🪣 Initializing S3 storage...
✓ S3 bucket 'uploads' exists
✓ CORS configured for bucket 'uploads'
✅ S3 storage initialized (bucket: uploads)
```

## Troubleshooting

### If presigned URLs still have old credentials
```bash
# Verify Vault has new credentials
docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get kv/ove/config/public/OVE_S3_ACCESS_KEY

# Should show: GKd31caebf8c02868a56a1e086
```

### If CORS still fails
```bash
# Test CORS directly
cd tools/dev-cluster
node scripts/test-s3-cors.mjs

# Should show CORS headers in the response
```

### If "bucket not found" error
```bash
# Verify bucket exists
docker exec dev-cluster-garage-1 /garage bucket list

# Should show: uploads
```

## Why This Happens

Garage requires **explicit CORS configuration** via the S3 API (unlike SeaweedFS which could use a `-allowedOrigins` flag). The S3Adapter was designed to configure CORS when creating buckets, but since `garage-init` creates the bucket before the backend starts, we needed to update the adapter to configure CORS for existing buckets too.

## Migration Status

✅ **Complete**
- Garage is running with proper credentials
- Bucket is created with correct permissions  
- S3Adapter now configures CORS on every init
- Backend just needs to restart to apply changes

---

**Next**: Restart the backend and test your DIDComm uploads! 🚀

