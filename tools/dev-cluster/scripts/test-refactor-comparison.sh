#!/bin/sh
# Comprehensive comparison script to verify refactored init-logto.sh matches original

echo "🔍 Comparing Original vs Refactored Scripts"
echo "=========================================="
echo ""

ORIGINAL="/tmp/original-init-logto.sh"
REFACTORED="./init-logto.sh"
LIB_DIR="./lib"

# Check if files exist
if [ ! -f "$ORIGINAL" ]; then
  echo "❌ Original script not found at $ORIGINAL"
  echo "   Run: git show HEAD:tools/dev-cluster/scripts/init-logto.sh > /tmp/original-init-logto.sh"
  exit 1
fi

if [ ! -f "$REFACTORED" ]; then
  echo "❌ Refactored script not found at $REFACTORED"
  exit 1
fi

echo "✅ Files found"
echo ""

# 1. Check critical variables and their usage
echo "1️⃣  Checking Critical Variables..."
echo "-----------------------------------"

VARS_TO_CHECK="ACCESS_TOKEN SPA_APP_ID STUDIO_APP_ID BACKEND_APP_ID WEBHOOK_ID WEBHOOK_SECRET RESOURCE_ID SCOPE_ID ROLE_ID ADMIN_USER_ID DEFAULT_ROLE_ID TESTNET_ROLE_ID MAINNET_ROLE_ID FEEDBACK_ADMIN_ROLE_ID FRONTEND_REDIRECT_URIS FRONTEND_POST_LOGOUT_URIS"

for var in $VARS_TO_CHECK; do
  orig_count=$(grep -c "\$$var\|$var=" "$ORIGINAL" 2>/dev/null || echo "0")
  ref_count=$(grep -c "\$$var\|$var=" "$REFACTORED" 2>/dev/null || echo "0")
  
  # Also check in library files
  lib_count=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_count=$((lib_count + $(grep -c "\$$var\|$var=" "$lib" 2>/dev/null || echo "0")))
    fi
  done
  
  total_ref=$((ref_count + lib_count))
  
  if [ "$orig_count" -gt 0 ] && [ "$total_ref" -eq 0 ]; then
    echo "  ⚠️  $var: Found in original ($orig_count) but missing in refactored"
  elif [ "$orig_count" -eq 0 ] && [ "$total_ref" -gt 0 ]; then
    echo "  ℹ️  $var: Added in refactored ($total_ref) but not in original"
  elif [ "$orig_count" -gt 0 ] && [ "$total_ref" -gt 0 ]; then
    echo "  ✅ $var: Found in both (orig: $orig_count, ref: $total_ref)"
  fi
done

echo ""

# 2. Check function definitions
echo "2️⃣  Checking Function Definitions..."
echo "-------------------------------------"

# Extract function names from original
ORIG_FUNCS=$(grep -E "^[a-zA-Z_][a-zA-Z0-9_]*\(\)" "$ORIGINAL" | sed 's/().*//' | sort -u)

# Extract function names from refactored + libraries
REF_FUNCS=""
for file in "$REFACTORED" "$LIB_DIR"/*.sh; do
  if [ -f "$file" ]; then
    REF_FUNCS="$REF_FUNCS $(grep -E "^[a-zA-Z_][a-zA-Z0-9_]*\(\)" "$file" 2>/dev/null | sed 's/().*//' | sort -u)"
  fi
done
REF_FUNCS=$(echo "$REF_FUNCS" | tr ' ' '\n' | sort -u | grep -v '^$')

echo "Original functions:"
echo "$ORIG_FUNCS" | sed 's/^/  - /'
echo ""
echo "Refactored functions:"
echo "$REF_FUNCS" | sed 's/^/  - /'
echo ""

# 3. Check critical API calls
echo "3️⃣  Checking Critical API Calls..."
echo "-----------------------------------"

API_CALLS="POST.*applications POST.*hooks POST.*resources POST.*roles POST.*users POST.*connectors PATCH.*sign-in-exp PATCH.*applications PUT.*applications.*roles"

for api_call in $API_CALLS; do
  orig_count=$(grep -c "$api_call" "$ORIGINAL" 2>/dev/null || echo "0")
  ref_count=$(grep -c "$api_call" "$REFACTORED" 2>/dev/null || echo "0")
  
  lib_count=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_count=$((lib_count + $(grep -c "$api_call" "$lib" 2>/dev/null || echo "0")))
    fi
  done
  
  total_ref=$((ref_count + lib_count))
  
  if [ "$orig_count" -gt 0 ] && [ "$total_ref" -eq 0 ]; then
    echo "  ⚠️  Missing: $api_call (found $orig_count in original)"
  elif [ "$orig_count" -gt 0 ] && [ "$total_ref" -gt 0 ]; then
    echo "  ✅ Found: $api_call (orig: $orig_count, ref: $total_ref)"
  fi
done

echo ""

# 4. Check database operations
echo "4️⃣  Checking Database Operations..."
echo "-----------------------------------"

DB_OPS="psql.*logto INSERT.*applications UPDATE.*applications INSERT.*identifier INSERT.*key INSERT.*apiKey"

