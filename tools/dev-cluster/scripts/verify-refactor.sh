#!/bin/sh
# Comprehensive verification script to ensure refactored init-logto.sh matches original

set -e

ORIGINAL="/tmp/original-init-logto.sh"
CURRENT="./init-logto.sh"
LIB_DIR="./lib"
REPORT="./refactor-verification-report.txt"

echo "🔍 Comprehensive Refactoring Verification" > "$REPORT"
echo "=========================================" >> "$REPORT"
echo "Date: $(date)" >> "$REPORT"
echo "" >> "$REPORT"

# Check if original exists
if [ ! -f "$ORIGINAL" ]; then
  echo "❌ ERROR: Original script not found at $ORIGINAL"
  echo "   Run: git show HEAD:tools/dev-cluster/scripts/init-logto.sh > /tmp/original-init-logto.sh"
  exit 1
fi

echo "✅ Original script found: $(wc -l < "$ORIGINAL") lines"
echo "✅ Current script found: $(wc -l < "$CURRENT") lines"
echo ""

# 1. Verify all critical operations exist
echo "1. Verifying Critical Operations..." | tee -a "$REPORT"
echo "-----------------------------------" | tee -a "$REPORT"

check_operation() {
  local name="$1"
  local pattern="$2"
  local orig_count=$(grep -c "$pattern" "$ORIGINAL" 2>/dev/null || echo "0")
  local current_count=$(grep -c "$pattern" "$CURRENT" 2>/dev/null || echo "0")
  
  # Check in libraries too
  local lib_count=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_count=$((lib_count + $(grep -c "$pattern" "$lib" 2>/dev/null || echo "0")))
    fi
  done
  
  local total=$((current_count + lib_count))
  
  if [ "$orig_count" -gt 0 ] && [ "$total" -eq 0 ]; then
    echo "  ❌ MISSING: $name (found $orig_count in original, 0 in refactored)" | tee -a "$REPORT"
    return 1
  elif [ "$orig_count" -gt 0 ] && [ "$total" -gt 0 ]; then
    echo "  ✅ FOUND: $name (orig: $orig_count, refactored: $total)" | tee -a "$REPORT"
    return 0
  elif [ "$orig_count" -eq 0 ] && [ "$total" -gt 0 ]; then
    echo "  ⚠️  NEW: $name (not in original, but in refactored: $total)" | tee -a "$REPORT"
    return 0
  else
    echo "  ℹ️  SKIP: $name (not in either)" | tee -a "$REPORT"
    return 0
  fi
}

# Critical API operations
check_operation "POST /applications (SPA)" "POST.*applications.*SPA\|POST.*applications.*Open Verifiable PUT"
check_operation "POST /applications (Studio M2M)" "POST.*applications.*Studio\|POST.*applications.*Cheqd Studio"
check_operation "POST /hooks" "POST.*hooks"
check_operation "POST /resources" "POST.*resources"
check_operation "POST /resources/.*/scopes" "POST.*resources.*scopes"
check_operation "POST /roles" "POST.*roles"
check_operation "POST /users" "POST.*users"
check_operation "POST /connectors" "POST.*connectors"
check_operation "PATCH /sign-in-exp" "PATCH.*sign-in-exp"
check_operation "PATCH /applications" "PATCH.*applications"
check_operation "PUT /applications/.*/roles" "PUT.*applications.*roles"

# Critical database operations
check_operation "INSERT applications (bootstrapper)" "INSERT INTO applications.*bootstrapper"
check_operation "UPDATE applications (secret)" "UPDATE applications SET secret"
check_operation "INSERT identifier (DID)" "INSERT INTO identifier"
check_operation "INSERT key (DID)" "INSERT INTO key"

# Critical file operations
check_operation "Write VITE_LOGTO_APP_ID" "VITE_LOGTO_APP_ID="
check_operation "Write LOGTO_STUDIO_APP_ID" "LOGTO_STUDIO_APP_ID="
check_operation "Write LOGTO_DEFAULT_ROLE_ID" "LOGTO_DEFAULT_ROLE_ID="
check_operation "Write LOGTO_TESTNET_ROLE_ID" "LOGTO_TESTNET_ROLE_ID="
check_operation "Write LOGTO_MAINNET_ROLE_ID" "LOGTO_MAINNET_ROLE_ID="
check_operation "Write LOGTO_WEBHOOK_SECRET" "LOGTO_WEBHOOK_SECRET="

# Critical Vault operations
check_operation "vault_upsert function" "vault_upsert\(\)"
check_operation "Vault LOGTO_WEBHOOK_SECRET" "vault_upsert.*LOGTO_WEBHOOK_SECRET"
check_operation "Vault LOGTO_DEFAULT_ROLE_ID" "vault_upsert.*LOGTO_DEFAULT_ROLE_ID"

echo "" | tee -a "$REPORT"

# 2. Verify function definitions
echo "2. Verifying Function Definitions..." | tee -a "$REPORT"
echo "-------------------------------------" | tee -a "$REPORT"

# Functions that should exist
REQUIRED_FUNCTIONS="logto_api vault_upsert wait_for_logto wait_for_studio ensure_bootstrapper_app get_access_token create_spa_application create_studio_m2m_application create_webhook create_api_resource create_scopes create_studio_access_role create_admin_user setup_admin_privileges create_user_roles assign_scopes_to_user_roles configure_email_connector configure_sign_in_experience configure_urls save_configuration import_test_issuer_did_to_veramo"

