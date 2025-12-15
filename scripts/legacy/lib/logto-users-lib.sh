#!/bin/sh
# Logto User Creation, Roles, and Permissions Functions

# Helper to get role ID by name, with retries
get_role_id_by_name() {
  local role_name=$1
  local roles_list=$2
  
  local role_id=""
  
  # Try from cached list first
  if [ -n "$roles_list" ]; then
    role_id=$(echo "$roles_list" | jq -r ".[] | select(.name == \"$role_name\") | .id" 2>/dev/null)
  fi
  
  if [ -z "$role_id" ] || [ "$role_id" = "null" ]; then
    # If not found in list, fetch fresh list directly from API
    echo "  [DEBUG] Role '$role_name' not found in cached list, fetching fresh list..." >&2
    local fresh_roles=$(logto_api GET "/roles?type=User")
    
    # Debug log the full roles response (to stderr)
    echo "  [DEBUG] Fresh roles list response:" >&2
    echo "$fresh_roles" | head -n 20 >&2 
    
    role_id=$(echo "$fresh_roles" | jq -r ".[] | select(.name == \"$role_name\") | .id" 2>/dev/null)
  fi
    
  # If still empty, it might be because the role name case doesn't match or API error
  if [ -z "$role_id" ] || [ "$role_id" = "null" ]; then
     echo "  [DEBUG] Role '$role_name' still not found." >&2
  else
     echo "  [DEBUG] Found role '$role_name' with ID: $role_id" >&2
  fi

  # Return only the role ID (to stdout)
  echo "$role_id"
}

# Create Admin User (to bootstrap Studio account via webhook)
create_admin_user() {
  local admin_username="${1:-${LOGTO_ADMIN_USERNAME:-admin}}"
  local admin_password="${2:-${LOGTO_ADMIN_PASSWORD:-admin123}}"
  local admin_user_id=""
  
  echo "Creating Admin User..." >&2
  
  # Check if user already exists
  echo "  [DEBUG] Checking for existing user: $admin_username" >&2
  USERS_LIST=$(logto_api GET "/users?search=$admin_username")
  echo "  [DEBUG] Users search result: $USERS_LIST" >&2
  EXISTING_ID=$(echo "$USERS_LIST" | jq -r '.[] | select(.username == "'"$admin_username"'") | .id // empty')

  if [ -n "$EXISTING_ID" ] && [ "$EXISTING_ID" != "null" ]; then
    echo "✅ Found existing Admin User: $EXISTING_ID" >&2
    admin_user_id="$EXISTING_ID"
  else
    # Create user via Management API
    # Note: This triggers the PostRegister webhook which bootstraps the account in Cheqd Studio
    echo "  [DEBUG] Creating new admin user..." >&2
    ADMIN_USER_RESPONSE=$(logto_api POST "/users" '{
      "username": "'"$admin_username"'",
      "primaryEmail": "admin@originvault.io",
      "password": "'"$admin_password"'",
      "name": "System Admin"
    }')

    admin_user_id=$(echo "$ADMIN_USER_RESPONSE" | jq -r '.id // empty')

    if [ -z "$admin_user_id" ] || [ "$admin_user_id" = "null" ]; then
      echo "⚠️  Admin user creation failed" >&2
      echo "  [DEBUG] Response: $ADMIN_USER_RESPONSE" >&2
      admin_user_id=""
    else
      echo "✅ Admin User created: $admin_user_id" >&2
      echo "  [DEBUG] Full response: $ADMIN_USER_RESPONSE" >&2
    fi
  fi
  
  # Return only the admin user ID (to stdout)
  echo "$admin_user_id"
}

