#!/bin/bash
# Manual test script for presigned upload flow
# Usage: ./test-presigned-upload.sh [base-url]

BASE_URL="${1:-http://localhost:3000}"
TEST_FILE="test-upload-$(date +%s).jpg"

echo "🧪 Testing Presigned Upload Flow"
echo "Base URL: $BASE_URL"
echo ""

# Create a test file (617KB to test the original issue)
echo "📝 Creating test file ($TEST_FILE)..."
dd if=/dev/zero of="$TEST_FILE" bs=1024 count=617 2>/dev/null
FILE_SIZE=$(stat -f%z "$TEST_FILE" 2>/dev/null || stat -c%s "$TEST_FILE" 2>/dev/null)
FILE_SIZE_KB=$((FILE_SIZE / 1024))
echo "   File size: $FILE_SIZE bytes (${FILE_SIZE_KB} KB)"
echo ""

# Step 1: Request presigned URL
echo "1️⃣ Requesting presigned upload URL..."
PRESIGN_RESPONSE=$(curl -s -X POST "$BASE_URL/api/v1/upload/presign" \
  -H "Content-Type: application/json" \
  -H "ngrok-skip-browser-warning: true" \
  -d "{
    \"fileName\": \"$TEST_FILE\",
    \"mimeType\": \"image/jpeg\",
    \"contentLength\": $FILE_SIZE,
    \"expiresIn\": 3600
  }")

echo "   Response: $PRESIGN_RESPONSE"
UPLOAD_URL=$(echo "$PRESIGN_RESPONSE" | grep -o '"uploadUrl":"[^"]*' | cut -d'"' -f4)
OBJECT_KEY=$(echo "$PRESIGN_RESPONSE" | grep -o '"objectKey":"[^"]*' | cut -d'"' -f4)

if [ -z "$UPLOAD_URL" ] || [ -z "$OBJECT_KEY" ]; then
  echo "❌ Failed to get presigned URL"
  echo "   Response: $PRESIGN_RESPONSE"
  rm -f "$TEST_FILE"
  exit 1
fi

echo "   ✅ Got presigned URL"
echo "   Object Key: $OBJECT_KEY"
echo ""

# Step 2: Upload file to S3
echo "2️⃣ Uploading file to S3..."
UPLOAD_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X PUT "$UPLOAD_URL" \
  -H "Content-Type: image/jpeg" \
  --data-binary "@$TEST_FILE")

if [ "$UPLOAD_STATUS" != "200" ] && [ "$UPLOAD_STATUS" != "204" ]; then
  echo "❌ Upload failed with status: $UPLOAD_STATUS"
  rm -f "$TEST_FILE"
  exit 1
fi

echo "   ✅ File uploaded successfully (HTTP $UPLOAD_STATUS)"
echo ""

# Step 3: Complete processing
echo "3️⃣ Notifying backend to process file..."
COMPLETE_RESPONSE=$(curl -s -X POST "$BASE_URL/api/v1/upload/complete" \
  -H "Content-Type: application/json" \
  -H "ngrok-skip-browser-warning: true" \
  -d "{
    \"objectKey\": \"$OBJECT_KEY\",
    \"entityId\": \"did:key:z6Mktest$(date +%s)\"
  }")

echo "   Response: $COMPLETE_RESPONSE"
HASH=$(echo "$COMPLETE_RESPONSE" | grep -o '"hash":"[^"]*' | cut -d'"' -f4)

if [ -z "$HASH" ]; then
  echo "❌ Failed to process file"
  echo "   Response: $COMPLETE_RESPONSE"
  rm -f "$TEST_FILE"
  exit 1
fi

echo "   ✅ File processed successfully"
echo "   Hash: $HASH"
echo ""

# Cleanup
echo "🧹 Cleaning up..."
rm -f "$TEST_FILE"

echo ""
echo "✅ All tests passed!"
echo "   Uploaded: $FILE_SIZE bytes"
echo "   Hash: $HASH"

