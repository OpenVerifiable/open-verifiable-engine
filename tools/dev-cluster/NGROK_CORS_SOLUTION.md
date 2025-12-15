# Ngrok CORS Solution (Paid Plan)

## Problem

Presigned URLs signed for ngrok domains fail when proxied through nginx because the Host header changes, invalidating the AWS signature.

## Solution: Use Ngrok's Built-in CORS Headers

Since you have ngrok paid plan, use ngrok's `responseHeaders` feature instead of nginx proxy.

### Configuration

**File**: `apps/server-cloud/src/server.ts` (already configured at line 306-312)

```typescript
s3Options.responseHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': 'ETag, x-amz-server-side-encryption, x-amz-request-id, x-amz-id-2',
  'Access-Control-Max-Age': '3600',
};
```

### Required Changes

1. **Use direct S3 port (8333)** instead of nginx proxy (8334):
   ```bash
   cd tools/dev-cluster
   docker-compose exec -e VAULT_TOKEN=dev-root-token vault \
     vault kv put kv/ove/config/public/OVE_S3_ENDPOINT value="http://s3:8333"
   ```

2. **Update ngrok tunnel to port 8333** (change back in server.ts):
   ```typescript
   addr: 8333,  // Direct S3, not CORS proxy
   ```

3. **Restart backend** to apply changes

### Why This Works

- Ngrok adds CORS headers at the edge (paid plan feature)
- Presigned URLs are signed for ngrok domain
- No proxy in between to modify Host headers
- Signature validation succeeds

### Alternative: Sign for Localhost

If ngrok CORS headers don't work, sign presigned URLs for `localhost:8333` instead of ngrok domain. This requires NOT using ngrok for S3 tunnel and configuring frontend to use localhost during development.

## Testing

After switching back to port 8333:

```bash
curl -i -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  https://open-verifiable-storage.ngrok.app/uploads/test.txt
```

Should return ngrok CORS headers if configured properly.