for db_op in $DB_OPS; do
  orig_count=$(grep -c "$db_op" "$ORIGINAL" 2>/dev/null || echo "0")
  ref_count=$(grep -c "$db_op" "$REFACTORED" 2>/dev/null || echo "0")
  
  lib_count=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_count=$((lib_count + $(grep -c "$db_op" "$lib" 2>/dev/null || echo "0")))
    fi
  done
  
  total_ref=$((ref_count + lib_count))
  
  if [ "$orig_count" -gt 0 ] && [ "$total_ref" -eq 0 ]; then
    echo "  ⚠️  Missing: $db_op (found $orig_count in original)"
  elif [ "$orig_count" -gt 0 ] && [ "$total_ref" -gt 0 ]; then
    echo "  ✅ Found: $db_op (orig: $orig_count, ref: $total_ref)"
  fi
done

echo ""

# 5. Check file operations
echo "5️⃣  Checking File Operations..."
echo "--------------------------------"

FILE_OPS=">>.*\.env\.logto >.*\.env\.logto cat.*\.env\.logto"

for file_op in $FILE_OPS; do
  orig_count=$(grep -c "$file_op" "$ORIGINAL" 2>/dev/null || echo "0")
  ref_count=$(grep -c "$file_op" "$REFACTORED" 2>/dev/null || echo "0")
  
  lib_count=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_count=$((lib_count + $(grep -c "$file_op" "$lib" 2>/dev/null || echo "0")))
    fi
  done
  
  total_ref=$((ref_count + lib_count))
  
  if [ "$orig_count" -gt 0 ] && [ "$total_ref" -eq 0 ]; then
    echo "  ⚠️  Missing: $file_op (found $orig_count in original)"
  elif [ "$orig_count" -gt 0 ] && [ "$total_ref" -gt 0 ]; then
    echo "  ✅ Found: $file_op (orig: $orig_count, ref: $total_ref)"
  fi
done

echo ""

# 6. Check Vault operations
echo "6️⃣  Checking Vault Operations..."
echo "---------------------------------"

VAULT_OPS="vault_upsert curl.*vault.*kv"

for vault_op in $VAULT_OPS; do
  orig_count=$(grep -c "$vault_op" "$ORIGINAL" 2>/dev/null || echo "0")
  ref_count=$(grep -c "$vault_op" "$REFACTORED" 2>/dev/null || echo "0")
  
  lib_count=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_count=$((lib_count + $(grep -c "$vault_op" "$lib" 2>/dev/null || echo "0")))
    fi
  done
  
  total_ref=$((ref_count + lib_count))
  
  if [ "$orig_count" -gt 0 ] && [ "$total_ref" -eq 0 ]; then
    echo "  ⚠️  Missing: $vault_op (found $orig_count in original)"
  elif [ "$orig_count" -gt 0 ] && [ "$total_ref" -gt 0 ]; then
    echo "  ✅ Found: $vault_op (orig: $orig_count, ref: $total_ref)"
  fi
done

echo ""

# 7. Check critical logic flows
echo "7️⃣  Checking Critical Logic Flows..."
echo "-------------------------------------"

FLOWS="wait_for_logto ensure_bootstrapper_app get_access_token create_spa_application create_studio_m2m_application create_backend_m2m_application create_webhook create_api_resource create_scopes create_studio_access_role create_admin_user setup_admin_privileges create_user_roles assign_scopes_to_user_roles configure_email_connector configure_sign_in_experience save_configuration bootstrap_customer"

for flow in $FLOWS; do
  orig_count=$(grep -c "$flow" "$ORIGINAL" 2>/dev/null || echo "0")
  ref_count=$(grep -c "$flow" "$REFACTORED" 2>/dev/null || echo "0")
  
  lib_count=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_count=$((lib_count + $(grep -c "$flow" "$lib" 2>/dev/null || echo "0")))
    fi
  done
  
  total_ref=$((ref_count + lib_count))
  
  if [ "$orig_count" -gt 0 ] && [ "$total_ref" -eq 0 ]; then
    echo "  ⚠️  Missing flow: $flow"
  elif [ "$orig_count" -gt 0 ] && [ "$total_ref" -gt 0 ]; then
    echo "  ✅ Flow exists: $flow"
  fi
done

echo ""

# 8. Check error handling
echo "8️⃣  Checking Error Handling..."
echo "-------------------------------"

ERROR_HANDLING="CRITICAL_ERROR if.*-z.*null if.*-n.*null"

for err_check in $ERROR_HANDLING; do
  orig_count=$(grep -c "$err_check" "$ORIGINAL" 2>/dev/null || echo "0")
  ref_count=$(grep -c "$err_check" "$REFACTORED" 2>/dev/null || echo "0")
  
  lib_count=0
  for lib in "$LIB_DIR"/*.sh; do
    if [ -f "$lib" ]; then
      lib_count=$((lib_count + $(grep -c "$err_check" "$lib" 2>/dev/null || echo "0")))
    fi
  done
  
  total_ref=$((ref_count + lib_count))
  
  if [ "$orig_count" -gt 0 ] && [ "$total_ref" -lt "$orig_count" ]; then
    echo "  ⚠️  Less error handling: $err_check (orig: $orig_count, ref: $total_ref)"
  elif [ "$orig_count" -gt 0 ] && [ "$total_ref" -ge "$orig_count" ]; then
    echo "  ✅ Error handling: $err_check (orig: $orig_count, ref: $total_ref)"
  fi
done

echo ""
echo "✅ Comparison complete!"
echo ""
echo "Next steps:"
echo "  1. Review any ⚠️  warnings above"
echo "  2. Test the refactored script in a safe environment"
echo "  3. Verify all functionality works as expected"

