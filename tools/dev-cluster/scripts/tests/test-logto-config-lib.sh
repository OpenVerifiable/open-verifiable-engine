#!/bin/sh
# Tests for logto-config-lib.sh

. "$(dirname "$0")/test-runner.sh"
. "$(dirname "$0")/mocks.sh"

TEST_LIB="$SCRIPT_DIR/lib/logto-config-lib.sh"

test_configure_urls_function_exists() {
  setup_mocks
  . "$TEST_LIB"
  
  if type configure_urls > /dev/null 2>&1; then
    print_result "configure_urls function exists" "PASS"
  else
    print_result "configure_urls function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_save_configuration_function_exists() {
  setup_mocks
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$TEST_LIB"
  
  if type save_configuration > /dev/null 2>&1; then
    print_result "save_configuration function exists" "PASS"
  else
    print_result "save_configuration function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_configure_urls_handles_ngrok_url() {
  setup_mocks
  export NGROK_FRONTEND_URL="https://test.ngrok.io"
  . "$TEST_LIB"
  
  configure_urls > /dev/null 2>&1
  
  if [ -n "$FRONTEND_REDIRECT_URIS" ] && echo "$FRONTEND_REDIRECT_URIS" | grep -q "test.ngrok.io"; then
    print_result "configure_urls handles ngrok URL" "PASS"
  else
    print_result "configure_urls handles ngrok URL" "FAIL" "Ngrok URL not included"
  fi
  
  cleanup_mocks
}

test_configure_urls_fallback_to_localhost() {
  setup_mocks
  unset NGROK_FRONTEND_URL
  . "$TEST_LIB"
  
  configure_urls > /dev/null 2>&1
  
  if [ -n "$FRONTEND_REDIRECT_URIS" ] && echo "$FRONTEND_REDIRECT_URIS" | grep -q "localhost"; then
    print_result "configure_urls fallback to localhost" "PASS"
  else
    print_result "configure_urls fallback to localhost" "FAIL" "Localhost not in redirect URIs"
  fi
  
  cleanup_mocks
}

test_save_configuration_writes_env_file() {
  setup_mocks
  export VAULT_ADDR="http://test-vault:8200"
  export VAULT_TOKEN="test-token"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$TEST_LIB"
  
  local test_env_file="$TEST_SHARED_DIR/.env.logto"
  
  save_configuration \
    "spa-app-123" \
    "studio-app-456" \
    "studio-secret" \
    "webhook-secret-789" \
    "default-role-1" \
    "testnet-role-2" \
    "mainnet-role-3" \
    "feedback-admin-role-4" \
    > /dev/null 2>&1
  
  if [ -f "$test_env_file" ]; then
    if grep -q "VITE_LOGTO_APP_ID=spa-app-123" "$test_env_file"; then
      print_result "save_configuration writes env file" "PASS"
    else
      print_result "save_configuration writes env file" "FAIL" "SPA app ID not in file"
    fi
  else
    print_result "save_configuration writes env file" "FAIL" "Env file not created"
  fi
  
  cleanup_mocks
}

test_save_configuration_includes_studio_credentials() {
  setup_mocks
  export VAULT_ADDR="http://test-vault:8200"
  export VAULT_TOKEN="test-token"
  
  . "$SCRIPT_DIR/lib/logto-api-lib.sh"
  . "$TEST_LIB"
  
  local test_env_file="$TEST_SHARED_DIR/.env.logto"
  
  save_configuration \
    "spa-app-123" \
    "studio-app-456" \
    "studio-secret" \
    "webhook-secret-789" \
    "default-role-1" \
    "testnet-role-2" \
    "mainnet-role-3" \
    "feedback-admin-role-4" \
    > /dev/null 2>&1
  
  if grep -q "LOGTO_STUDIO_APP_ID=studio-app-456" "$test_env_file" && \
     grep -q "LOGTO_STUDIO_APP_SECRET=studio-secret" "$test_env_file"; then
    print_result "save_configuration includes studio credentials" "PASS"
  else
    print_result "save_configuration includes studio credentials" "FAIL" "Studio credentials missing"
  fi
  
  cleanup_mocks
}

# Run all tests
run_test "configure_urls function exists" test_configure_urls_function_exists
run_test "save_configuration function exists" test_save_configuration_function_exists
run_test "configure_urls handles ngrok URL" test_configure_urls_handles_ngrok_url
run_test "configure_urls fallback to localhost" test_configure_urls_fallback_to_localhost
run_test "save_configuration writes env file" test_save_configuration_writes_env_file
run_test "save_configuration includes studio credentials" test_save_configuration_includes_studio_credentials

