# CORS Proxy Solution for SeaweedFS S3

## Problem

SeaweedFS 4.00 `-allowedOrigins` flag **validates** origins but **doesn't add CORS headers** to responses. This causes browser CORS errors even though the flag is configured.

## Solution: Nginx CORS Proxy

We've added an nginx reverse proxy that:
1. Sits in front of SeaweedFS S3 (port 8333)
2. Adds CORS headers to all responses
3. Handles OPTIONS preflight requests
4. Proxies all requests to SeaweedFS

### Architecture

```
Browser → Nginx (port 8334) → SeaweedFS S3 (port 8333)
          [Adds CORS headers]
```

### Configuration

**File**: `tools/dev-cluster/nginx/s3-cors.conf`
- Listens on port 8334
- Adds CORS headers to all responses
- Proxies to SeaweedFS S3 on port 8333
- Handles OPTIONS preflight with 204 response

**Docker Service**: `s3-cors-proxy`
- Uses `nginx:alpine` image
- Exposes port 8334
- Mounts config file as read-only

## Usage

### Local Development

Use port **8334** instead of 8333 for S3 uploads:

```bash
# Set in environment or Vault
OVE_S3_ENDPOINT=http://localhost:8334
```

### With Ngrok

Update ngrok S3 tunnel to point to port **8334** instead of 8333:

**File**: `apps/server-cloud/src/server.ts` (around line 294)
```typescript
const s3Options: any = {
  addr: 8334,  // Changed from 8333 to 8334 (CORS proxy)
  authtoken: authtoken,
};
```

Then presigned URLs will use the ngrok domain which points to the CORS proxy.

## Testing

### Test CORS on localhost

```bash
# OPTIONS preflight
curl -i -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  http://localhost:8334/uploads/test.txt

# Should return:
# HTTP/1.1 204 No Content
# Access-Control-Allow-Origin: *
# Access-Control-Allow-Methods: GET, PUT, POST, DELETE, HEAD, OPTIONS
```

### Test PUT request

```bash
echo "test content" > test.txt
curl -i -X PUT \
  -H "Origin: http://localhost:5173" \
  -H "Content-Type: text/plain" \
  --data-binary @test.txt \
  http://localhost:8334/uploads/test-file.txt

# Should return CORS headers in response
```

### Verify with test script

```bash
cd tools/dev-cluster
OVE_S3_ENDPOINT=http://localhost:8334 ./scripts/test-cors-comprehensive.sh
```

## Configuration Changes Required

1. **Update S3 endpoint** to use port 8334:
   - In Vault: `OVE_S3_ENDPOINT=http://localhost:8334`
   - Or in environment: `OVE_S3_ENDPOINT=http://localhost:8334`

2. **Update ngrok tunnel** to tunnel port 8334:
   - Edit `apps/server-cloud/src/server.ts` line ~294
   - Change `addr: 8333` to `addr: 8334`

3. **Restart services**:
   ```bash
   docker-compose restart s3-cors-proxy
   # Restart backend to pick up new ngrok tunnel port
   ```

## Why This Works

1. **Nginx adds CORS headers** - Even though SeaweedFS doesn't, nginx does
2. **Transparent proxy** - SeaweedFS doesn't know the difference
3. **Preserves presigned URL signatures** - nginx passes through all headers and parameters
4. **Works with ngrok** - ngrok forwards headers from nginx

## Performance Impact

Minimal - nginx is extremely lightweight and adds <1ms overhead.

## Alternative: Direct SeaweedFS CORS (Not Working)

We tried:
- ✅ `-allowedOrigins=*` flag - validates origins but doesn't add headers
- ✅ S3 API `PutBucketCorsCommand` - SeaweedFS may not support this
- ❌ Both approaches don't add CORS headers to responses

The nginx proxy is the most reliable solution.

## Related Documentation

- [CORS Fix Implementation](./CORS_FIX_IMPLEMENTATION.md)
- [CORS Testing Guide](./CORS_TESTING.md)