# Set up admin privileges (add to organization, assign roles, update sign-in mode)
setup_admin_privileges() {
  local admin_user_id="$1"
  
  if [ -z "$admin_user_id" ] || [ "$admin_user_id" = "null" ]; then
    echo "⚠️  Cannot setup admin privileges: Admin User ID is missing" >&2
    return 1
  fi
  
  echo "Setting up admin privileges..." >&2
  
  # Add user to default organization
  echo "  → Adding user to organization..." >&2
  ORG_RESPONSE=$(logto_api POST "/organizations/t-default/users" "{\"userIds\": [\"$admin_user_id\"]}")
  if echo "$ORG_RESPONSE" | jq -e '.id' > /dev/null 2>&1 || echo "$ORG_RESPONSE" | grep -q "already exists"; then
    echo "  ✅ User added to organization" >&2
  else
    echo "  ⚠️  Organization assignment response: $ORG_RESPONSE" >&2
  fi
  
  # Assign organization admin role
  echo "  → Assigning organization admin role..." >&2
  ORG_ROLE_RESPONSE=$(logto_api POST "/organizations/t-default/users/roles" "{
    \"userIds\": [\"$admin_user_id\"],
    \"organizationRoleIds\": [\"admin\"]
  }")
  if echo "$ORG_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
    echo "  ✅ Organization admin role assigned" >&2
  else
    echo "  ⚠️  Organization role assignment response: $ORG_ROLE_RESPONSE" >&2
  fi
  
  # Get all user roles and assign them
  echo "  → Getting user roles..." >&2
  USER_ROLES=$(logto_api GET "/roles?type=User")
  ROLE_IDS=$(echo "$USER_ROLES" | jq -r '[.[] | .id]')
  
  if [ -n "$ROLE_IDS" ] && [ "$ROLE_IDS" != "null" ] && [ "$ROLE_IDS" != "[]" ]; then
    echo "  → Assigning user roles..." >&2
    USER_ROLE_RESPONSE=$(logto_api POST "/users/$admin_user_id/roles" "{\"roleIds\": $ROLE_IDS}")
    if echo "$USER_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
      echo "  ✅ User roles assigned" >&2
    else
      echo "  ⚠️  User role assignment response: $USER_ROLE_RESPONSE" >&2
    fi
  fi
  
  # Update sign-in mode to SignIn (allows login)
  echo "  → Updating sign-in mode..." >&2
  echo "  [DEBUG] PATCH /sign-in-exp payload: {\"signInMode\": \"SignIn\"}"
  SIGNIN_RESPONSE=$(logto_api PATCH "/sign-in-exp" "{
    \"signInMode\": \"SignIn\"
  }")
  if echo "$SIGNIN_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
    echo "  ✅ Sign-in mode updated" >&2
    echo "  [DEBUG] Response: $SIGNIN_RESPONSE" >&2
  else
    echo "  ⚠️  Sign-in mode update failed" >&2
    echo "  [DEBUG] Response: $SIGNIN_RESPONSE" >&2
  fi
  
  echo "✅ Admin privileges configured" >&2
  echo "   Admin user will be bootstrapped at the end of initialization." >&2
}

