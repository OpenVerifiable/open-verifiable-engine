#!/bin/bash
# Test that provision-logto.sh is idempotent and correctly provisions Logto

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

# Get script directory and find paths
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENGINE_ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"
COMPOSE_DIR="$SCRIPT_DIR/../.."
PROVISION_SCRIPT="$SCRIPT_DIR/../provision-logto.sh"

cd "$ENGINE_ROOT"

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  Test: provision-logto.sh                                    ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

# Check if provision-logto.sh exists
if [ ! -f "$PROVISION_SCRIPT" ]; then
  echo -e "${RED}❌ provision-logto.sh not found at: $PROVISION_SCRIPT${NC}"
  echo "   This test will fail until the script is created."
  echo ""
fi

# Check if Docker Compose is available
if ! command -v docker >/dev/null 2>&1; then
  echo -e "${YELLOW}⏭️  Docker not available, skipping tests${NC}"
  exit 0
fi

# Check if Logto container exists
cd "$COMPOSE_DIR"
if ! docker compose ps logto 2>/dev/null | grep -q "logto"; then
  print_result "Logto container check" "SKIP" "Logto container not running"
  echo ""
  echo "Summary: 0 passed, 0 failed (skipped - container not running)"
  exit 0
fi

# Test 1: Provision script exists
test_provision_script_exists() {
  if [ -f "$PROVISION_SCRIPT" ]; then
    print_result "provision-logto.sh exists" "PASS"
    return 0
  else
    print_result "provision-logto.sh exists" "FAIL" "Script not found at $PROVISION_SCRIPT"
    return 1
  fi
}

# Test 2: Provision is idempotent
test_provision_is_idempotent() {
  echo ""
  echo -e "${BLUE}Running provision-logto.sh twice to test idempotency...${NC}"
  
  # First run
  if bash "$PROVISION_SCRIPT" >/dev/null 2>&1; then
    FIRST_RUN=0
  else
    FIRST_RUN=1
  fi
  
  # Wait a moment
  sleep 2
  
  # Second run
  if bash "$PROVISION_SCRIPT" >/dev/null 2>&1; then
    SECOND_RUN=0
  else
    SECOND_RUN=1
  fi
  
  if [ $FIRST_RUN -eq 0 ] && [ $SECOND_RUN -eq 0 ]; then
    print_result "Provision is idempotent" "PASS"
    return 0
  else
    print_result "Provision is idempotent" "FAIL" "First run: $FIRST_RUN, Second run: $SECOND_RUN"
    return 1
  fi
}

# Test 3: Custom connectors installed
test_custom_connectors_installed() {
  echo ""
  echo -e "${BLUE}Checking for custom connectors...${NC}"
  
  # Run provision
  bash "$PROVISION_SCRIPT" >/dev/null 2>&1 || true
  
  # Check if connectors are installed
  CONTAINER_NAME=$(docker compose ps -q logto 2>/dev/null | head -1)
  
  if [ -z "$CONTAINER_NAME" ]; then
    print_result "Custom connectors installed" "SKIP" "Logto container not found"
    return 0
  fi
  
  # Check for Adobe and Bluesky connectors
  CONNECTORS=$(docker exec -w /etc/logto "$CONTAINER_NAME" npm list 2>/dev/null | grep -c "@openverifiable/connector" || echo "0")
  
  if [ "$CONNECTORS" -ge 2 ]; then
    print_result "Custom connectors installed" "PASS" "Found $CONNECTORS custom connectors"
    return 0
  else
    print_result "Custom connectors installed" "FAIL" "Expected at least 2 connectors, found $CONNECTORS"
    return 1
  fi
}

# Test 4: Database endpoint set
test_database_endpoint_set() {
  echo ""
  echo -e "${BLUE}Checking database endpoint...${NC}"
  
  # Set test domain
  export NGROK_LOGTO_DOMAIN="test.ngrok.app"
  export PUBLIC_LOGTO_DOMAIN=""
  
  # Run provision
  bash "$PROVISION_SCRIPT" >/dev/null 2>&1 || true
  
  # Query database endpoint
  ENDPOINT=$(docker compose exec -T postgres psql -U postgres -d logto -t -A -c \
    "SELECT value->>'endpoint' FROM systems WHERE key='oidc';" 2>/dev/null | xargs || echo "")
  
  if [ "$ENDPOINT" = "https://test.ngrok.app" ]; then
    print_result "Database endpoint set" "PASS" "Endpoint: $ENDPOINT"
    return 0
  else
    print_result "Database endpoint set" "FAIL" "Expected 'https://test.ngrok.app', got '$ENDPOINT'"
    return 1
  fi
}

# Test 5: Skip connectors flag
test_skip_connectors_flag() {
  echo ""
  echo -e "${BLUE}Testing --skip-connectors flag...${NC}"
  
  # Run with skip flag
  SKIP_CONNECTORS=1 bash "$PROVISION_SCRIPT" >/dev/null 2>&1
  EXIT_CODE=$?
  
  if [ $EXIT_CODE -eq 0 ]; then
    print_result "Skip connectors flag works" "PASS"
    return 0
  else
    print_result "Skip connectors flag works" "FAIL" "Exit code: $EXIT_CODE"
    return 1
  fi
}

# Run all tests
echo ""
echo -e "${BLUE}Running tests...${NC}"
echo ""

test_provision_script_exists
test_provision_is_idempotent
test_custom_connectors_installed
test_database_endpoint_set
test_skip_connectors_flag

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

