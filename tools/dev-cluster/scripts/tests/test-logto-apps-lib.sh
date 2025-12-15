#!/bin/sh
# Tests for logto-apps-lib.sh

. "$(dirname "$0")/test-runner.sh"
. "$(dirname "$0")/mocks.sh"

TEST_LIB="$SCRIPT_DIR/lib/logto-apps-lib.sh"

test_create_spa_application_function_exists() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$TEST_LIB"
  
  if type create_spa_application > /dev/null 2>&1; then
    print_result "create_spa_application function exists" "PASS"
  else
    print_result "create_spa_application function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_create_studio_m2m_application_function_exists() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$TEST_LIB"
  
  if type create_studio_m2m_application > /dev/null 2>&1; then
    print_result "create_studio_m2m_application function exists" "PASS"
  else
    print_result "create_studio_m2m_application function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_create_spa_application_returns_app_id() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  export PGPASSWORD="test"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$TEST_LIB"
  
  # Mock API response
  set_mock_response curl '{"id":"spa-app-123","name":"Open Verifiable PUT"}'
  set_mock_response jq "spa-app-123"
  
  local result=$(create_spa_application '["http://localhost:5173/auth/callback"]' '["http://localhost:5173"]' 2>/dev/null)
  
  if [ -n "$result" ] && [ "$result" != "null" ]; then
    print_result "create_spa_application returns app ID" "PASS"
  else
    print_result "create_spa_application returns app ID" "FAIL" "No app ID returned"
  fi
  
  cleanup_mocks
}

test_create_studio_m2m_returns_id_and_secret() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  export PGPASSWORD="test"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$TEST_LIB"
  
  # Mock API response
  set_mock_response curl '{"id":"studio-app-123"}'
  set_mock_response jq "studio-app-123"
  
  local result=$(create_studio_m2m_application 2>/dev/null)
  local app_id=$(echo "$result" | cut -d'|' -f1)
  local app_secret=$(echo "$result" | cut -d'|' -f2)
  
  if [ -n "$app_id" ] && [ -n "$app_secret" ]; then
    print_result "create_studio_m2m returns ID and secret" "PASS"
  else
    print_result "create_studio_m2m returns ID and secret" "FAIL" "Missing ID or secret"
  fi
  
  cleanup_mocks
}

# Run all tests
run_test "create_spa_application function exists" test_create_spa_application_function_exists
run_test "create_studio_m2m_application function exists" test_create_studio_m2m_application_function_exists
run_test "create_spa_application returns app ID" test_create_spa_application_returns_app_id
run_test "create_studio_m2m returns ID and secret" test_create_studio_m2m_returns_id_and_secret

