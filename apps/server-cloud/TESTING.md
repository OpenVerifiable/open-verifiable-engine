# Testing Presigned Upload Flow

## Automated Tests

Run the unit tests:
```bash
cd apps/server-cloud
npm test -- presigned-upload.test.ts
```

## Manual Testing

### Option 1: Using the Test Script

1. Make sure the server is running:
```bash
cd apps/server-cloud
npm run dev
```

2. In another terminal, run the test script:
```bash
cd apps/server-cloud
./test-presigned-upload.sh
```

Or test against a different URL:
```bash
./test-presigned-upload.sh http://your-ngrok-url.ngrok-free.app
```

### Option 2: Using cURL

#### Step 1: Request Presigned URL
```bash
curl -X POST http://localhost:3000/api/v1/upload/presign \
  -H "Content-Type: application/json" \
  -H "ngrok-skip-browser-warning: true" \
  -d '{
    "fileName": "test.jpg",
    "mimeType": "image/jpeg",
    "contentLength": 617000,
    "expiresIn": 3600
  }'
```

Response:
```json
{
  "uploadUrl": "https://s3.example.com/presigned-url...",
  "objectKey": "uploads/123-test.jpg",
  "expiresIn": 3600
}
```

#### Step 2: Upload File to S3
```bash
curl -X PUT "<uploadUrl from step 1>" \
  -H "Content-Type: image/jpeg" \
  --data-binary "@test-file.jpg"
```

#### Step 3: Complete Processing
```bash
curl -X POST http://localhost:3000/api/v1/upload/complete \
  -H "Content-Type: application/json" \
  -H "ngrok-skip-browser-warning: true" \
  -d '{
    "objectKey": "uploads/123-test.jpg",
    "entityId": "did:key:z6Mktest123"
  }'
```

### Option 3: Using the Frontend

1. Start the frontend:
```bash
cd apps/put-web
npm run dev
```

2. Navigate to the upload page
3. Select a file larger than 617KB
4. The upload should now work without "Request body is too large" errors

## Testing Different Scenarios

### Test Large File Upload
```bash
# Create a 10MB test file
dd if=/dev/zero of=large-test.jpg bs=1024 count=10240

# Run the test script
./test-presigned-upload.sh
```

### Test File Size Validation
```bash
# Try to presign a file larger than MAX_FILE_SIZE
curl -X POST http://localhost:3000/api/v1/upload/presign \
  -H "Content-Type: application/json" \
  -d '{
    "fileName": "huge.jpg",
    "mimeType": "image/jpeg",
    "contentLength": 200000000
  }'
```

Expected: 413 error with "File too large"

### Test Invalid MIME Type
```bash
curl -X POST http://localhost:3000/api/v1/upload/presign \
  -H "Content-Type: application/json" \
  -d '{
    "fileName": "test.exe",
    "mimeType": "application/x-executable"
  }'
```

Expected: 415 error with "Unsupported file type"

### Test Missing Metadata
```bash
# Try to complete with invalid objectKey
curl -X POST http://localhost:3000/api/v1/upload/complete \
  -H "Content-Type: application/json" \
  -d '{
    "objectKey": "uploads/invalid-key.jpg"
  }'
```

Expected: 404 error with "Upload metadata not found"

## Expected Results

✅ **Success Flow:**
1. Presign endpoint returns uploadUrl and objectKey
2. PUT to uploadUrl succeeds (200/204)
3. Complete endpoint returns hash and processing results

❌ **Error Cases:**
- File too large → 413 in presign
- Invalid MIME type → 415 in presign
- Missing metadata → 404 in complete
- S3 upload failure → Error in complete

## Debugging

If tests fail, check:
1. S3/SeaweedFS is running and accessible
2. Environment variables are set correctly:
   - `OVE_S3_ENDPOINT`
   - `OVE_S3_ACCESS_KEY`
   - `OVE_S3_SECRET_KEY`
   - `OVE_S3_BUCKET`
3. Server logs for detailed error messages
4. Network connectivity to S3 endpoint






