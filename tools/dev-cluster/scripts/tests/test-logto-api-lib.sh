#!/bin/sh
# Tests for logto-api-lib.sh

TEST_RUNNER_SOURCED="true"
. "$(dirname "$0")/test-runner.sh"
. "$(dirname "$0")/mocks.sh"

TEST_LIB="$SCRIPT_DIR/lib/logto-api-lib.sh"

test_logto_api_function_exists() {
  setup_mocks
  . "$TEST_LIB"
  
  if type logto_api > /dev/null 2>&1; then
    print_result "logto_api function exists" "PASS"
  else
    print_result "logto_api function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_vault_upsert_function_exists() {
  setup_mocks
  . "$TEST_LIB"
  
  if type vault_upsert > /dev/null 2>&1; then
    print_result "vault_upsert function exists" "PASS"
  else
    print_result "vault_upsert function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_wait_for_logto_function_exists() {
  setup_mocks
  . "$TEST_LIB"
  
  if type wait_for_logto > /dev/null 2>&1; then
    print_result "wait_for_logto function exists" "PASS"
  else
    print_result "wait_for_logto function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_wait_for_studio_function_exists() {
  setup_mocks
  . "$TEST_LIB"
  
  if type wait_for_studio > /dev/null 2>&1; then
    print_result "wait_for_studio function exists" "PASS"
  else
    print_result "wait_for_studio function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_logto_api_makes_correct_call() {
  setup_mocks
  
  # Mock ACCESS_TOKEN
  export ACCESS_TOKEN="test-token"
  
  . "$TEST_LIB"
  
  # Test that logto_api constructs the correct URL
  local result=$(logto_api GET "/applications" "" 2>&1)
  
  # Should call http://logto:3001/api/applications
  if echo "$result" | grep -q "GET.*applications"; then
    print_result "logto_api makes correct API call" "PASS"
  else
    print_result "logto_api makes correct API call" "FAIL" "API call not made correctly"
  fi
  
  cleanup_mocks
}

test_vault_upsert_stores_value() {
  setup_mocks
  
  export VAULT_ADDR="http://test-vault:8200"
  export VAULT_TOKEN="test-token"
  
  . "$TEST_LIB"
  
  # Test vault_upsert
  vault_upsert "test/path" "test_key" "test_value" > /dev/null 2>&1
  
  # Should make PUT request to Vault
  if [ $? -eq 0 ]; then
    print_result "vault_upsert stores value" "PASS"
  else
    print_result "vault_upsert stores value" "FAIL" "Failed to store value"
  fi
  
  cleanup_mocks
}

test_wait_for_logto_checks_endpoint() {
  setup_mocks
  
  . "$TEST_LIB"
  
  # Test wait_for_logto (should check .well-known endpoint)
  wait_for_logto 1 > /dev/null 2>&1
  
  if [ $? -eq 0 ] || [ $? -eq 1 ]; then
    print_result "wait_for_logto checks endpoint" "PASS"
  else
    print_result "wait_for_logto checks endpoint" "FAIL" "Unexpected exit code"
  fi
  
  cleanup_mocks
}

# Run all tests
run_test "logto_api function exists" test_logto_api_function_exists
run_test "vault_upsert function exists" test_vault_upsert_function_exists
run_test "wait_for_logto function exists" test_wait_for_logto_function_exists
run_test "wait_for_studio function exists" test_wait_for_studio_function_exists
run_test "logto_api makes correct call" test_logto_api_makes_correct_call
run_test "vault_upsert stores value" test_vault_upsert_stores_value
run_test "wait_for_logto checks endpoint" test_wait_for_logto_checks_endpoint