# Create required user roles (Portal, Testnet, Mainnet, FeedbackAdmin)
create_user_roles() {
  local default_role_id=""
  local testnet_role_id=""
  local mainnet_role_id=""
  local feedback_admin_role_id=""
  
  echo "Creating required user roles..." >&2
  ROLES_LIST=$(logto_api GET "/roles?type=User")

  # Create Portal/Default Role (for general users)
  echo "  → Creating Portal role..." >&2
  DEFAULT_ROLE_RESPONSE=$(logto_api POST "/roles" '{
    "name": "Portal",
    "description": "Default role for portal users",
    "type": "User"
  }')

  echo "  [DEBUG] Portal role creation response: $DEFAULT_ROLE_RESPONSE" >&2

  default_role_id=$(echo "$DEFAULT_ROLE_RESPONSE" | jq -r '.id // empty' 2>/dev/null || echo "")

  # If creation failed, find existing role by name
  if [ -z "$default_role_id" ] || [ "$default_role_id" = "null" ] || [ "$default_role_id" = "" ]; then
    echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..." >&2
    default_role_id=$(get_role_id_by_name "Portal" "$ROLES_LIST")
    
    if [ -n "$default_role_id" ] && [ "$default_role_id" != "null" ] && [ "$default_role_id" != "" ]; then
      echo "  ✅ Found existing Portal role with ID: $default_role_id" >&2
    else
      echo "  ⚠️  Could not find or create Portal role" >&2
      echo "  [DEBUG] Response: $DEFAULT_ROLE_RESPONSE" >&2
      echo "  [DEBUG] ROLES_LIST sample: $(echo "$ROLES_LIST" | head -c 200)" >&2
    fi
  else
    echo "  ✅ Portal role created with ID: $default_role_id" >&2
  fi

  # Final verification - if still empty, do one more direct API call
  if [ -z "$default_role_id" ] || [ "$default_role_id" = "null" ] || [ "$default_role_id" = "" ]; then
    echo "  [DEBUG] DEFAULT_ROLE_ID still empty, doing direct API lookup..." >&2
    DIRECT_ROLES=$(logto_api GET "/roles?type=User")
    default_role_id=$(echo "$DIRECT_ROLES" | jq -r '.[] | select(.name == "Portal") | .id' 2>/dev/null | head -1 || echo "")
    if [ -n "$default_role_id" ] && [ "$default_role_id" != "null" ] && [ "$default_role_id" != "" ]; then
      echo "  ✅ Found Portal role via direct lookup: $default_role_id" >&2
    fi
  fi

  # Create Testnet Role (for testnet users)
  echo "  → Creating Testnet role..." >&2
  TESTNET_ROLE_RESPONSE=$(logto_api POST "/roles" '{
    "name": "Testnet",
    "description": "Role for testnet users",
    "type": "User"
  }')

  testnet_role_id=$(echo "$TESTNET_ROLE_RESPONSE" | jq -r '.id // empty')

  if [ -z "$testnet_role_id" ] || [ "$testnet_role_id" = "null" ]; then
    echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..." >&2
    testnet_role_id=$(get_role_id_by_name "Testnet" "$ROLES_LIST")
    
    if [ -n "$testnet_role_id" ] && [ "$testnet_role_id" != "null" ]; then
      echo "  ✅ Found existing Testnet role with ID: $testnet_role_id" >&2
    else
      echo "  ⚠️  Could not find or create Testnet role" >&2
    fi
  else
    echo "  ✅ Testnet role created with ID: $testnet_role_id" >&2
  fi

  # Create Mainnet Role (for mainnet users)
  echo "  → Creating Mainnet role..." >&2
  MAINNET_ROLE_RESPONSE=$(logto_api POST "/roles" '{
    "name": "Mainnet",
    "description": "Role for mainnet users",
    "type": "User"
  }')

  mainnet_role_id=$(echo "$MAINNET_ROLE_RESPONSE" | jq -r '.id // empty')

  if [ -z "$mainnet_role_id" ] || [ "$mainnet_role_id" = "null" ]; then
    echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..." >&2
    mainnet_role_id=$(get_role_id_by_name "Mainnet" "$ROLES_LIST")
    
    if [ -n "$mainnet_role_id" ] && [ "$mainnet_role_id" != "null" ]; then
      echo "  ✅ Found existing Mainnet role with ID: $mainnet_role_id" >&2
    else
      echo "  ⚠️  Could not find or create Mainnet role" >&2
    fi
  else
    echo "  ✅ Mainnet role created with ID: $mainnet_role_id" >&2
  fi

  # Debug: Show what role IDs we got
  echo "  [DEBUG] Role IDs from creation:" >&2
  echo "    Portal (DEFAULT_ROLE_ID): ${default_role_id:-EMPTY}" >&2
  echo "    Testnet (TESTNET_ROLE_ID): ${testnet_role_id:-EMPTY}" >&2
  echo "    Mainnet (MAINNET_ROLE_ID): ${mainnet_role_id:-EMPTY}" >&2
  echo "" >&2

  # If any are empty, try one last desperate search
  if [ -z "$default_role_id" ] || [ -z "$testnet_role_id" ] || [ -z "$mainnet_role_id" ]; then
    echo "  [DEBUG] Some role IDs empty, performing final comprehensive search..." >&2
    FRESH_ROLES=$(logto_api GET "/roles?type=User")
    
    if [ -z "$default_role_id" ]; then
      default_role_id=$(echo "$FRESH_ROLES" | jq -r '.[] | select(.name == "Portal") | .id')
      echo "  [DEBUG] Final Portal search: ${default_role_id:-NOT FOUND}" >&2
    fi

    if [ -z "$testnet_role_id" ]; then
      testnet_role_id=$(echo "$FRESH_ROLES" | jq -r '.[] | select(.name == "Testnet") | .id')
      echo "  [DEBUG] Final Testnet search: ${testnet_role_id:-NOT FOUND}" >&2
    fi

    if [ -z "$mainnet_role_id" ]; then
      mainnet_role_id=$(echo "$FRESH_ROLES" | jq -r '.[] | select(.name == "Mainnet") | .id')
      echo "  [DEBUG] Final Mainnet search: ${mainnet_role_id:-NOT FOUND}" >&2
    fi
  fi

  # Create FeedbackAdmin Role (for feedback management)
  echo "  → Creating FeedbackAdmin role..." >&2
  FEEDBACK_ADMIN_ROLE_RESPONSE=$(logto_api POST "/roles" '{
    "name": "FeedbackAdmin",
    "description": "Role for feedback system administrators",
    "type": "User"
  }')

  feedback_admin_role_id=$(echo "$FEEDBACK_ADMIN_ROLE_RESPONSE" | jq -r '.id // empty')

  if [ -z "$feedback_admin_role_id" ] || [ "$feedback_admin_role_id" = "null" ]; then
    echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..." >&2
    feedback_admin_role_id=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "FeedbackAdmin") | .id')
    if [ -n "$feedback_admin_role_id" ] && [ "$feedback_admin_role_id" != "null" ]; then
      echo "  ✅ Found existing FeedbackAdmin role with ID: $feedback_admin_role_id" >&2
    else
      echo "  ⚠️  Could not find or create FeedbackAdmin role" >&2
    fi
  else
    echo "  ✅ FeedbackAdmin role created with ID: $feedback_admin_role_id" >&2
  fi

  # Save role IDs to /shared/.env.logto (matching original order - written BEFORE SPA app ID)
  # Note: These will be overwritten by SPA app ID, but Vault storage preserves them
  if [ -n "$default_role_id" ] && [ "$default_role_id" != "null" ] && [ "$default_role_id" != "" ]; then
    echo "LOGTO_DEFAULT_ROLE_ID=$default_role_id" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_DEFAULT_ROLE_ID=$default_role_id" >&2
  fi

  if [ -n "$testnet_role_id" ] && [ "$testnet_role_id" != "null" ]; then
    echo "LOGTO_TESTNET_ROLE_ID=$testnet_role_id" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_TESTNET_ROLE_ID=$testnet_role_id" >&2
  fi

  if [ -n "$mainnet_role_id" ] && [ "$mainnet_role_id" != "null" ]; then
    echo "LOGTO_MAINNET_ROLE_ID=$mainnet_role_id" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_MAINNET_ROLE_ID=$mainnet_role_id" >&2
  fi

  # Save FeedbackAdmin role ID to /shared/.env.logto
  if [ -n "$feedback_admin_role_id" ] && [ "$feedback_admin_role_id" != "null" ]; then
    echo "LOGTO_FEEDBACK_ADMIN_ROLE_ID=$feedback_admin_role_id" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_FEEDBACK_ADMIN_ROLE_ID=$feedback_admin_role_id" >&2
    
    # Assign FeedbackAdmin role to initial admin user if it exists
    # Note: ADMIN_USER_ID must be passed as parameter or available in environment
    if [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ]; then
      echo "  → Assigning FeedbackAdmin role to admin user..." >&2
      FEEDBACK_ROLE_RESPONSE=$(logto_api POST "/users/$ADMIN_USER_ID/roles" "{\"roleIds\": [\"$feedback_admin_role_id\"]}")
      if echo "$FEEDBACK_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
        echo "  ✅ FeedbackAdmin role assigned to admin user" >&2
      else
        echo "  ⚠️  FeedbackAdmin role assignment response: $FEEDBACK_ROLE_RESPONSE" >&2
      fi
    fi
  fi

  # Store role IDs in Vault (Studio needs these for bootstrap)
  echo "  → Storing role IDs in Vault..." >&2
  if curl -s -f "$VAULT_ADDR/v1/sys/health" > /dev/null 2>&1; then
    [ -n "$default_role_id" ] && [ "$default_role_id" != "null" ] && {
      vault_upsert "ove/config/public" "LOGTO_DEFAULT_ROLE_ID" "$default_role_id"
      echo "  ✅ LOGTO_DEFAULT_ROLE_ID stored in Vault" >&2
    }
    
    [ -n "$testnet_role_id" ] && [ "$testnet_role_id" != "null" ] && {
      vault_upsert "ove/config/public" "LOGTO_TESTNET_ROLE_ID" "$testnet_role_id"
      echo "  ✅ LOGTO_TESTNET_ROLE_ID stored in Vault" >&2
    }
    
    [ -n "$mainnet_role_id" ] && [ "$mainnet_role_id" != "null" ] && {
      vault_upsert "ove/config/public" "LOGTO_MAINNET_ROLE_ID" "$mainnet_role_id"
      echo "  ✅ LOGTO_MAINNET_ROLE_ID stored in Vault" >&2
    }
  else
    echo "  ⚠️  Vault not reachable; role IDs only in /shared/.env.logto" >&2
  fi

  # Export role IDs for use by other functions
  export DEFAULT_ROLE_ID="$default_role_id"
  export TESTNET_ROLE_ID="$testnet_role_id"
  export MAINNET_ROLE_ID="$mainnet_role_id"
  export FEEDBACK_ADMIN_ROLE_ID="$feedback_admin_role_id"
  
  echo "✅ User roles created and saved to /shared/.env.logto" >&2
  
  # Return default role ID (primary return value)
  # Return role IDs (to stdout)
  echo "$default_role_id"
}

