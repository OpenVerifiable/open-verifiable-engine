# CORS Testing Guide

This guide provides manual testing steps to verify CORS configuration for SeaweedFS S3 uploads.

## Prerequisites

- SeaweedFS S3 service running on `http://localhost:8333`
- Bucket named `uploads` exists
- CORS configuration applied (via `-allowedOrigins=*` flag or S3 API)

## Testing on Localhost

### Test 1: OPTIONS Preflight Request

Test if CORS preflight requests are handled correctly:

```bash
curl -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type" \
  -v \
  http://localhost:8333/uploads/test.txt
```

**Expected Response:**
- HTTP 200 or 204 status
- `Access-Control-Allow-Origin: *` header
- `Access-Control-Allow-Methods: GET, PUT, POST, DELETE, HEAD, OPTIONS` header
- `Access-Control-Allow-Headers: *` header

**If CORS headers are missing:**
1. Check S3 service logs: `docker-compose logs s3 | grep -i cors`
2. Verify `-allowedOrigins=*` flag is in docker-compose.yml
3. Check s3-cors-config service logs: `docker-compose logs s3-cors-config`

### Test 2: PUT Request with CORS

Test if actual PUT requests work with CORS:

```bash
# Create a test file first
echo "test content" > test.txt

curl -X PUT \
  -H "Origin: http://localhost:5173" \
  -H "Content-Type: text/plain" \
  --data-binary @test.txt \
  -v \
  http://localhost:8333/uploads/test.txt
```

**Expected Response:**
- HTTP 200 status
- `Access-Control-Allow-Origin: *` header in response

### Test 3: Verify Bucket Accessibility

Check if the bucket is accessible:

```bash
curl -v http://localhost:8333/uploads/
```

**Expected Response:**
- HTTP 200, 403, or 404 (any of these indicates the service is running)
- If you get connection refused, the S3 service is not running

## Testing Through Ngrok

If using ngrok, test the public URL:

### Test 4: OPTIONS Request via Ngrok

```bash
curl -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type" \
  -v \
  https://open-verifiable-storage.ngrok.app/uploads/test.txt
```

**Expected Response:**
- Same as Test 1, but through ngrok tunnel
- If CORS headers are missing here but present on localhost, ngrok may not be forwarding headers

### Test 5: PUT Request via Ngrok

```bash
curl -X PUT \
  -H "Origin: http://localhost:5173" \
  -H "Content-Type: text/plain" \
  --data-binary @test.txt \
  -v \
  https://open-verifiable-storage.ngrok.app/uploads/test.txt
```

## Troubleshooting

### CORS Headers Missing on Localhost

1. **Check SeaweedFS S3 service configuration:**
   ```bash
   docker-compose logs s3 | grep -i "allowedOrigins\|cors"
   ```

2. **Verify CORS API configuration:**
   ```bash
   docker-compose logs s3-cors-config
   ```

3. **Restart services:**
   ```bash
   docker-compose restart s3
   docker-compose up -d s3-cors-config
   ```

### CORS Headers Missing via Ngrok

If localhost works but ngrok doesn't:

1. **Verify ngrok paid plan is active** - Response header modification requires paid plan
2. **Check ngrok configuration** in `apps/server-cloud/src/server.ts`
3. **Test ngrok tunnel directly:**
   ```bash
   curl -v https://open-verifiable-storage.ngrok.app/
   ```

### Browser Console Errors

If browser shows CORS errors:

1. **Check the exact error message** - it will indicate which header is missing
2. **Verify the Origin header** matches what the server expects
3. **Check browser network tab** - look at the OPTIONS preflight request
4. **Verify presigned URL** - ensure it points to the correct S3 endpoint

## Automated Testing

Use the verification script:

```bash
cd tools/dev-cluster
./scripts/verify-cors.sh
```

This script automatically tests:
- OPTIONS preflight request
- Bucket accessibility
- Provides troubleshooting guidance

## Expected Behavior

After proper CORS configuration:

1. ✅ OPTIONS requests return CORS headers
2. ✅ PUT requests return CORS headers
3. ✅ Browser uploads succeed without CORS errors
4. ✅ Presigned URLs work for direct S3 uploads

## Related Documentation

- [CORS Fix Implementation](./CORS_FIX_IMPLEMENTATION.md)
- [Presigned Upload Implementation](../apps/server-cloud/PRESIGNED_UPLOAD_IMPLEMENTATION.md)