for func in $REQUIRED_FUNCTIONS; do
  found=false
  for file in "$CURRENT" "$LIB_DIR"/*.sh; do
    if [ -f "$file" ] && grep -q "^${func}()" "$file" 2>/dev/null; then
      echo "  ✅ Found: $func() in $(basename "$file")" | tee -a "$REPORT"
      found=true
      break
    fi
  done
  if [ "$found" = false ]; then
    echo "  ❌ MISSING: $func()" | tee -a "$REPORT"
  fi
done

echo "" | tee -a "$REPORT"

# 3. Verify variable usage
echo "3. Verifying Variable Usage..." | tee -a "$REPORT"
echo "-------------------------------" | tee -a "$REPORT"

CRITICAL_VARS="ACCESS_TOKEN SPA_APP_ID STUDIO_APP_ID WEBHOOK_ID WEBHOOK_SECRET RESOURCE_ID SCOPE_ID ROLE_ID ADMIN_USER_ID DEFAULT_ROLE_ID TESTNET_ROLE_ID MAINNET_ROLE_ID FRONTEND_REDIRECT_URIS FRONTEND_POST_LOGOUT_URIS"

for var in $CRITICAL_VARS; do
  orig_uses=$(grep -o "\$$var\|$var=" "$ORIGINAL" 2>/dev/null | wc -l)
  current_uses=$(grep -o "\$$var\|$var=" "$CURRENT" 2>/dev/null | wc -l)
  lib_uses=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_uses=$((lib_uses + $(grep -o "\$$var\|$var=" "$lib" 2>/dev/null | wc -l)))
    fi
  done
  total=$((current_uses + lib_uses))
  
  if [ "$orig_uses" -gt 0 ] && [ "$total" -eq 0 ]; then
    echo "  ❌ MISSING: $var (used $orig_uses times in original, 0 in refactored)" | tee -a "$REPORT"
  elif [ "$orig_uses" -gt 0 ] && [ "$total" -gt 0 ]; then
    echo "  ✅ FOUND: $var (orig: $orig_uses, refactored: $total)" | tee -a "$REPORT"
  fi
done

echo "" | tee -a "$REPORT"

# 4. Check for features NOT in original
echo "4. Checking for New Features (Not in Original)..." | tee -a "$REPORT"
echo "--------------------------------------------------" | tee -a "$REPORT"

# Backend M2M app
if grep -q "Backend.*M2M\|backend.*m2m\|BACKEND_APP_ID" "$CURRENT" "$LIB_DIR"/*.sh 2>/dev/null && ! grep -q "Backend.*M2M\|backend.*m2m\|BACKEND_APP_ID" "$ORIGINAL" 2>/dev/null; then
  echo "  ⚠️  NEW FEATURE: Backend M2M Application (not in original)" | tee -a "$REPORT"
fi

# Bootstrap customer
if grep -q "bootstrap_customer\|Bootstrap.*customer" "$CURRENT" "$LIB_DIR"/*.sh 2>/dev/null && ! grep -q "bootstrap_customer\|Bootstrap.*customer" "$ORIGINAL" 2>/dev/null; then
  echo "  ⚠️  NEW FEATURE: Bootstrap Customer function (not in original)" | tee -a "$REPORT"
fi

# Python3/bcrypt
if grep -q "python3\|py3-pip\|bcrypt" "$CURRENT" 2>/dev/null && ! grep -q "python3\|py3-pip\|bcrypt" "$ORIGINAL" 2>/dev/null; then
  echo "  ⚠️  NEW FEATURE: Python3/bcrypt installation (not in original)" | tee -a "$REPORT"
fi

# API key library
if grep -q "create-api-key-lib\|create_system_admin_api_key" "$CURRENT" 2>/dev/null && ! grep -q "create-api-key-lib\|create_system_admin_api_key" "$ORIGINAL" 2>/dev/null; then
  echo "  ⚠️  NEW FEATURE: API key library loading (not in original)" | tee -a "$REPORT"
fi

echo "" | tee -a "$REPORT"

# 5. Summary
echo "5. Summary" | tee -a "$REPORT"
echo "---------" | tee -a "$REPORT"
echo "" | tee -a "$REPORT"

errors=$(grep -c "❌ MISSING" "$REPORT" 2>/dev/null || echo "0")
warnings=$(grep -c "⚠️" "$REPORT" 2>/dev/null || echo "0")

echo "Errors (missing functionality): $errors" | tee -a "$REPORT"
echo "Warnings (new features): $warnings" | tee -a "$REPORT"
echo "" | tee -a "$REPORT"

if [ "$errors" -gt 0 ]; then
  echo "❌ VERIFICATION FAILED: Missing functionality detected!" | tee -a "$REPORT"
  echo "   Review the report above and fix missing operations." | tee -a "$REPORT"
  exit 1
else
  echo "✅ VERIFICATION PASSED: All critical operations found" | tee -a "$REPORT"
  if [ "$warnings" -gt 0 ]; then
    echo "   Note: $warnings new feature(s) detected (not in original)" | tee -a "$REPORT"
    echo "   These may be intentional additions or need to be removed." | tee -a "$REPORT"
  fi
  exit 0
fi

