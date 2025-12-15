#!/bin/sh
# Test runner for init-logto.sh refactored libraries
# Usage: ./test-runner.sh [test-file]

set -e

TEST_DIR="$(cd "$(dirname "$0")" && pwd)"
SCRIPT_DIR="$(cd "$TEST_DIR/.." && pwd)"
LIB_DIR="$SCRIPT_DIR/lib"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test statistics
TESTS_RUN=0
TESTS_PASSED=0
TESTS_FAILED=0
FAILED_TESTS=""

# Print test header
print_header() {
  echo ""
  echo "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo "${BLUE}$1${NC}"
  echo "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""
}

# Print test result
print_result() {
  local test_name="$1"
  local status="$2"
  local message="${3:-}"
  
  TESTS_RUN=$((TESTS_RUN + 1))
  
  if [ "$status" = "PASS" ]; then
    echo "${GREEN}✅ PASS${NC}: $test_name"
    TESTS_PASSED=$((TESTS_PASSED + 1))
  elif [ "$status" = "FAIL" ]; then
    echo "${RED}❌ FAIL${NC}: $test_name"
    TESTS_FAILED=$((TESTS_FAILED + 1))
    FAILED_TESTS="$FAILED_TESTS\n  - $test_name"
    if [ -n "$message" ]; then
      echo "   ${RED}Error: $message${NC}"
    fi
  elif [ "$status" = "SKIP" ]; then
    echo "${YELLOW}⏭️  SKIP${NC}: $test_name"
  fi
}

# Assert two values are equal
assert_equal() {
  local expected="$1"
  local actual="$2"
  local message="${3:-Values should be equal}"
  
  if [ "$expected" = "$actual" ]; then
    return 0
  else
    echo "   Expected: $expected"
    echo "   Actual: $actual"
    return 1
  fi
}

# Assert a value is not empty
assert_not_empty() {
  local value="$1"
  local message="${2:-Value should not be empty}"
  
  if [ -n "$value" ]; then
    return 0
  else
    echo "   $message"
    return 1
  fi
}

# Assert a file exists
assert_file_exists() {
  local file="$1"
  local message="${2:-File should exist}"
  
  if [ -f "$file" ]; then
    return 0
  else
    echo "   File not found: $file"
    return 1
  fi
}

# Assert a file contains text
assert_file_contains() {
  local file="$1"
  local pattern="$2"
  local message="${3:-File should contain pattern}"
  
  if grep -q "$pattern" "$file" 2>/dev/null; then
    return 0
  else
    echo "   Pattern not found in $file: $pattern"
    return 1
  fi
}

# Run a test function
run_test() {
  local test_name="$1"
  local test_func="$2"
  
  # Create isolated test environment
  local test_dir=$(mktemp -d)
  export TEST_DIR="$test_dir"
  export TEST_OUTPUT="$test_dir/output"
  export TEST_ERRORS="$test_dir/errors"
  
  # Run test and capture result
  if eval "$test_func" > "$TEST_OUTPUT" 2> "$TEST_ERRORS"; then
    print_result "$test_name" "PASS"
  else
    local error_msg=$(cat "$TEST_ERRORS" 2>/dev/null | head -3 || echo "Test failed")
    print_result "$test_name" "FAIL" "$error_msg"
  fi
  
  # Cleanup
  rm -rf "$test_dir"
}

# Source library with mocks
source_library_with_mocks() {
  local lib_file="$1"
  
  # Create mock functions before sourcing
  mock_curl() {
    echo "$MOCK_CURL_RESPONSE"
  }
  
  mock_psql() {
    echo "$MOCK_PSQL_RESPONSE"
  }
  
  mock_jq() {
    echo "$MOCK_JQ_RESPONSE"
  }
  
  # Note: Mocks are available via PATH override, no need to export -f in sh
  
  # Source the library
  . "$lib_file"
}

# Print summary
print_summary() {
  echo ""
  echo "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo "${BLUE}Test Summary${NC}"
  echo "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""
  echo "Total tests: $TESTS_RUN"
  echo "${GREEN}Passed: $TESTS_PASSED${NC}"
  echo "${RED}Failed: $TESTS_FAILED${NC}"
  echo ""
  
  if [ "$TESTS_FAILED" -gt 0 ]; then
    echo "${RED}Failed tests:${NC}"
    echo -e "$FAILED_TESTS"
    echo ""
    exit 1
  else
    echo "${GREEN}All tests passed!${NC}"
    echo ""
    exit 0
  fi
}

# Main execution
main() {
  print_header "Running Tests for init-logto.sh Refactored Libraries"
  
  # Find all test files
  if [ -n "$1" ]; then
    TEST_FILES="$1"
  else
    TEST_FILES=$(find "$TEST_DIR" -name "test-*.sh" | sort)
  fi
  
  # Run each test file
  for test_file in $TEST_FILES; do
    if [ -f "$test_file" ]; then
      echo ""
      echo "${YELLOW}Running: $(basename "$test_file")${NC}"
      echo "─────────────────────────────────────────────────────────────"
      # Use absolute path
      if [ -f "$test_file" ]; then
        . "$test_file"
      elif [ -f "$TEST_DIR/$test_file" ]; then
        . "$TEST_DIR/$test_file"
      fi
    fi
  done
  
  print_summary
}

# Export test functions for use in test files (as variables since export -f doesn't work in sh)
export RED GREEN YELLOW BLUE NC

# Run main if executed directly (not sourced)
if [ "${0##*/}" = "test-runner.sh" ] && [ "$TEST_RUNNER_SOURCED" != "true" ]; then
  export TEST_RUNNER_SOURCED="true"
  main "$@"
fi

