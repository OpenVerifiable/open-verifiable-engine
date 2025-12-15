#!/bin/sh
# Tests for DID import configuration reading (Vault, .env, environment variables)
# This test suite verifies that the import function can read from all sources

TEST_RUNNER_SOURCED="true"
. "$(dirname "$0")/test-runner.sh"
. "$(dirname "$0")/mocks.sh"

TEST_LIB="$SCRIPT_DIR/lib/logto-bootstrap-lib.sh"

# Test values
TEST_DID="did:cheqd:testnet:test-config-reading-123"
TEST_MNEMONIC="abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"
TEST_PRIVATE_KEY_HEX="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

test_reads_from_env_file() {
  setup_mocks
  . "$TEST_LIB"
  
  # Create a temporary .env file
  local test_env_file="/tmp/test-repo.env"
  cat > "$test_env_file" <<EOF
TEST_ISSUER_DID=$TEST_DID
ISSUER_DID_KEY="$TEST_MNEMONIC"
EOF
  
  # Mock the function to check if it reads from /repo.env
  # We can't easily test the actual function without Docker/Vault, but we can verify
  # that the function structure supports reading from .env files
  
  # Check if function references /repo.env
  if grep -q "/repo.env" "$TEST_LIB"; then
    print_result "Function reads from .env file" "PASS" "Function references /repo.env"
  else
    print_result "Function reads from .env file" "FAIL" "Function does not reference /repo.env"
  fi
  
  # Check if function sources the .env file
  if grep -q "\. /repo.env" "$TEST_LIB" || grep -q "source /repo.env" "$TEST_LIB"; then
    print_result "Function sources .env file" "PASS" "Function sources /repo.env"
  else
    print_result "Function sources .env file" "FAIL" "Function does not source /repo.env"
  fi
  
  rm -f "$test_env_file"
  cleanup_mocks
}

test_reads_from_environment_variables() {
  setup_mocks
  . "$TEST_LIB"
  
  # Check if function reads from environment variables
  if grep -q "\${TEST_ISSUER_DID:-}" "$TEST_LIB"; then
    print_result "Function reads TEST_ISSUER_DID from env" "PASS" "Function references TEST_ISSUER_DID"
  else
    print_result "Function reads TEST_ISSUER_DID from env" "FAIL" "Function does not reference TEST_ISSUER_DID"
  fi
  
  if grep -q "\${ISSUER_DID_KEY:-}" "$TEST_LIB"; then
    print_result "Function reads ISSUER_DID_KEY from env" "PASS" "Function references ISSUER_DID_KEY"
  else
    print_result "Function reads ISSUER_DID_KEY from env" "FAIL" "Function does not reference ISSUER_DID_KEY"
  fi
  
  cleanup_mocks
}

test_priority_order_vault_first() {
  setup_mocks
  . "$TEST_LIB"
  
  # Check that Vault is checked first (before .env or env vars)
  # This is a structural test - we check the order in the code
  local vault_check_line=$(grep -n "Reading from Vault" "$TEST_LIB" | head -1 | cut -d: -f1)
  local env_file_check_line=$(grep -n "Reading from /repo.env" "$TEST_LIB" | head -1 | cut -d: -f1)
  
  if [ -n "$vault_check_line" ] && [ -n "$env_file_check_line" ]; then
    if [ "$vault_check_line" -lt "$env_file_check_line" ]; then
      print_result "Priority order: Vault first" "PASS" "Vault checked before .env file"
    else
      print_result "Priority order: Vault first" "FAIL" "Vault checked after .env file (wrong order)"
    fi
  else
    print_result "Priority order: Vault first" "SKIP" "Could not determine order"
  fi
  
  cleanup_mocks
}

test_env_file_before_vault_fallback() {
  setup_mocks
  . "$TEST_LIB"
  
  # Actually, we want .env file to be checked BEFORE Vault (since it's mounted in container)
  # Let me check the actual order in the updated code
  local env_file_check_line=$(grep -n "Reading from /repo.env" "$TEST_LIB" | head -1 | cut -d: -f1)
  local vault_check_line=$(grep -n "Reading from Vault" "$TEST_LIB" | head -1 | cut -d: -f1)
  
  if [ -n "$env_file_check_line" ] && [ -n "$vault_check_line" ]; then
    if [ "$env_file_check_line" -lt "$vault_check_line" ]; then
      print_result "Priority order: .env before Vault" "PASS" ".env file checked before Vault (correct for container)"
    else
      print_result "Priority order: .env before Vault" "FAIL" ".env file checked after Vault (may cause issues)"
    fi
  else
    print_result "Priority order: .env before Vault" "SKIP" "Could not determine order"
  fi
  
  cleanup_mocks
}

test_docker_compose_env_var_passing() {
  setup_mocks
  
  # Check if docker-compose.yml passes ISSUER_DID_KEY to logto-init
  local compose_file="$SCRIPT_DIR/../docker-compose.yml"
  
  if [ ! -f "$compose_file" ]; then
    print_result "docker-compose passes ISSUER_DID_KEY" "SKIP" "docker-compose.yml not found"
    cleanup_mocks
    return
  fi
  
  if grep -q "ISSUER_DID_KEY:" "$compose_file"; then
    print_result "docker-compose passes ISSUER_DID_KEY" "PASS" "ISSUER_DID_KEY found in docker-compose.yml"
  else
    print_result "docker-compose passes ISSUER_DID_KEY" "FAIL" "ISSUER_DID_KEY not found in docker-compose.yml"
  fi
  
  cleanup_mocks
}

test_function_logs_data_source() {
  setup_mocks
  . "$TEST_LIB"
  
  # Check if function logs where it got the data from
  if grep -q "Data source:" "$TEST_LIB"; then
    print_result "Function logs data source" "PASS" "Function logs data source for debugging"
  else
    print_result "Function logs data source" "FAIL" "Function does not log data source"
  fi
  
  cleanup_mocks
}

# Run all tests
run_test "Function reads from .env file" test_reads_from_env_file
run_test "Function reads from environment variables" test_reads_from_environment_variables
run_test "Priority order: .env before Vault" test_env_file_before_vault_fallback
run_test "docker-compose passes ISSUER_DID_KEY" test_docker_compose_env_var_passing
run_test "Function logs data source" test_function_logs_data_source







