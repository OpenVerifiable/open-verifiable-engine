#!/bin/sh
# Comparison tests to verify refactored matches original

. "$(dirname "$0")/test-runner.sh"

ORIGINAL_SCRIPT="/tmp/original-init-logto.sh"
REFACTORED_SCRIPT="$SCRIPT_DIR/init-logto.sh"

test_original_script_exists() {
  if [ -f "$ORIGINAL_SCRIPT" ]; then
    print_result "Original script exists" "PASS"
  else
    print_result "Original script exists" "SKIP" "Original not found at $ORIGINAL_SCRIPT"
  fi
}

test_all_critical_functions_present() {
  local critical_functions="wait_for_logto ensure_bootstrapper_app get_access_token create_spa_application create_studio_m2m_application create_webhook create_api_resource create_scopes create_studio_access_role create_admin_user setup_admin_privileges create_user_roles assign_scopes_to_user_roles configure_email_connector configure_sign_in_experience configure_urls save_configuration"
  
  local missing=""
  
  for func in $critical_functions; do
    # Check in libraries
    local found=false
    for lib in "$SCRIPT_DIR/lib"/*.sh; do
      if [ -f "$lib" ] && grep -q "^${func}()" "$lib"; then
        found=true
        break
      fi
    done
    
    if [ "$found" = false ]; then
      missing="$missing $func"
    fi
  done
  
  if [ -z "$missing" ]; then
    print_result "All critical functions present" "PASS"
  else
    print_result "All critical functions present" "FAIL" "Missing:$missing"
  fi
}

test_api_calls_match() {
  if [ ! -f "$ORIGINAL_SCRIPT" ]; then
    print_result "API calls match" "SKIP" "Original script not available"
    return
  fi
  
  # Count API calls in original
  local orig_post_apps=$(grep -c "POST.*applications" "$ORIGINAL_SCRIPT" || echo "0")
  local orig_post_hooks=$(grep -c "POST.*hooks" "$ORIGINAL_SCRIPT" || echo "0")
  local orig_post_resources=$(grep -c "POST.*resources" "$ORIGINAL_SCRIPT" || echo "0")
  local orig_post_roles=$(grep -c "POST.*roles" "$ORIGINAL_SCRIPT" || echo "0")
  
  # Count API calls in refactored (check all libraries)
  local ref_post_apps=0
  local ref_post_hooks=0
  local ref_post_resources=0
  local ref_post_roles=0
  
  for lib in "$SCRIPT_DIR/lib"/*.sh; do
    if [ -f "$lib" ]; then
      ref_post_apps=$((ref_post_apps + $(grep -c "POST.*applications" "$lib" || echo "0")))
      ref_post_hooks=$((ref_post_hooks + $(grep -c "POST.*hooks" "$lib" || echo "0")))
      ref_post_resources=$((ref_post_resources + $(grep -c "POST.*resources" "$lib" || echo "0")))
      ref_post_roles=$((ref_post_roles + $(grep -c "POST.*roles" "$lib" || echo "0")))
    fi
  done
  
  local all_match=true
  local issues=""
  
  if [ "$orig_post_apps" -gt 0 ] && [ "$ref_post_apps" -eq 0 ]; then
    all_match=false
    issues="$issues POST /applications missing;"
  fi
  if [ "$orig_post_hooks" -gt 0 ] && [ "$ref_post_hooks" -eq 0 ]; then
    all_match=false
    issues="$issues POST /hooks missing;"
  fi
  if [ "$orig_post_resources" -gt 0 ] && [ "$ref_post_resources" -eq 0 ]; then
    all_match=false
    issues="$issues POST /resources missing;"
  fi
  if [ "$orig_post_roles" -gt 0 ] && [ "$ref_post_roles" -eq 0 ]; then
    all_match=false
    issues="$issues POST /roles missing;"
  fi
  
  if [ "$all_match" = true ]; then
    print_result "API calls match" "PASS"
  else
    print_result "API calls match" "FAIL" "$issues"
  fi
}

test_database_operations_match() {
  if [ ! -f "$ORIGINAL_SCRIPT" ]; then
    print_result "Database operations match" "SKIP" "Original script not available"
    return
  fi
  
  # Check for critical database operations
  local orig_bootstrapper=$(grep -c "INSERT INTO applications.*bootstrapper" "$ORIGINAL_SCRIPT" || echo "0")
  local orig_update_secret=$(grep -c "UPDATE applications SET secret" "$ORIGINAL_SCRIPT" || echo "0")
  
  local ref_bootstrapper=0
  local ref_update_secret=0
  
  for lib in "$SCRIPT_DIR/lib"/*.sh; do
    if [ -f "$lib" ]; then
      ref_bootstrapper=$((ref_bootstrapper + $(grep -c "INSERT INTO applications.*bootstrapper" "$lib" || echo "0")))
      ref_update_secret=$((ref_update_secret + $(grep -c "UPDATE applications SET secret" "$lib" || echo "0")))
    fi
  done
  
  if [ "$orig_bootstrapper" -gt 0 ] && [ "$ref_bootstrapper" -gt 0 ]; then
    print_result "Database operations match" "PASS"
  else
    print_result "Database operations match" "FAIL" "Bootstrapper: orig=$orig_bootstrapper ref=$ref_bootstrapper"
  fi
}

test_file_operations_match() {
  if [ ! -f "$ORIGINAL_SCRIPT" ]; then
    print_result "File operations match" "SKIP" "Original script not available"
    return
  fi
  
  # Check for critical file writes
  local orig_vite_app=$(grep -c "VITE_LOGTO_APP_ID=" "$ORIGINAL_SCRIPT" || echo "0")
  local orig_studio_app=$(grep -c "LOGTO_STUDIO_APP_ID=" "$ORIGINAL_SCRIPT" || echo "0")
  local orig_webhook=$(grep -c "LOGTO_WEBHOOK_SECRET=" "$ORIGINAL_SCRIPT" || echo "0")
  
  local ref_vite_app=0
  local ref_studio_app=0
  local ref_webhook=0
  
  for lib in "$SCRIPT_DIR/lib"/*.sh "$REFACTORED_SCRIPT"; do
    if [ -f "$lib" ]; then
      ref_vite_app=$((ref_vite_app + $(grep -c "VITE_LOGTO_APP_ID=" "$lib" || echo "0")))
      ref_studio_app=$((ref_studio_app + $(grep -c "LOGTO_STUDIO_APP_ID=" "$lib" || echo "0")))
      ref_webhook=$((ref_webhook + $(grep -c "LOGTO_WEBHOOK_SECRET=" "$lib" || echo "0")))
    fi
  done
  
  if [ "$orig_vite_app" -gt 0 ] && [ "$ref_vite_app" -gt 0 ] && \
     [ "$orig_studio_app" -gt 0 ] && [ "$ref_studio_app" -gt 0 ] && \
     [ "$orig_webhook" -gt 0 ] && [ "$ref_webhook" -gt 0 ]; then
    print_result "File operations match" "PASS"
  else
    print_result "File operations match" "FAIL" "Vite: $orig_vite_app/$ref_vite_app Studio: $orig_studio_app/$ref_studio_app Webhook: $orig_webhook/$ref_webhook"
  fi
}

# Run all comparison tests
run_test "Original script exists" test_original_script_exists
run_test "All critical functions present" test_all_critical_functions_present
run_test "API calls match" test_api_calls_match
run_test "Database operations match" test_database_operations_match
run_test "File operations match" test_file_operations_match

