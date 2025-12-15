#!/bin/bash
# Test what the container actually sees
# These tests run commands INSIDE the container to verify configuration

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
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

# Change to docker compose directory
cd "$(dirname "$0")/../.."

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║       Container Environment Variable Tests                  ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

# Test 1: Check if TEST_ISSUER_DID is visible in container
test_container_sees_test_issuer_did() {
  echo "Test: Container sees TEST_ISSUER_DID from .env..."
  
  # Check if .env file exists
  if [ ! -f "../../.env" ]; then
    print_result "Container sees TEST_ISSUER_DID" "SKIP" ".env file not found at ../../.env"
    return
  fi
  
  # Get value from .env file
  local env_value=$(grep "^TEST_ISSUER_DID=" ../../.env | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  
  if [ -z "$env_value" ]; then
    print_result "Container sees TEST_ISSUER_DID" "SKIP" "TEST_ISSUER_DID not set in .env"
    return
  fi
  
  # Check what container sees
  local container_value=$(docker compose run --rm -T logto-init sh -c 'echo ${TEST_ISSUER_DID}' 2>/dev/null | tr -d '\r\n' || echo "")
  
  if [ "$container_value" = "$env_value" ]; then
    print_result "Container sees TEST_ISSUER_DID" "PASS" "Container sees: $container_value"
  else
    print_result "Container sees TEST_ISSUER_DID" "FAIL" "Expected '$env_value', got '$container_value'"
  fi
}

# Test 2: Check if ISSUER_DID_KEY is visible in container
test_container_sees_issuer_did_key() {
  echo "Test: Container sees ISSUER_DID_KEY from .env..."
  
  if [ ! -f "../../.env" ]; then
    print_result "Container sees ISSUER_DID_KEY" "SKIP" ".env file not found"
    return
  fi
  
  # Check if ISSUER_DID_KEY is set in .env
  if ! grep -q "^ISSUER_DID_KEY=" ../../.env; then
    print_result "Container sees ISSUER_DID_KEY" "SKIP" "ISSUER_DID_KEY not set in .env"
    return
  fi
  
  # Check what container sees (just check if it's not empty)
  local container_value=$(docker compose run --rm -T logto-init sh -c 'echo ${ISSUER_DID_KEY}' 2>/dev/null | tr -d '\r\n' || echo "")
  
  if [ -n "$container_value" ] && [ "$container_value" != "" ]; then
    # Show first few words only (it's a mnemonic)
    local preview=$(echo "$container_value" | cut -d' ' -f1-3)
    print_result "Container sees ISSUER_DID_KEY" "PASS" "Container sees: $preview..."
  else
    print_result "Container sees ISSUER_DID_KEY" "FAIL" "Container doesn't see ISSUER_DID_KEY"
  fi
}

# Test 3: Check if /repo.env is mounted and readable
test_repo_env_mounted() {
  echo "Test: /repo.env is mounted in container..."
  
  # Override entrypoint to avoid running init script
  local result=$(docker compose run --rm --entrypoint sh logto-init -c 'test -f /repo.env && echo yes || echo no' 2>/dev/null | tr -d '\r\n' || echo "no")
  
  if [ "$result" = "yes" ]; then
    print_result "/repo.env is mounted" "PASS" "/repo.env exists in container"
  else
    print_result "/repo.env is mounted" "FAIL" "/repo.env not found in container"
  fi
}

# Test 4: Check if /repo.env contains expected values
test_repo_env_contains_values() {
  echo "Test: /repo.env contains TEST_ISSUER_DID..."
  
  if [ ! -f "../../.env" ]; then
    print_result "/repo.env contains values" "SKIP" ".env file not found"
    return
  fi
  
  # Check if container can read /repo.env (override entrypoint)
  local has_did=$(docker compose run --rm --entrypoint sh logto-init -c 'grep -q "^TEST_ISSUER_DID=" /repo.env 2>/dev/null && echo yes || echo no' 2>/dev/null | tr -d '\r\n' || echo "no")
  
  if [ "$has_did" = "yes" ]; then
    print_result "/repo.env contains values" "PASS" "/repo.env has TEST_ISSUER_DID"
  else
    print_result "/repo.env contains values" "FAIL" "/repo.env doesn't have TEST_ISSUER_DID"
  fi
}

# Test 5: Check if import function can source /repo.env
test_import_function_can_source_repo_env() {
  echo "Test: Import function can source /repo.env..."
  
  # Run the import function and check its output
  local output=$(docker compose run --rm -T logto-init sh -c '
    . /scripts/lib/logto-bootstrap-lib.sh
    import_test_issuer_did_to_veramo originvault 2>&1 | head -20
  ' 2>/dev/null || echo "")
  
  # Check if it logs reading from .env file
  if echo "$output" | grep -q "Reading from /repo.env"; then
    print_result "Import function sources /repo.env" "PASS" "Function attempts to read /repo.env"
  else
    print_result "Import function sources /repo.env" "FAIL" "Function doesn't read /repo.env"
  fi
  
  # Check if it actually found values
  if echo "$output" | grep -q "Data source:"; then
    local source=$(echo "$output" | grep "Data source:" | head -1)
    echo "   ${YELLOW}Info: $source${NC}"
  fi
  
  # Check if it skipped
  if echo "$output" | grep -q "skipping import"; then
    echo "   ${RED}Warning: Function skipped import - values not read${NC}"
  fi
}

# Test 6: Verify docker-compose.yml passes env vars
test_docker_compose_passes_env_vars() {
  echo "Test: docker-compose.yml passes ISSUER_DID_KEY..."
  
  if grep -q "ISSUER_DID_KEY:" docker-compose.yml; then
    print_result "docker-compose passes env vars" "PASS" "ISSUER_DID_KEY in docker-compose.yml"
  else
    print_result "docker-compose passes env vars" "FAIL" "ISSUER_DID_KEY not in docker-compose.yml"
  fi
}

# Run all tests
test_container_sees_test_issuer_did
test_container_sees_issuer_did_key
test_repo_env_mounted
test_repo_env_contains_values
test_import_function_can_source_repo_env
test_docker_compose_passes_env_vars

# Print summary
echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║                     Test Summary                             ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""
echo "Tests passed: $TESTS_PASSED"
echo "Tests failed: $TESTS_FAILED"

if [ $TESTS_FAILED -gt 0 ]; then
  echo ""
  echo -e "${RED}Failed tests:${NC}$FAILED_TESTS"
  echo ""
  exit 1
fi

echo ""
echo -e "${GREEN}All tests passed!${NC}"
echo ""

