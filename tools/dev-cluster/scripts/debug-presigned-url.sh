#!/bin/bash
# Debug presigned URL signature issue

echo "Debugging presigned URL signature..."
echo ""

# Get presigned URL from backend
echo "1. Getting presigned URL from backend..."
RESPONSE=$(curl -s -X POST \
  -H "Content-Type: application/json" \
  http://localhost:3000/api/v1/upload/presign \
  -d '{"fileName":"debug-test.txt","mimeType":"text/plain","contentLength":100}')

echo "Response: $RESPONSE"
echo ""

URL=$(echo "$RESPONSE" | grep -o '"uploadUrl":"[^"]*' | cut -d'"' -f4)
echo "Presigned URL: $URL"
echo ""

# Parse URL to see what host it's signed for
HOST=$(echo "$URL" | sed -n 's#.*://\([^/]*\)/.*#\1#p')
echo "Host in URL: $HOST"
echo ""

# Check credentials in URL
CREDS=$(echo "$URL" | grep -o 'X-Amz-Credential=[^&]*' | cut -d'=' -f2 | cut -d'/' -f1)
echo "Access Key in signature: $CREDS"
echo ""

# Test upload with explicit Host header matching the signed URL
echo "2. Testing upload with matching Host header..."
echo "test content" > /tmp/debug-test.txt

curl -v -X PUT \
  -H "Host: $HOST" \
  -H "Content-Type: text/plain" \
  --data-binary @/tmp/debug-test.txt \
  "$URL" 2>&1 | grep -E "(Host:|HTTP|Access-Control|InvalidAccessKeyId|Message)"

rm -f /tmp/debug-test.txt


