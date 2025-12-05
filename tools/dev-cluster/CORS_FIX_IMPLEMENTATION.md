# CORS Fix Implementation for SeaweedFS S3 Presigned URLs

## Problem
Browser uploads to SeaweedFS S3 presigned URLs were failing because SeaweedFS doesn't return CORS headers by default, causing browsers to block cross-origin requests.

## Solution Implemented

We've implemented a **three-layer approach** to ensure CORS is always configured:

### Layer 1: Command-Line Flag (Primary)
- **Location**: `docker-compose.yml` - S3 service command
- **Implementation**: Added `-allowedOrigins=*` flag to SeaweedFS S3 service
- **Pros**: Simple, built-in, works immediately
- **Status**: ✅ Implemented

### Layer 2: S3 API Configuration Service (Fallback)
- **Location**: `docker-compose.yml` - `s3-cors-config` service
- **Implementation**: Node.js script that configures CORS via S3 `PutBucketCorsCommand` API
- **Script**: `tools/dev-cluster/scripts/configure-s3-cors.js`
- **Pros**: Standard S3 approach, works with any S3-compatible client
- **Status**: ✅ Implemented

### Layer 3: Automatic CORS on Bucket Creation (Runtime)
- **Location**: `packages/ove-storage/src/adapters/s3.ts`
- **Implementation**: `S3Adapter.init()` now configures CORS when creating new buckets
- **Method**: `configureBucketCors()` - uses `PutBucketCorsCommand`
- **Pros**: Ensures CORS is always configured, even for dynamically created buckets
- **Status**: ✅ Implemented

## Files Modified

1. **`tools/dev-cluster/docker-compose.yml`**
   - Added `-allowedOrigins=*` to S3 service command
   - Added `s3-cors-config` service for API-based CORS configuration

2. **`tools/dev-cluster/scripts/configure-s3-cors.js`**
   - Enhanced to support both Vault and environment variable credentials
   - Made bucket name configurable via `OVE_S3_BUCKET` environment variable
   - Improved error handling and logging

3. **`packages/ove-storage/src/adapters/s3.ts`**
   - Added `PutBucketCorsCommand` import
   - Added `configureBucketCors()` private method
   - Updated `init()` to configure CORS after bucket creation

## CORS Configuration Details

The CORS rules configured allow:
- **Origins**: `*` (all origins - can be restricted in production)
- **Methods**: `GET`, `PUT`, `POST`, `DELETE`, `HEAD`, `OPTIONS`
- **Headers**: `*` (all headers)
- **Exposed Headers**: `ETag`, `x-amz-server-side-encryption`, `x-amz-request-id`, `x-amz-id-2`
- **Max Age**: `3600` seconds (1 hour)

## Testing

### Quick Verification
Run the CORS verification script:
```bash
cd tools/dev-cluster
./scripts/verify-cors.sh
```

This will test:
- OPTIONS preflight request for CORS headers
- Bucket accessibility
- Provide troubleshooting guidance

### Manual Test
1. **Restart services** to apply CORS configuration:
   ```bash
   docker-compose down
   docker-compose up -d
   ```

2. **Check S3 service logs** for CORS configuration:
   ```bash
   docker-compose logs s3 | grep -i cors
   docker-compose logs s3-cors-config
   ```

3. **Verify CORS on localhost** (bypass ngrok):
   ```bash
   curl -X OPTIONS \
     -H "Origin: http://localhost:5173" \
     -H "Access-Control-Request-Method: PUT" \
     -v \
     http://localhost:8333/uploads/test.txt
   ```
   Should return `Access-Control-Allow-Origin: *` header

4. **Test through ngrok** (if using):
   ```bash
   curl -X OPTIONS \
     -H "Origin: http://localhost:5173" \
     -H "Access-Control-Request-Method: PUT" \
     -v \
     https://open-verifiable-storage.ngrok.app/uploads/test.txt
   ```

5. **Upload a file via the frontend** and verify no CORS errors in browser console

### Verify CORS Headers
```bash
# Test OPTIONS request (preflight)
curl -X OPTIONS \
  -H "Origin: http://localhost:3000" \
  -H "Access-Control-Request-Method: PUT" \
  -v \
  http://localhost:8333/uploads/test.txt

# Should return:
# Access-Control-Allow-Origin: *
# Access-Control-Allow-Methods: GET, PUT, POST, DELETE, HEAD, OPTIONS
```

## Production Considerations

For production environments:
1. **Restrict Origins**: Change `AllowedOrigins: ['*']` to specific domains:
   ```typescript
   AllowedOrigins: ['https://yourdomain.com', 'https://app.yourdomain.com']
   ```

2. **Restrict Methods**: Only allow necessary methods (typically `GET`, `PUT`, `OPTIONS`)

3. **Security Headers**: Consider adding security-related headers to `ExposeHeaders`

4. **Environment Variables**: Use secure credential management (Vault, secrets manager)

## Troubleshooting

### CORS Still Not Working with Ngrok

**If you're using ngrok and still seeing CORS errors**, this is likely because:

1. **Ngrok free tier doesn't modify response headers**: Ngrok passes through headers from the backend, but if SeaweedFS isn't setting them correctly, ngrok won't add them.

2. **Solution Options**:
   - **Option A (Recommended)**: Ensure SeaweedFS CORS is properly configured:
     - Verify `-allowedOrigins=*` flag is in docker-compose.yml
     - Check `s3-cors-config` service logs to confirm CORS API configuration succeeded
     - Test CORS directly on localhost:8333 (bypass ngrok) to verify SeaweedFS is working
   
   - **Option B**: Use ngrok paid plan with response header modification:
     - Configure ngrok edge to add CORS headers
     - This requires ngrok paid account with edge features
   
   - **Option C**: Proxy S3 requests through backend:
     - Instead of direct browser-to-S3 uploads, proxy through backend API
     - Backend adds CORS headers before forwarding to S3
     - Less efficient but works with any ngrok tier

3. **Verify SeaweedFS CORS is working**:
   ```bash
   # Test CORS on localhost (bypass ngrok)
   curl -X OPTIONS \
     -H "Origin: http://localhost:5173" \
     -H "Access-Control-Request-Method: PUT" \
     -v \
     http://localhost:8333/uploads/test.txt
   
   # Should return Access-Control-Allow-Origin header
   ```

### CORS Still Not Working (General)
1. **Check S3 service logs**: Verify `-allowedOrigins=*` flag is present
2. **Check s3-cors-config logs**: Verify CORS API configuration succeeded
3. **Verify bucket exists**: CORS can only be configured on existing buckets
4. **Check ngrok proxy**: If using ngrok, test directly on localhost first

### Common Issues
- **"Bucket not found"**: Ensure bucket is created before configuring CORS
- **"Access denied"**: Verify S3 credentials have admin permissions
- **"Connection refused"**: Ensure S3 service is running and accessible
- **"CORS header missing" with ngrok**: SeaweedFS CORS may not be configured, or ngrok is stripping headers (see ngrok section above)

## Related Documentation
- [Presigned Upload Implementation](./PRESIGNED_UPLOAD_IMPLEMENTATION.md)
- [SeaweedFS S3 Documentation](https://github.com/seaweedfs/seaweedfs/wiki/S3-API)

