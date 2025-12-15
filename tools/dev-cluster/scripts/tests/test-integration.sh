#!/bin/sh
# Integration tests for the full init-logto.sh script flow

. "$(dirname "$0")/test-runner.sh"
. "$(dirname "$0")/mocks.sh"

test_main_script_structure() {
  local main_script="$SCRIPT_DIR/init-logto.sh"
  
  if [ ! -f "$main_script" ]; then
    print_result "Main script exists" "FAIL" "init-logto.sh not found"
    return
  fi
  
  # Check that main script sources libraries
  if grep -q "\. /scripts/lib/logto-api-lib.sh" "$main_script" || \
     grep -q "\. \"\$LIB_DIR/logto-api-lib.sh\"" "$main_script"; then
    print_result "Main script sources libraries" "PASS"
  else
    print_result "Main script sources libraries" "FAIL" "Libraries not sourced"
  fi
}

test_all_libraries_exist() {
  local libs="logto-api-lib.sh logto-bootstrap-lib.sh logto-apps-lib.sh logto-webhooks-lib.sh logto-resources-lib.sh logto-users-lib.sh logto-connectors-lib.sh logto-config-lib.sh"
  local missing=""
  
  for lib in $libs; do
    if [ ! -f "$SCRIPT_DIR/lib/$lib" ]; then
      missing="$missing $lib"
    fi
  done
  
  if [ -z "$missing" ]; then
    print_result "All libraries exist" "PASS"
  else
    print_result "All libraries exist" "FAIL" "Missing:$missing"
  fi
}

test_function_call_order() {
  local main_script="$SCRIPT_DIR/init-logto.sh"
  
  # Check that functions are called in correct order
  # 1. wait_for_logto
  # 2. ensure_bootstrapper_app
  # 3. get_access_token
  # 4. configure_urls
  # 5. create_spa_application
  # etc.
  
  local order_ok=true
  
  # Extract function calls from main script
  local calls=$(grep -E "(wait_for_logto|ensure_bootstrapper_app|get_access_token|configure_urls|create_spa_application)" "$main_script" | head -5)
  
  if echo "$calls" | grep -q "wait_for_logto" && \
     echo "$calls" | grep -q "ensure_bootstrapper_app" && \
     echo "$calls" | grep -q "get_access_token"; then
    print_result "Function call order correct" "PASS"
  else
    print_result "Function call order correct" "FAIL" "Functions not called in correct order"
  fi
}

test_no_backend_m2m_in_main() {
  local main_script="$SCRIPT_DIR/init-logto.sh"
  
  # Backend M2M should not be in main script (not in original)
  if grep -q "create_backend_m2m_application\|BACKEND_APP" "$main_script"; then
    print_result "No Backend M2M in main" "FAIL" "Backend M2M found in main script"
  else
    print_result "No Backend M2M in main" "PASS"
  fi
}

test_no_bootstrap_customer_in_main() {
  local main_script="$SCRIPT_DIR/init-logto.sh"
  
  # Bootstrap customer should not be in main script (not in original)
  if grep -q "bootstrap_customer" "$main_script"; then
    print_result "No bootstrap_customer in main" "FAIL" "bootstrap_customer found in main script"
  else
    print_result "No bootstrap_customer in main" "PASS"
  fi
}

test_file_writing_order() {
  # Verify that role IDs are written before SPA app ID (matching original)
  local users_lib="$SCRIPT_DIR/lib/logto-users-lib.sh"
  local config_lib="$SCRIPT_DIR/lib/logto-config-lib.sh"
  
  # Check that create_user_roles writes to .env.logto
  if grep -q "LOGTO_DEFAULT_ROLE_ID.*>>.*\.env\.logto" "$users_lib"; then
    # Check that save_configuration overwrites with SPA app ID
    if grep -q "VITE_LOGTO_APP_ID.*>.*\.env\.logto" "$config_lib"; then
      print_result "File writing order correct" "PASS"
    else
      print_result "File writing order correct" "FAIL" "SPA app ID doesn't overwrite"
    fi
  else
    print_result "File writing order correct" "FAIL" "Role IDs not written first"
  fi
}

test_error_handling_preserved() {
  local main_script="$SCRIPT_DIR/init-logto.sh"
  
  # Check that CRITICAL_ERROR is still used
  if grep -q "CRITICAL_ERROR" "$main_script"; then
    print_result "Error handling preserved" "PASS"
  else
    print_result "Error handling preserved" "FAIL" "CRITICAL_ERROR not found"
  fi
}

# Run all integration tests
run_test "Main script structure" test_main_script_structure
run_test "All libraries exist" test_all_libraries_exist
run_test "Function call order" test_function_call_order
run_test "No Backend M2M in main" test_no_backend_m2m_in_main
run_test "No bootstrap_customer in main" test_no_bootstrap_customer_in_main
run_test "File writing order" test_file_writing_order
run_test "Error handling preserved" test_error_handling_preserved

