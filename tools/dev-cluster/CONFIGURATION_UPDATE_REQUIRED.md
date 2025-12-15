# Configuration Update Required for CORS Proxy

## CRITICAL: Update S3 Endpoint Configuration

The CORS proxy is now running on port **8334**. You MUST update your configuration to use this port instead of 8333.

## Required Configuration Changes

### 1. Update Vault Configuration

Run this command to update the S3 endpoint in Vault:

```bash
export VAULT_ADDR="http://localhost:8200"
export VAULT_TOKEN="dev-root-token"

# Update S3 endpoint to use CORS proxy port
vault kv put kv/ove/config/public/OVE_S3_ENDPOINT value="http://localhost:8334"
```

### 2. Restart Backend Server

After updating Vault, restart the backend server to pick up the new endpoint:

```bash
# If running via docker-compose:
docker-compose restart server-cloud

# If running via npm/pnpm:
# Stop the server and restart it
```

### 3. Verify Configuration

Check that the server is using port 8334:

```bash
# Check server logs for S3 endpoint
# Should show: OVE_S3_ENDPOINT set to: http://localhost:8334 (or ngrok URL)
```

## Testing

### Test CORS on the new endpoint

```bash
curl -i -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  http://localhost:8334/uploads/test.txt
```

**Expected output:**
```
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, PUT, POST, DELETE, HEAD, OPTIONS
Access-Control-Allow-Headers: *
```

### Test file upload

After restarting the backend with the new configuration:
1. Open the frontend
2. Upload a file
3. Check browser console - no CORS errors should appear
4. Verify the presigned URL uses port 8334 or the ngrok URL

## Why This Change is Necessary

- **SeaweedFS port 8333**: Direct S3 API (no CORS headers)
- **Nginx proxy port 8334**: Proxies to S3 and adds CORS headers
- **Browser requirements**: Must have CORS headers for cross-origin uploads

## Ngrok Configuration

If using ngrok, the tunnel will now point to port 8334 instead of 8333. This happens automatically if you've updated `apps/server-cloud/src/server.ts` as specified above.

The ngrok URL will be something like:
- `https://open-verifiable-storage.ngrok.app` → points to `localhost:8334` → proxies to S3:8333

## Troubleshooting

### Still seeing CORS errors?

1. Verify the endpoint is using port 8334:
   ```bash
   # Check Vault
   vault kv get kv/ove/config/public/OVE_S3_ENDPOINT
   
   # Should return: value=http://localhost:8334
   ```

2. Check nginx proxy is running:
   ```bash
   docker-compose ps s3-cors-proxy
   # Should show: Up
   ```

3. Test CORS directly:
   ```bash
   curl -i -X OPTIONS -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: PUT" http://localhost:8334/uploads/test.txt
   # Should see Access-Control headers
   ```

4. Check presigned URL in browser network tab:
   - Open browser developer tools
   - Go to Network tab
   - Upload a file
   - Check the presigned URL - it should use port 8334 or ngrok URL
   - Check response headers - should have `Access-Control-Allow-Origin: *`

## Summary

**Before**: `http://localhost:8333` → Direct S3 (no CORS headers) → Browser blocks
**After**: `http://localhost:8334` → Nginx CORS proxy → S3 → Browser works ✅

Update Vault configuration and restart backend to apply changes.


