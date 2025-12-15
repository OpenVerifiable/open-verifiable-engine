# Quick Test Guide

## Prerequisites

1. **Start the server:**
```bash
cd apps/server-cloud
npm run dev
```

2. **Ensure S3/SeaweedFS is running:**
   - Default: `http://localhost:8333`
   - Or set `OVE_S3_ENDPOINT` environment variable

## Quick Test (3 Steps)

### 1. Test Presign Endpoint
```bash
curl -X POST http://localhost:3000/api/v1/upload/presign \
  -H "Content-Type: application/json" \
  -H "ngrok-skip-browser-warning: true" \
  -d '{
    "fileName": "test.jpg",
    "mimeType": "image/jpeg",
    "contentLength": 617000
  }'
```

**Expected:** JSON with `uploadUrl`, `objectKey`, and `expiresIn`

### 2. Test S3 Upload (using uploadUrl from step 1)
```bash
# Create a test file
echo "test content" > test-file.jpg

# Upload using the presigned URL (replace with actual URL from step 1)
curl -X PUT "<UPLOAD_URL_HERE>" \
  -H "Content-Type: image/jpeg" \
  --data-binary "@test-file.jpg"
```

**Expected:** HTTP 200 or 204

### 3. Test Complete Endpoint
```bash
curl -X POST http://localhost:3000/api/v1/upload/complete \
  -H "Content-Type: application/json" \
  -H "ngrok-skip-browser-warning: true" \
  -d '{
    "objectKey": "<OBJECT_KEY_FROM_STEP_1>"
  }'
```

**Expected:** JSON with `hash`, `flags`, `trustPoints`, etc.

## Automated Test Script

Run the full test:
```bash
./test-presigned-upload.sh
```

## Frontend Test

1. Start frontend: `cd apps/put-web && npm run dev`
2. Navigate to upload page
3. Upload a file > 617KB
4. Should work without "Request body is too large" error

## Troubleshooting

**Error: "Failed to generate presigned URL"**
- Check S3 endpoint is accessible
- Verify S3 credentials in environment

**Error: "Upload metadata not found"**
- Make sure you use the `objectKey` from the presign response
- Check metadata hasn't expired (default: 2 hours)

**Error: "File too large"**
- Check `MAX_FILE_SIZE_BYTES` environment variable
- Default is 100MB