# Assign scopes to user roles
assign_scopes_to_user_roles() {
  local resource_id="$1"
  local default_role_id="$2"
  local testnet_role_id="$3"
  local mainnet_role_id="$4"
  
  if [ -z "$resource_id" ] || [ "$resource_id" = "null" ]; then
    echo "  ⚠️  Resource ID not available, skipping scope assignment to user roles" >&2
    return 1
  fi
  
  echo "Assigning scopes to user roles..." >&2
  echo "  [DEBUG] Resource ID: $resource_id" >&2
  echo "  [DEBUG] Default Role ID: $default_role_id" >&2
  echo "  [DEBUG] Testnet Role ID: $testnet_role_id" >&2
  echo "  [DEBUG] Mainnet Role ID: $mainnet_role_id" >&2

  # Ensure scope variables are defined (they should be from create_scopes)
  if [ -z "$COMMON_SCOPES_NAMES" ] || [ -z "$TESTNET_SCOPES_NAMES" ] || [ -z "$MAINNET_SCOPES_NAMES" ]; then
    echo "  ⚠️  Scope variables not defined, defining them now..." >&2
    echo "  [DEBUG] COMMON_SCOPES_NAMES: ${COMMON_SCOPES_NAMES:-EMPTY}" >&2
    echo "  [DEBUG] TESTNET_SCOPES_NAMES: ${TESTNET_SCOPES_NAMES:-EMPTY}" >&2
    echo "  [DEBUG] MAINNET_SCOPES_NAMES: ${MAINNET_SCOPES_NAMES:-EMPTY}" >&2
    # Define scope groups (fallback if not already defined)
    TESTNET_SCOPES_NAMES="create:did:testnet list:did:testnet update:did:testnet deactivate:did:testnet import:did:testnet export:did:testnet issue:credential:testnet list:credential:testnet revoke:credential:testnet suspend:credential:testnet reinstate:credential:testnet update:credential:testnet create-encrypted:credential-status:testnet create-unencrypted:credential-status:testnet publish:credential-status:testnet update-encrypted:credential-status:testnet update-unencrypted:credential-status:testnet list:credential-status:testnet create:resource:testnet list:resource:testnet issue-accreditation:trust-registry:testnet verify-accreditation:trust-registry:testnet revoke-accreditation:trust-registry:testnet suspend-accreditation:trust-registry:testnet reinstate-accreditation:trust-registry:testnet list-accreditation:trust-registry:testnet list:event:testnet list:providers:testnet configure:providers:testnet delete:providers:testnet"
    MAINNET_SCOPES_NAMES="create:did:mainnet list:did:mainnet update:did:mainnet deactivate:did:mainnet import:did:mainnet export:did:mainnet issue:credential:mainnet list:credential:mainnet revoke:credential:mainnet suspend:credential:mainnet reinstate:credential:mainnet update:credential:mainnet create-encrypted:credential-status:mainnet create-unencrypted:credential-status:mainnet publish:credential-status:mainnet update-encrypted:credential-status:mainnet update-unencrypted:credential-status:mainnet list:credential-status:mainnet create:resource:mainnet list:resource:mainnet issue-accreditation:trust-registry:mainnet verify-accreditation:trust-registry:mainnet revoke-accreditation:trust-registry:mainnet suspend-accreditation:trust-registry:mainnet reinstate-accreditation:trust-registry:mainnet list-accreditation:trust-registry:mainnet list:event:mainnet list:providers:mainnet configure:providers:mainnet delete:providers:mainnet"
    COMMON_SCOPES_NAMES="check:credential-status verify:presentation create:presentation create:key import:key read:key list:key read:account create:account admin:swagger"
  fi
  
  # Fetch all scopes from database (more reliable than API pagination)
  # Logto API paginates and has limits, so we'll use database directly to get all scopes
  echo "  → Fetching all scopes from database (bypassing API pagination)..." >&2
  
  # Get all scopes directly from database - this is more reliable
  ALL_RESOURCE_SCOPES=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT json_agg(json_build_object('id', id, 'name', name))::text FROM scopes WHERE resource_id = '$resource_id';" 2>/dev/null || echo "[]")
  
  # Validate that we got valid scopes data
  if [ -z "$ALL_RESOURCE_SCOPES" ] || ! echo "$ALL_RESOURCE_SCOPES" | jq -e '. | type == "array"' > /dev/null 2>&1; then
    echo "  ⚠️  Database query failed or returned invalid data, trying API..." >&2
    # Fallback to API (without pagination params to avoid errors)
    ALL_RESOURCE_SCOPES=$(logto_api GET "/resources/$resource_id/scopes")
    # Clean up any debug messages
    ALL_RESOURCE_SCOPES=$(echo "$ALL_RESOURCE_SCOPES" | grep -v "^  \[API\]" | grep -v "^  →" | grep -v "^  ✅" | grep -v "^  ⚠️" | grep -v "^  ❌")
    
    if [ -z "$ALL_RESOURCE_SCOPES" ] || ! echo "$ALL_RESOURCE_SCOPES" | jq -e '. | type == "array"' > /dev/null 2>&1; then
      echo "  ❌ CRITICAL: Could not fetch scopes from database or API" >&2
      echo "  [DEBUG] DB response: $(echo "$ALL_RESOURCE_SCOPES" | head -c 200)" >&2
      echo "  → Scope assignment will be skipped" >&2
      return 1
    else
      echo "  ✅ Retrieved scopes from API fallback" >&2
    fi
  else
    SCOPE_COUNT=$(echo "$ALL_RESOURCE_SCOPES" | jq '. | length' 2>/dev/null || echo "0")
    echo "  [DEBUG] Retrieved $SCOPE_COUNT scopes from database" >&2
    if [ "$SCOPE_COUNT" -lt 10 ]; then
      echo "  ⚠️  WARNING: Only $SCOPE_COUNT scopes found in database, expected many more. Scopes may not have been created." >&2
    fi
  fi
  
  assign_scopes_to_role() {
    local role_id=$1
    local scope_names=$2
    local role_name=$3
    
    if [ -z "$role_id" ] || [ "$role_id" = "null" ] || [ "$role_id" = "" ]; then
      echo "  ⚠️  Cannot assign scopes to $role_name: Role ID is missing" >&2
      return
    fi

    echo "  → Preparing scopes for $role_name..." >&2
    
    # Build JSON array of scope IDs
    local scope_ids="["
    local first=true
    local scope_count=0
    
    for name in $scope_names; do
      local id=$(echo "$ALL_RESOURCE_SCOPES" | jq -r ".[] | select(.name == \"$name\") | .id" 2>/dev/null)
      if [ -n "$id" ] && [ "$id" != "null" ] && [ "$id" != "" ]; then
        if [ "$first" = true ]; then
          scope_ids="$scope_ids\"$id\""
          first=false
        else
          scope_ids="$scope_ids,\"$id\""
        fi
        scope_count=$((scope_count + 1))
      else
        echo "  ⚠️  Scope '$name' not found in resource scopes" >&2
        # Show first few available scope names for debugging (only once per role)
        if [ $scope_count -eq 0 ] && [ "$first" = "true" ]; then
          if echo "$ALL_RESOURCE_SCOPES" | jq -e '. | type == "array"' > /dev/null 2>&1; then
            AVAILABLE_SCOPES=$(echo "$ALL_RESOURCE_SCOPES" | jq -r '.[].name' 2>/dev/null | head -5 | tr '\n' ' ' || echo "N/A")
            echo "  [DEBUG] Available scope names (first 5): $AVAILABLE_SCOPES" >&2
          else
            echo "  [DEBUG] ALL_RESOURCE_SCOPES is not a valid JSON array" >&2
            echo "  [DEBUG] Type: $(echo "$ALL_RESOURCE_SCOPES" | jq -r 'type' 2>/dev/null || echo "not JSON")" >&2
            echo "  [DEBUG] First 100 chars: $(echo "$ALL_RESOURCE_SCOPES" | head -c 100)" >&2
          fi
        fi
      fi
    done
    scope_ids="$scope_ids]"
    
    echo "  [DEBUG] Found $scope_count scopes for $role_name" >&2
    
    if [ "$scope_ids" != "[]" ]; then
      echo "  → Assigning $scope_count scopes to $role_name ($role_id)..." >&2
      RESPONSE=$(logto_api POST "/roles/$role_id/scopes" "{\"scopeIds\": $scope_ids}" 2>&1)
      RESPONSE_EXIT=$?
      
      if [ $RESPONSE_EXIT -eq 0 ] && (echo "$RESPONSE" | grep -qi "created\|success" || echo "$RESPONSE" | jq -e '.' > /dev/null 2>&1); then
        echo "  ✅ Assigned scopes to $role_name" >&2
      else
        echo "  ⚠️  Failed to assign scopes to $role_name via API, will verify and fix via DB..." >&2
        echo "  [DEBUG] API Response: $RESPONSE" >&2
        
        # Fallback: Assign each scope individually via DB
        local fixed_count=0
        for name in $scope_names; do
          local scope_id=$(echo "$ALL_RESOURCE_SCOPES" | jq -r ".[] | select(.name == \"$name\") | .id")
          if [ -n "$scope_id" ] && [ "$scope_id" != "null" ]; then
            # Check if already assigned
            EXISTS=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT 1 FROM roles_scopes WHERE role_id = '$role_id' AND scope_id = '$scope_id';" 2>/dev/null)
            if [ -z "$EXISTS" ]; then
              REL_ID=$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")
              PGPASSWORD=password psql -h postgres -U postgres -d logto -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$role_id', '$scope_id') ON CONFLICT DO NOTHING;" > /dev/null 2>&1
              if [ $? -eq 0 ]; then
                fixed_count=$((fixed_count + 1))
              fi
            fi
          fi
        done
        
        if [ $fixed_count -gt 0 ]; then
          echo "  ✅ Fixed $fixed_count missing scopes for $role_name via DB" >&2
        else
          echo "  ⚠️  No scopes were fixed for $role_name (may already be assigned)" >&2
        fi
      fi
    else
      echo "  ⚠️  No valid scopes found for $role_name" >&2
    fi
  }

  # Assign Common scopes to Portal (Default) Role
  assign_scopes_to_role "$default_role_id" "$COMMON_SCOPES_NAMES" "Portal"

  # Assign Testnet scopes to Testnet Role
  assign_scopes_to_role "$testnet_role_id" "$TESTNET_SCOPES_NAMES" "Testnet"

  # Assign Mainnet scopes to Mainnet Role
  assign_scopes_to_role "$mainnet_role_id" "$MAINNET_SCOPES_NAMES" "Mainnet"
  
  # Verify critical scopes were assigned (with DB fallback)
  echo "  → Verifying critical scope assignments..." >&2
  
  # Verify Testnet role has critical scopes
  if [ -n "$testnet_role_id" ] && [ "$testnet_role_id" != "null" ]; then
    # Ensure ALL_RESOURCE_SCOPES is valid JSON before parsing
    if ! echo "$ALL_RESOURCE_SCOPES" | jq -e '. | type == "array"' > /dev/null 2>&1; then
      echo "  ⚠️  Cannot verify Testnet scopes: ALL_RESOURCE_SCOPES is not a valid JSON array" >&2
    else
      TESTNET_ISSUE_SCOPE_ID=$(echo "$ALL_RESOURCE_SCOPES" | jq -r '.[] | select(.name == "issue:credential:testnet") | .id' 2>/dev/null)
      if [ -n "$TESTNET_ISSUE_SCOPE_ID" ] && [ "$TESTNET_ISSUE_SCOPE_ID" != "null" ]; then
      TESTNET_HAS_SCOPE=$(logto_api GET "/roles/$testnet_role_id/scopes" 2>/dev/null | jq -r ".[] | select(.id == \"$TESTNET_ISSUE_SCOPE_ID\") | .id" || echo "")
      if [ -z "$TESTNET_HAS_SCOPE" ]; then
        echo "  ⚠️  Testnet role missing 'issue:credential:testnet' scope, fixing via DB..." >&2
        REL_ID=$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")
        PGPASSWORD=password psql -h postgres -U postgres -d logto -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$testnet_role_id', '$TESTNET_ISSUE_SCOPE_ID') ON CONFLICT DO NOTHING;" > /dev/null 2>&1
        if [ $? -eq 0 ]; then
          echo "  ✅ Critical scope assigned via DB" >&2
        fi
      else
        echo "  ✅ Testnet role has 'issue:credential:testnet' scope" >&2
      fi
    fi
    fi
  fi
  
  # Verify Mainnet role has critical scopes
  if [ -n "$mainnet_role_id" ] && [ "$mainnet_role_id" != "null" ]; then
    # Ensure ALL_RESOURCE_SCOPES is valid JSON before parsing
    if ! echo "$ALL_RESOURCE_SCOPES" | jq -e '. | type == "array"' > /dev/null 2>&1; then
      echo "  ⚠️  Cannot verify Mainnet scopes: ALL_RESOURCE_SCOPES is not a valid JSON array" >&2
    else
      MAINNET_ISSUE_SCOPE_ID=$(echo "$ALL_RESOURCE_SCOPES" | jq -r '.[] | select(.name == "issue:credential:mainnet") | .id' 2>/dev/null)
      if [ -n "$MAINNET_ISSUE_SCOPE_ID" ] && [ "$MAINNET_ISSUE_SCOPE_ID" != "null" ]; then
      MAINNET_HAS_SCOPE=$(logto_api GET "/roles/$mainnet_role_id/scopes" 2>/dev/null | jq -r ".[] | select(.id == \"$MAINNET_ISSUE_SCOPE_ID\") | .id" || echo "")
      if [ -z "$MAINNET_HAS_SCOPE" ]; then
        echo "  ⚠️  Mainnet role missing 'issue:credential:mainnet' scope, fixing via DB..." >&2
        REL_ID=$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")
        PGPASSWORD=password psql -h postgres -U postgres -d logto -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$mainnet_role_id', '$MAINNET_ISSUE_SCOPE_ID') ON CONFLICT DO NOTHING;" > /dev/null 2>&1
        if [ $? -eq 0 ]; then
          echo "  ✅ Critical scope assigned via DB" >&2
        fi
      else
        echo "  ✅ Mainnet role has 'issue:credential:mainnet' scope" >&2
      fi
    fi
    fi
  fi
  
  # Final verification: Count scopes assigned to each role
  if [ -n "$testnet_role_id" ] && [ "$testnet_role_id" != "null" ]; then
    TESTNET_SCOPE_COUNT=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT COUNT(*) FROM roles_scopes WHERE role_id = '$testnet_role_id';" 2>/dev/null || echo "0")
    echo "  [DEBUG] Testnet role has $TESTNET_SCOPE_COUNT scopes assigned" >&2
  fi
  
  if [ -n "$mainnet_role_id" ] && [ "$mainnet_role_id" != "null" ]; then
    MAINNET_SCOPE_COUNT=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT COUNT(*) FROM roles_scopes WHERE role_id = '$mainnet_role_id';" 2>/dev/null || echo "0")
    echo "  [DEBUG] Mainnet role has $MAINNET_SCOPE_COUNT scopes assigned" >&2
  fi
  
  # Return success if we got here
  return 0
}

