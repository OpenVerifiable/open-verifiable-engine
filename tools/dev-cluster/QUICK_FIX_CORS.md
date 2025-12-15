# Quick Fix for CORS Issue

## Problem Solved

SeaweedFS `-allowedOrigins` flag only validates origins but doesn't add CORS headers to responses. We've added an nginx reverse proxy that adds CORS headers.

## Solution: Use Port 8334 (CORS Proxy)

### What Changed

- **Port 8333**: Direct SeaweedFS S3 (no CORS headers)
- **Port 8334**: Nginx proxy → adds CORS headers → forwards to S3

### Immediate Action Required

Update S3 endpoint to use the CORS proxy port:

```bash
cd tools/dev-cluster

# Update Vault configuration
docker-compose exec -e VAULT_TOKEN=dev-root-token vault \
  vault kv put kv/ove/config/public/OVE_S3_ENDPOINT value="http://s3-cors-proxy:8334"

# Restart backend to pick up new configuration
# (If backend is running in docker-compose, restart it)
# (If running locally, stop and restart: pnpm --filter @ove/server-cloud dev)
```

### Verify CORS Works

```bash
# Test OPTIONS preflight
curl -i -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  http://localhost:8334/uploads/test.txt

# Should return:
# HTTP/1.1 204 No Content
# Access-Control-Allow-Origin: *
# Access-Control-Allow-Methods: GET, PUT, POST, DELETE, HEAD, OPTIONS
```

## What This Fixes

1. ✅ **Duplicate path** - Changed from `/uploads/uploads/...` to `/uploads/didcomm/...`
2. ✅ **Snowflake IDs** - Using snowflake IDs instead of timestamp+random
3. ✅ **CORS headers** - Nginx proxy adds headers that SeaweedFS doesn't

## Result

Browser uploads will now work because:
- Presigned URLs point to port 8334 (CORS proxy)
- Nginx adds CORS headers to all responses
- OPTIONS preflight requests work
- PUT requests have CORS headers
- Ngrok tunnels port 8334 (already configured in server.ts)

## Testing After Configuration Update

1. Upload a file via the frontend
2. Check browser network tab - presigned URL should use port 8334 or ngrok URL
3. Check response headers - should have `Access-Control-Allow-Origin: *`
4. Upload should succeed without CORS errors

## Files Modified

- `docker-compose.yml` - Added s3-cors-proxy service
- `nginx/s3-cors.conf` - Nginx CORS proxy configuration
- `apps/server-cloud/src/server.ts` - Ngrok tunnel uses port 8334
- `apps/server-cloud/src/handlers/didcomm-handlers.ts` - Fixed objectKey path, added snowflake IDs
- `env.example` - Updated default S3 endpoint to port 8334

## Documentation

- [CORS Proxy Solution](./CORS_PROXY_SOLUTION.md) - Detailed explanation
- [Configuration Update Required](./CONFIGURATION_UPDATE_REQUIRED.md) - This file
- [CORS Testing Guide](./CORS_TESTING.md) - Manual testing instructions


