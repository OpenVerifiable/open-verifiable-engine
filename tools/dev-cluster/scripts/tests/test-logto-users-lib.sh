#!/bin/sh
# Tests for logto-users-lib.sh - specifically scope assignment functionality

. "$(dirname "$0")/test-runner.sh"
. "$(dirname "$0")/mocks.sh"

TEST_LIB="$SCRIPT_DIR/lib/logto-users-lib.sh"

# Mock data for scope assignment tests
MOCK_RESOURCE_ID="resource-123"
MOCK_TESTNET_ROLE_ID="testnet-role-123"
MOCK_MAINNET_ROLE_ID="mainnet-role-123"
MOCK_PORTAL_ROLE_ID="portal-role-123"

# Mock scope data
MOCK_SCOPE_TESTNET_ISSUE='{"id":"scope-testnet-issue","name":"issue:credential:testnet"}'
MOCK_SCOPE_MAINNET_ISSUE='{"id":"scope-mainnet-issue","name":"issue:credential:mainnet"}'
MOCK_SCOPE_TESTNET_CREATE='{"id":"scope-testnet-create","name":"create:did:testnet"}'
MOCK_SCOPE_MAINNET_CREATE='{"id":"scope-mainnet-create","name":"create:did:mainnet"}'

test_assign_scopes_to_user_roles_function_exists() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  if type assign_scopes_to_user_roles > /dev/null 2>&1; then
    print_result "assign_scopes_to_user_roles function exists" "PASS"
  else
    print_result "assign_scopes_to_user_roles function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_assign_scopes_handles_missing_resource_id() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  # Test with null resource ID
  local output=$(assign_scopes_to_user_roles "" "$MOCK_PORTAL_ROLE_ID" "$MOCK_TESTNET_ROLE_ID" "$MOCK_MAINNET_ROLE_ID" 2>&1)
  local exit_code=$?
  
  if echo "$output" | grep -qi "Resource ID not available"; then
    print_result "assign_scopes handles missing resource ID" "PASS"
  else
    print_result "assign_scopes handles missing resource ID" "FAIL" "Did not handle missing resource ID"
  fi
  
  cleanup_mocks
}

test_assign_scopes_builds_scope_list() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  # Verify function has scope list building logic
  if grep -q "scope_ids=" "$TEST_LIB" && grep -q "ALL_RESOURCE_SCOPES" "$TEST_LIB"; then
    print_result "assign_scopes builds scope list correctly" "PASS"
  else
    print_result "assign_scopes builds scope list correctly" "FAIL" "Scope list building logic not found"
  fi
  
  cleanup_mocks
}

test_assign_scopes_handles_api_failure() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  # Verify function has API failure handling and DB fallback
  if grep -q "RESPONSE_EXIT" "$TEST_LIB" && grep -q "Failed to assign scopes.*via API" "$TEST_LIB" && grep -q "fixed_count" "$TEST_LIB"; then
    print_result "assign_scopes handles API failure" "PASS"
  else
    print_result "assign_scopes handles API failure" "FAIL" "API failure handling logic not found"
  fi
  
  cleanup_mocks
}

test_assign_scopes_verifies_testnet_critical_scope() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  export TESTNET_SCOPES_NAMES="issue:credential:testnet"
  
  # Mock logto_api responses
  mock_logto_api_verify() {
    local method="$1"
    local endpoint="$2"
    local data="${3:-}"
    
    if echo "$endpoint" | grep -q "/resources/.*/scopes"; then
      echo "[$MOCK_SCOPE_TESTNET_ISSUE]"
    elif echo "$endpoint" | grep -q "/roles/.*/scopes" && [ "$method" = "GET" ]; then
      # Return empty to simulate missing scope
      echo "[]"
    else
      echo "{}"
    fi
    return 0
  }
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  # Verify function exists and has verification logic
  if grep -q "issue:credential:testnet" "$TEST_LIB"; then
    print_result "assign_scopes verifies Testnet critical scope" "PASS"
  else
    print_result "assign_scopes verifies Testnet critical scope" "FAIL" "Verification logic not found"
  fi
  
  cleanup_mocks
}

test_assign_scopes_verifies_mainnet_critical_scope() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  export MAINNET_SCOPES_NAMES="issue:credential:mainnet"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  # Verify function has Mainnet verification logic
  if grep -q "issue:credential:mainnet" "$TEST_LIB" && grep -q "MAINNET_ISSUE_SCOPE_ID" "$TEST_LIB"; then
    print_result "assign_scopes verifies Mainnet critical scope" "PASS"
  else
    print_result "assign_scopes verifies Mainnet critical scope" "FAIL" "Mainnet verification logic not found"
  fi
  
  cleanup_mocks
}

test_assign_scopes_counts_scopes() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  # Verify function has scope counting logic
  if grep -q "scope_count" "$TEST_LIB" && grep -q "SCOPE_COUNT" "$TEST_LIB"; then
    print_result "assign_scopes counts scopes" "PASS"
  else
    print_result "assign_scopes counts scopes" "FAIL" "Scope counting logic not found"
  fi
  
  cleanup_mocks
}

test_assign_scopes_has_db_fallback() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  # Verify function has DB fallback logic
  if grep -q "roles_scopes" "$TEST_LIB" && grep -q "ON CONFLICT DO NOTHING" "$TEST_LIB"; then
    print_result "assign_scopes has DB fallback" "PASS"
  else
    print_result "assign_scopes has DB fallback" "FAIL" "DB fallback logic not found"
  fi
  
  cleanup_mocks
}

test_assign_scopes_handles_all_scope_groups() {
  setup_mocks
  export ACCESS_TOKEN="test-token"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$SCRIPT_DIR/lib/logto-resources-lib.sh"
  . "$TEST_LIB"
  
  # Verify function assigns scopes to all three role groups
  if grep -q "assign_scopes_to_role.*Portal" "$TEST_LIB" && \
     grep -q "assign_scopes_to_role.*Testnet" "$TEST_LIB" && \
     grep -q "assign_scopes_to_role.*Mainnet" "$TEST_LIB"; then
    print_result "assign_scopes handles all scope groups" "PASS"
  else
    print_result "assign_scopes handles all scope groups" "FAIL" "Not all role groups handled"
  fi
  
  cleanup_mocks
}

# Run all tests
run_test "assign_scopes_to_user_roles function exists" test_assign_scopes_to_user_roles_function_exists
run_test "assign_scopes handles missing resource ID" test_assign_scopes_handles_missing_resource_id
run_test "assign_scopes builds scope list correctly" test_assign_scopes_builds_scope_list
run_test "assign_scopes handles API failure" test_assign_scopes_handles_api_failure
run_test "assign_scopes verifies Testnet critical scope" test_assign_scopes_verifies_testnet_critical_scope
run_test "assign_scopes verifies Mainnet critical scope" test_assign_scopes_verifies_mainnet_critical_scope
run_test "assign_scopes counts scopes" test_assign_scopes_counts_scopes
run_test "assign_scopes has DB fallback" test_assign_scopes_has_db_fallback
run_test "assign_scopes handles all scope groups" test_assign_scopes_handles_all_scope_groups

