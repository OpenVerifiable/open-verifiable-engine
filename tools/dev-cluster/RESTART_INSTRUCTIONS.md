# Restart Instructions to Apply CORS Proxy

## What Needs to Restart

The backend server (`@ove/server-cloud`) must restart to:
1. Read new S3 endpoint from Vault: `http://s3-cors-proxy:8334`
2. Update ngrok tunnel to point to port 8334 (CORS proxy) instead of 8333
3. Generate presigned URLs using the CORS proxy endpoint

## How to Restart

### Option A: If Running via Terminal/Dev Mode

If you started the backend with `pnpm dev` or similar:

```bash
# Stop the backend (Ctrl+C in the terminal where it's running)
# Then restart:
cd apps/server-cloud
pnpm dev
```

### Option B: If Running via Docker Compose

If the backend is running as a docker service:

```bash
cd tools/dev-cluster
docker-compose restart server-cloud
```

### Option C: If Running as Standalone Process

```bash
# Find the process
ps aux | grep "server-cloud\|tsx.*server.ts" | grep -v grep

# Kill it (replace PID with actual process ID)
kill <PID>

# Restart
cd apps/server-cloud
pnpm dev
```

## Verification After Restart

### Check Server Logs

Look for these messages in the server startup logs:

```
✅ S3 storage initialized (bucket: uploads)
   Using endpoint: http://s3-cors-proxy:8334
   
🔌 Starting S3/SeaweedFS tunnel (port 8334 - CORS proxy)...
✅ S3/SeaweedFS tunnel: https://open-verifiable-storage.ngrok.app
```

The key is that it should say **port 8334** and **s3-cors-proxy**, not port 8333.

### Test CORS

After restart, test that presigned URLs now work:

1. **Upload a file via frontend**
2. **Check browser network tab**:
   - Presigned URL should be generated (check for PUT request to ngrok)
   - Response should have `Access-Control-Allow-Origin: *` header
   - Upload should succeed (HTTP 200)

3. **Or test manually**:
   ```bash
   # Test CORS on the proxy
   curl -i -X OPTIONS \
     -H "Origin: http://localhost:5173" \
     -H "Access-Control-Request-Method: PUT" \
     http://localhost:8334/uploads/test.txt
   ```

## Current Status

✅ CORS proxy running on port 8334  
✅ Vault configured to use port 8334  
✅ Ngrok configuration updated to tunnel port 8334  
❌ Backend server needs restart to apply changes  

## After Restart

The upload flow will be:
1. Frontend requests presigned URL via DIDComm
2. Backend generates URL pointing to ngrok → port 8334
3. Browser uploads to ngrok URL
4. Ngrok forwards to port 8334 (nginx CORS proxy)
5. Nginx adds CORS headers and forwards to SeaweedFS
6. **CORS headers present** → Browser allows the request ✅


