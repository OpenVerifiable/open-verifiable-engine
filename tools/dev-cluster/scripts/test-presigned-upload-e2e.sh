#!/bin/bash
# End-to-end test of presigned URL upload through CORS proxy

set -e

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║     End-to-End Presigned URL Upload Test (CORS Proxy)         ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

# Configuration
BACKEND_URL="${BACKEND_URL:-http://localhost:3000}"
S3_ENDPOINT="${S3_ENDPOINT:-http://localhost:8334}"
ACCESS_KEY="${OVE_S3_ACCESS_KEY:-sf7tygngvzuq2jnwixfo6}"
SECRET_KEY="${OVE_S3_SECRET_KEY:-$(cat /dev/urandom | tr -dc 'a-z0-9' | fold -w 32 | head -n 1)}"

echo "Configuration:"
echo "  Backend: $BACKEND_URL"
echo "  S3 Proxy: $S3_ENDPOINT"
echo "  Access Key: ${ACCESS_KEY:0:10}..."
echo ""

# Create test file
TEST_FILE="/tmp/test-upload-$(date +%s).txt"
echo "This is a test upload via presigned URL" > "$TEST_FILE"
echo "✅ Test file created: $TEST_FILE"
echo ""

# Step 1: Request presigned URL from backend
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 1: Request Presigned URL"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

PRESIGN_RESPONSE=$(curl -s -X POST \
  -H "Content-Type: application/json" \
  "$BACKEND_URL/api/v1/upload/presign" \
  -d '{
    "fileName": "test.txt",
    "mimeType": "text/plain",
    "contentLength": 100,
    "expiresIn": 3600
  }')

echo "Response: $PRESIGN_RESPONSE"
echo ""

if echo "$PRESIGN_RESPONSE" | grep -q "uploadUrl"; then
  echo "✅ Presigned URL received"
  UPLOAD_URL=$(echo "$PRESIGN_RESPONSE" | grep -o '"uploadUrl":"[^"]*' | cut -d'"' -f4)
  OBJECT_KEY=$(echo "$PRESIGN_RESPONSE" | grep -o '"objectKey":"[^"]*' | cut -d'"' -f4)
  echo "  Upload URL: ${UPLOAD_URL:0:80}..."
  echo "  Object Key: $OBJECT_KEY"
else
  echo "❌ Failed to get presigned URL"
  exit 1
fi

echo ""

# Step 2: Upload file using presigned URL
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 2: Upload File via Presigned URL"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

UPLOAD_RESPONSE=$(curl -i -X PUT \
  -H "Origin: http://localhost:5173" \
  -H "Content-Type: text/plain" \
  --data-binary @"$TEST_FILE" \
  "$UPLOAD_URL" 2>&1)

echo "$UPLOAD_RESPONSE" | head -20
echo ""

if echo "$UPLOAD_RESPONSE" | grep -q "HTTP.*20[0-9]"; then
  echo "✅ File uploaded successfully"
  
  # Check for CORS headers
  if echo "$UPLOAD_RESPONSE" | grep -qi "Access-Control-Allow-Origin"; then
    echo "✅ CORS headers present"
  else
    echo "⚠️  CORS headers missing (but upload succeeded)"
  fi
else
  echo "❌ Upload failed"
  
  if echo "$UPLOAD_RESPONSE" | grep -qi "InvalidAccessKeyId"; then
    echo "   Error: InvalidAccessKeyId - Host header mismatch"
    echo "   The presigned URL signature doesn't match the host"
  elif echo "$UPLOAD_RESPONSE" | grep -qi "403"; then
    echo "   Error: 403 Forbidden"
    echo "$UPLOAD_RESPONSE" | grep -A 5 "<Message>"
  fi
fi

echo ""

# Cleanup
rm -f "$TEST_FILE"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Test Complete"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"


