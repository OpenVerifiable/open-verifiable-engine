#!/bin/bash
# Comprehensive CORS testing for SeaweedFS S3
# Tests both localhost and ngrok endpoints

set -e

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║      Comprehensive CORS Testing for SeaweedFS S3              ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

LOCALHOST_ENDPOINT="http://localhost:8333"
NGROK_ENDPOINT="${NGROK_S3_ENDPOINT:-https://open-verifiable-storage.ngrok.app}"
BUCKET="uploads"

# Test 1: Localhost OPTIONS preflight
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Test 1: OPTIONS Preflight on Localhost"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Testing: ${LOCALHOST_ENDPOINT}/${BUCKET}/test.txt"
echo ""

RESPONSE=$(curl -s -i -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type" \
  "${LOCALHOST_ENDPOINT}/${BUCKET}/test.txt" 2>&1)

echo "Response:"
echo "$RESPONSE" | head -20
echo ""

if echo "$RESPONSE" | grep -qi "access-control-allow-origin"; then
  echo -e "${GREEN}✅ CORS headers FOUND on localhost${NC}"
  echo ""
  echo "CORS Headers:"
  echo "$RESPONSE" | grep -i "access-control" | while read line; do
    echo "  $line"
  done
else
  echo -e "${RED}❌ CORS headers NOT FOUND on localhost${NC}"
  echo -e "${YELLOW}   This means SeaweedFS CORS is not configured properly${NC}"
  echo ""
  echo "   Fix by:"
  echo "   1. Verify -allowedOrigins=* flag in docker-compose.yml"
  echo "   2. Check s3-cors-config service logs"
  echo "   3. Restart S3 service: docker-compose restart s3"
fi

echo ""
echo ""

# Test 2: Localhost PUT request
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Test 2: PUT Request on Localhost"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Testing: ${LOCALHOST_ENDPOINT}/${BUCKET}/test-cors.txt"
echo ""

echo "test content" > /tmp/test-cors.txt
PUT_RESPONSE=$(curl -s -i -X PUT \
  -H "Origin: http://localhost:5173" \
  -H "Content-Type: text/plain" \
  --data-binary @/tmp/test-cors.txt \
  "${LOCALHOST_ENDPOINT}/${BUCKET}/test-cors.txt" 2>&1)

echo "Response:"
echo "$PUT_RESPONSE" | head -20
echo ""

if echo "$PUT_RESPONSE" | grep -qi "access-control-allow-origin"; then
  echo -e "${GREEN}✅ CORS headers FOUND in PUT response on localhost${NC}"
else
  echo -e "${RED}❌ CORS headers NOT FOUND in PUT response on localhost${NC}"
fi

echo ""
echo ""

# Test 3: Ngrok OPTIONS preflight
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Test 3: OPTIONS Preflight via Ngrok"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Testing: ${NGROK_ENDPOINT}/${BUCKET}/test.txt"
echo ""

NGROK_RESPONSE=$(curl -s -i -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type" \
  "${NGROK_ENDPOINT}/${BUCKET}/test.txt" 2>&1)

echo "Response:"
echo "$NGROK_RESPONSE" | head -20
echo ""

if echo "$NGROK_RESPONSE" | grep -qi "access-control-allow-origin"; then
  echo -e "${GREEN}✅ CORS headers FOUND via ngrok${NC}"
  echo ""
  echo "CORS Headers:"
  echo "$NGROK_RESPONSE" | grep -i "access-control" | while read line; do
    echo "  $line"
  done
else
  echo -e "${RED}❌ CORS headers NOT FOUND via ngrok${NC}"
  echo -e "${YELLOW}   Ngrok is not forwarding CORS headers from SeaweedFS${NC}"
  echo ""
  echo "   Possible causes:"
  echo "   1. Ngrok paid plan response headers not configured"
  echo "   2. Ngrok is not forwarding headers from backend"
  echo "   3. SeaweedFS CORS not working (check Test 1 above)"
fi

echo ""
echo ""

# Test 4: Check S3 service is running
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Test 4: S3 Service Status"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

S3_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "${LOCALHOST_ENDPOINT}/${BUCKET}/" || echo "000")
echo "S3 Service Status: HTTP ${S3_STATUS}"

if [ "$S3_STATUS" = "200" ] || [ "$S3_STATUS" = "403" ] || [ "$S3_STATUS" = "404" ]; then
  echo -e "${GREEN}✅ S3 service is running and accessible${NC}"
else
  echo -e "${RED}❌ S3 service is not accessible (HTTP ${S3_STATUS})${NC}"
  echo "   Check if docker-compose is running: docker-compose ps s3"
fi

echo ""
echo ""

# Test 5: Check docker-compose configuration
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Test 5: Docker Configuration Check"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check if docker-compose file has -allowedOrigins flag
if grep -q "\-allowedOrigins" docker-compose.yml 2>/dev/null; then
  echo -e "${GREEN}✅ -allowedOrigins flag found in docker-compose.yml${NC}"
  grep "allowedOrigins" docker-compose.yml
else
  echo -e "${RED}❌ -allowedOrigins flag NOT found in docker-compose.yml${NC}"
  echo "   Add: -allowedOrigins=* to the s3 service command"
fi

echo ""
echo ""

# Summary
echo "╔════════════════════════════════════════════════════════════════╗"
echo "║                        TEST SUMMARY                            ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

LOCALHOST_CORS=$(echo "$RESPONSE" | grep -qi "access-control-allow-origin" && echo "YES" || echo "NO")
NGROK_CORS=$(echo "$NGROK_RESPONSE" | grep -qi "access-control-allow-origin" && echo "YES" || echo "NO")

echo "Localhost CORS: ${LOCALHOST_CORS}"
echo "Ngrok CORS:     ${NGROK_CORS}"
echo "S3 Service:     $([ "$S3_STATUS" = "200" ] || [ "$S3_STATUS" = "403" ] || [ "$S3_STATUS" = "404" ] && echo 'RUNNING' || echo 'DOWN')"
echo ""

if [ "$LOCALHOST_CORS" = "NO" ]; then
  echo -e "${YELLOW}🔧 IMMEDIATE ACTION REQUIRED:${NC}"
  echo "   SeaweedFS CORS is not configured on localhost"
  echo ""
  echo "   Run these commands:"
  echo "   1. cd tools/dev-cluster"
  echo "   2. docker-compose logs s3 | grep -i allowedOrigins"
  echo "   3. docker-compose logs s3-cors-config"
  echo "   4. docker-compose restart s3"
  echo "   5. Run this test again"
elif [ "$NGROK_CORS" = "NO" ]; then
  echo -e "${YELLOW}🔧 NGROK CORS ISSUE:${NC}"
  echo "   Localhost CORS works, but ngrok doesn't forward headers"
  echo ""
  echo "   Solutions:"
  echo "   1. Verify ngrok paid plan is active"
  echo "   2. Check ngrok edge configuration for response headers"
  echo "   3. Check server logs for ngrok tunnel configuration"
  echo "   4. OR: Test on localhost during development"
else
  echo -e "${GREEN}✅ All CORS tests passed!${NC}"
fi

echo ""

# Cleanup
rm -f /tmp/test-cors.txt

