#!/bin/bash
# Test that admin console is accessible via both localhost and ngrok

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

TESTS_PASSED=0
TESTS_FAILED=0
FAILED_TESTS=""

print_result() {
  local test_name="$1"
  local status="$2"
  local message="${3:-}"
  
  if [ "$status" = "PASS" ]; then
    echo -e "${GREEN}✅ PASS${NC}: $test_name"
    TESTS_PASSED=$((TESTS_PASSED + 1))
  elif [ "$status" = "FAIL" ]; then
    echo -e "${RED}❌ FAIL${NC}: $test_name"
    TESTS_FAILED=$((TESTS_FAILED + 1))
    FAILED_TESTS="$FAILED_TESTS\n  - $test_name"
    if [ -n "$message" ]; then
      echo -e "   ${RED}Error: $message${NC}"
    fi
  elif [ "$status" = "SKIP" ]; then
    echo -e "${YELLOW}⏭️  SKIP${NC}: $test_name"
    if [ -n "$message" ]; then
      echo -e "   ${YELLOW}Reason: $message${NC}"
    fi
  fi
}

# Get script directory
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
COMPOSE_DIR="$(cd "$SCRIPT_DIR/../../.." && pwd)"
cd "$COMPOSE_DIR"

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  Test: Admin Console Access                                  ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

# Test 1: Admin console via localhost
test_admin_console_localhost() {
  echo ""
  echo -e "${BLUE}Testing admin console via localhost...${NC}"
  
  # Admin console should still be reachable via localhost
  RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3002/console 2>/dev/null || echo "000")
  
  if [ "$RESPONSE" = "200" ] || [ "$RESPONSE" = "302" ]; then
    print_result "Admin console accessible via localhost" "PASS" "HTTP $RESPONSE"
    return 0
  else
    print_result "Admin console accessible via localhost" "FAIL" "HTTP $RESPONSE (expected 200 or 302)"
    return 1
  fi
}

# Test 2: Admin console via ngrok (if configured)
test_admin_console_ngrok() {
  echo ""
  echo -e "${BLUE}Testing admin console via ngrok...${NC}"
  
  # Check if ngrok domain is configured
  if [ -z "$NGROK_LOGTO_DOMAIN" ] && [ -z "$PUBLIC_LOGTO_DOMAIN" ]; then
    print_result "Admin console accessible via ngrok" "SKIP" "No ngrok domain configured"
    return 0
  fi
  
  # Determine ngrok URL
  if [ -n "$PUBLIC_LOGTO_DOMAIN" ]; then
    NGROK_URL="https://$PUBLIC_LOGTO_DOMAIN/console"
  else
    NGROK_URL="https://$NGROK_LOGTO_DOMAIN/console"
  fi
  
  # Try to access via ngrok
  RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" "$NGROK_URL" 2>/dev/null || echo "000")
  
  if [ "$RESPONSE" = "200" ] || [ "$RESPONSE" = "302" ]; then
    print_result "Admin console accessible via ngrok" "PASS" "HTTP $RESPONSE"
    return 0
  else
    print_result "Admin console accessible via ngrok" "SKIP" "HTTP $RESPONSE (ngrok may be offline)"
    return 0  # Don't fail - ngrok might not be running
  fi
}

# Test 3: OIDC endpoint accessible
test_oidc_endpoint() {
  echo ""
  echo -e "${BLUE}Testing OIDC endpoint...${NC}"
  
  # OIDC well-known endpoint should be accessible
  RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/oidc/.well-known/openid-configuration 2>/dev/null || echo "000")
  
  if [ "$RESPONSE" = "200" ]; then
    print_result "OIDC endpoint accessible" "PASS" "HTTP $RESPONSE"
    return 0
  else
    print_result "OIDC endpoint accessible" "FAIL" "HTTP $RESPONSE (expected 200)"
    return 1
  fi
}

# Run all tests
test_admin_console_localhost
test_admin_console_ngrok
test_oidc_endpoint

# Summary
echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  Test Summary                                                ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""
echo "Tests passed: $TESTS_PASSED"
echo "Tests failed: $TESTS_FAILED"

if [ $TESTS_FAILED -gt 0 ]; then
  echo ""
  echo -e "${RED}Failed tests:${NC}"
  echo -e "$FAILED_TESTS"
  echo ""
  exit 1
else
  echo ""
  echo -e "${GREEN}All tests passed!${NC}"
  echo ""
  exit 0
fi



















