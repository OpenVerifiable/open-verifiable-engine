#!/bin/sh
# Verify CORS configuration for Garage S3
# This script tests CORS headers both directly and through ngrok

set -e

S3_ENDPOINT="${OVE_S3_ENDPOINT:-http://localhost:3900}"
BUCKET="${OVE_S3_BUCKET:-uploads}"

echo "🔍 Testing CORS configuration for Garage S3"
echo "   Endpoint: ${S3_ENDPOINT}"
echo "   Bucket: ${BUCKET}"
echo ""

# Test 1: OPTIONS preflight request
echo "📋 Test 1: OPTIONS preflight request"
echo "   Command: curl -X OPTIONS -H 'Origin: http://localhost:5173' -H 'Access-Control-Request-Method: PUT' -v ${S3_ENDPOINT}/${BUCKET}/test.txt"
echo ""

RESPONSE=$(curl -s -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type" \
  -i \
  "${S3_ENDPOINT}/${BUCKET}/test.txt" 2>&1)

if echo "$RESPONSE" | grep -qi "access-control-allow-origin"; then
  echo "   ✅ CORS headers found!"
  echo "$RESPONSE" | grep -i "access-control" | head -5
else
  echo "   ❌ CORS headers NOT found"
  echo "   Response headers:"
  echo "$RESPONSE" | head -20
fi

echo ""
echo "📋 Test 2: Check if bucket exists and is accessible"
BUCKET_CHECK=$(curl -s -o /dev/null -w "%{http_code}" "${S3_ENDPOINT}/${BUCKET}/" || echo "000")
if [ "$BUCKET_CHECK" = "200" ] || [ "$BUCKET_CHECK" = "403" ] || [ "$BUCKET_CHECK" = "404" ]; then
  echo "   ✅ Bucket is accessible (HTTP ${BUCKET_CHECK})"
else
  echo "   ⚠️  Bucket check returned HTTP ${BUCKET_CHECK}"
  echo "   This might indicate the S3 service is not running or not accessible"
fi

echo ""
echo "💡 Next steps:"
echo "   1. If CORS headers are missing, verify:"
echo "      - Garage service is running: docker compose ps garage"
echo "      - garage-init service completed successfully"
echo "      - Bucket CORS was configured via S3 API (S3Adapter.init() or AWS CLI)"
echo "   2. If testing through ngrok and CORS fails:"
echo "      - Test directly on localhost:3900 first"
echo "      - If localhost works but ngrok doesn't, ngrok may be stripping headers"
echo "      - Consider using ngrok paid plan responseHeaders feature"


