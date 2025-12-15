#!/bin/sh
# Logto API Resources, Scopes, and Roles Functions

# Create API Resource for Studio
create_api_resource() {
  local backend_url="${1:-}"
  local resource_indicator=""
  local resource_id=""
  
  # Determine backend/Studio API URL (ngrok or localhost)
  if [ -z "$backend_url" ]; then
    # Fallback to localhost
    resource_indicator="http://localhost:3000"
  else
    # Use ngrok URL
    resource_indicator="$backend_url"
    echo "✅ Using ngrok backend URL: $backend_url" >&2
  fi

  echo "Creating Studio API Resource..." >&2
  RESOURCE_RESPONSE=$(logto_api POST "/resources" "{
    \"name\": \"Cheqd Studio API\",
    \"indicator\": \"$resource_indicator\",
    \"accessTokenTtl\": 3600
  }")

  resource_id=$(echo "$RESOURCE_RESPONSE" | jq -r '.id // empty')

  # If creation failed, find existing
  if [ -z "$resource_id" ]; then
    echo "  [DEBUG] Resource creation returned empty ID, checking if it already exists..." >&2
    echo "  [DEBUG] Resource response: $RESOURCE_RESPONSE" >&2
    RESOURCES_LIST=$(logto_api GET "/resources")
    resource_id=$(echo "$RESOURCES_LIST" | jq -r ".[] | select(.indicator == \"$resource_indicator\") | .id")
    if [ -n "$resource_id" ]; then
      echo "  ✅ Found existing resource with ID: $resource_id" >&2
    fi
  fi

  if [ -n "$resource_id" ]; then
    echo "✅ Studio API Resource ID: $resource_id" >&2
    echo "  [DEBUG] Resource indicator: $resource_indicator" >&2
  else
    echo "⚠️  Studio API Resource configuration failed" >&2
  fi
  
  # Return only the resource ID (to stdout)
  echo "$resource_id"
}

# Create scopes for a resource
create_scopes() {
  local resource_id="$1"
  local scope_id=""
  
  if [ -z "$resource_id" ] || [ "$resource_id" = "null" ]; then
    echo "⚠️  Cannot create scopes: Resource ID is missing"
    return 1
  fi
  
  # 4.1 Create 'all' scope
  echo "Ensuring 'all' scope exists..." >&2
  SCOPE_RESPONSE=$(logto_api POST "/resources/$resource_id/scopes" '{
    "name": "all",
    "description": "Full access to Cheqd Studio"
  }')
  
  scope_id=$(echo "$SCOPE_RESPONSE" | jq -r '.id // empty')
  
  if [ -z "$scope_id" ]; then
    echo "  [DEBUG] Scope creation returned empty ID, checking if it already exists..." >&2
    SCOPES_LIST=$(logto_api GET "/resources/$resource_id/scopes")
    scope_id=$(echo "$SCOPES_LIST" | jq -r '.[] | select(.name == "all") | .id')
    if [ -n "$scope_id" ]; then
      echo "  ✅ Found existing scope with ID: $scope_id" >&2
    else
      echo "  ⚠️  Could not find or create 'all' scope" >&2
    fi
  else
    echo "  ✅ Scope created with ID: $scope_id" >&2
  fi
  
  # 4.1.5 Create Granular Scopes
  echo "Ensuring granular scopes exist..." >&2
  
  # Define scope groups
  TESTNET_SCOPES_NAMES="create:did:testnet list:did:testnet update:did:testnet deactivate:did:testnet import:did:testnet export:did:testnet issue:credential:testnet list:credential:testnet revoke:credential:testnet suspend:credential:testnet reinstate:credential:testnet update:credential:testnet create-encrypted:credential-status:testnet create-unencrypted:credential-status:testnet publish:credential-status:testnet update-encrypted:credential-status:testnet update-unencrypted:credential-status:testnet list:credential-status:testnet create:resource:testnet list:resource:testnet issue-accreditation:trust-registry:testnet verify-accreditation:trust-registry:testnet revoke-accreditation:trust-registry:testnet suspend-accreditation:trust-registry:testnet reinstate-accreditation:trust-registry:testnet list-accreditation:trust-registry:testnet list:event:testnet list:providers:testnet configure:providers:testnet delete:providers:testnet"

  MAINNET_SCOPES_NAMES="create:did:mainnet list:did:mainnet update:did:mainnet deactivate:did:mainnet import:did:mainnet export:did:mainnet issue:credential:mainnet list:credential:mainnet revoke:credential:mainnet suspend:credential:mainnet reinstate:credential:mainnet update:credential:mainnet create-encrypted:credential-status:mainnet create-unencrypted:credential-status:mainnet publish:credential-status:mainnet update-encrypted:credential-status:mainnet update-unencrypted:credential-status:mainnet list:credential-status:mainnet create:resource:mainnet list:resource:mainnet issue-accreditation:trust-registry:mainnet verify-accreditation:trust-registry:mainnet revoke-accreditation:trust-registry:mainnet suspend-accreditation:trust-registry:mainnet reinstate-accreditation:trust-registry:mainnet list-accreditation:trust-registry:mainnet list:event:mainnet list:providers:mainnet configure:providers:mainnet delete:providers:mainnet"

  COMMON_SCOPES_NAMES="check:credential-status verify:presentation create:presentation create:key import:key read:key list:key read:account create:account admin:swagger"

  ADMIN_SCOPES_NAMES="admin:subscription:create admin:subscription:list admin:subscription:update admin:subscription:cancel admin:subscription:resume admin:subscription:get admin:price:list admin:product:list admin:product:get admin:api-key:create admin:api-key:update admin:api-key:revoke admin:api-key:get admin:api-key:list admin:organisation:update admin:organisation:get"

  ALL_SCOPES_NAMES="$TESTNET_SCOPES_NAMES $MAINNET_SCOPES_NAMES $COMMON_SCOPES_NAMES $ADMIN_SCOPES_NAMES"

  # Export scope names for use in other functions
  export TESTNET_SCOPES_NAMES MAINNET_SCOPES_NAMES COMMON_SCOPES_NAMES ADMIN_SCOPES_NAMES

  # Fetch existing scopes once to check against
  # Logto API paginates, but we'll fetch without pagination params
  EXISTING_SCOPES_JSON=$(logto_api GET "/resources/$resource_id/scopes")
  
  local created_count=0
  local existing_count=0
  local failed_count=0
  
  for scope in $ALL_SCOPES_NAMES; do
      # Check if scope exists in JSON
      EXISTS=$(echo "$EXISTING_SCOPES_JSON" | jq -r ".[] | select(.name == \"$scope\") | .id" 2>/dev/null)
      
      if [ -z "$EXISTS" ] || [ "$EXISTS" = "null" ]; then
          echo "  → Creating scope '$scope'..." >&2
          # logto_api outputs body to stdout, debug messages to stderr
          # Capture only stdout (the JSON body)
          SCOPE_RES=$(logto_api POST "/resources/$resource_id/scopes" "{
            \"name\": \"$scope\",
            \"description\": \"Access to $scope\"
          }")
          
          # Clean up: remove any debug messages that might have leaked to stdout
          # Extract JSON (should be the last line that starts with {)
          SCOPE_RES=$(echo "$SCOPE_RES" | grep -E '^\{' | tail -1)
          
          # Verify scope was created
          SCOPE_ID=$(echo "$SCOPE_RES" | jq -r '.id // empty' 2>/dev/null)
          if [ -n "$SCOPE_ID" ] && [ "$SCOPE_ID" != "null" ] && [ "$SCOPE_ID" != "" ]; then
            created_count=$((created_count + 1))
            echo "  ✅ Created scope '$scope' with ID: $SCOPE_ID" >&2
          else
            failed_count=$((failed_count + 1))
            echo "  ⚠️  Failed to create scope '$scope'" >&2
            echo "  [DEBUG] Response: $(echo "$SCOPE_RES" | head -c 200)" >&2
          fi
      else
          existing_count=$((existing_count + 1))
      fi
  done
  
  echo "  ✅ Granular scopes configured (created: $created_count, existing: $existing_count, failed: $failed_count)" >&2
  
  if [ $failed_count -gt 0 ]; then
    echo "  ⚠️  WARNING: $failed_count scopes failed to create. Scope assignment may be incomplete." >&2
  fi
  
  # Return only the 'all' scope ID (to stdout)
  echo "$scope_id"
}

# Create Studio Access Role
create_studio_access_role() {
  local resource_id="$1"
  local studio_app_id="$2"
  local backend_app_id="$3"
  local scope_id=""
  local role_id=""
  
  if [ -z "$resource_id" ] || [ "$resource_id" = "null" ]; then
    echo "⚠️  Cannot create role: Resource ID is missing" >&2
    return 1
  fi
  
  # Get the 'all' scope ID
  SCOPES_LIST=$(logto_api GET "/resources/$resource_id/scopes")
  scope_id=$(echo "$SCOPES_LIST" | jq -r '.[] | select(.name == "all") | .id')
  
  # 4.2 Create Role
  echo "Ensuring Studio Access Role exists..." >&2
  ROLE_RESPONSE=$(logto_api POST "/roles" '{
    "name": "Cheqd Studio Access",
    "description": "Access to Cheqd Studio API",
    "type": "MachineToMachine"
  }')
  
  role_id=$(echo "$ROLE_RESPONSE" | jq -r '.id // empty')
  
  # If creation failed, find existing role by name
  if [ -z "$role_id" ]; then
    echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..." >&2
    echo "  [DEBUG] Role response: $ROLE_RESPONSE" >&2
    ROLES_LIST=$(logto_api GET "/roles")
    role_id=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "Cheqd Studio Access") | .id')
    if [ -n "$role_id" ]; then
      echo "  ✅ Found existing role with ID: $role_id" >&2
    else
      echo "  ⚠️  Could not find or create 'Cheqd Studio Access' role" >&2
    fi
  else
    echo "  ✅ Role created with ID: $role_id" >&2
  fi
  
  if [ -n "$role_id" ]; then
    echo "✅ Role ID: $role_id" >&2
    
    # 4.3 Assign Scope to Role
    if [ -n "$scope_id" ]; then
      echo "Assigning scope ($scope_id) to role ($role_id)..." >&2
      RESPONSE=$(logto_api POST "/roles/$role_id/scopes" "{\"scopeIds\": [\"$scope_id\"]}")
      if echo "$RESPONSE" | jq -e '.' > /dev/null 2>&1; then
        echo "  ✅ Scope assigned to role" >&2
      else
        echo "  ⚠️  Scope assignment response: $RESPONSE" >&2
      fi
    else
      echo "  ⚠️  No scope ID available to assign" >&2
    fi
    
    # 4.4 Assign Role to Studio App
    if [ -n "$studio_app_id" ] && [ "$studio_app_id" != "null" ]; then
      echo "Assigning role ($role_id) to Studio App ($studio_app_id)..." >&2
      
      # We need to include the Management API role as well so Studio can fetch resources
      echo "  [DEBUG] Querying for Management API role..." >&2
      ALL_ROLES=$(logto_api GET "/roles")
      echo "  [DEBUG] All roles count: $(echo "$ALL_ROLES" | jq '. | length')" >&2
      
      # Find Management API role ID (try different possible names)
      MAPI_ROLE_ID=$(echo "$ALL_ROLES" | jq -r '.[] | select(.name == "Logto Management API access") | .id')
      
      # If not found, try alternative name
      if [ -z "$MAPI_ROLE_ID" ] || [ "$MAPI_ROLE_ID" = "null" ]; then
        MAPI_ROLE_ID=$(echo "$ALL_ROLES" | jq -r '.[] | select(.name | contains("Management API")) | .id' | head -1)
      fi
      
      ROLE_IDS="[\"$role_id\"]"
      if [ -n "$MAPI_ROLE_ID" ] && [ "$MAPI_ROLE_ID" != "null" ]; then
        echo "  [DEBUG] Found Management API role: $MAPI_ROLE_ID" >&2
        echo "  [DEBUG] Adding Management API role to Studio App..." >&2
        ROLE_IDS="[\"$role_id\", \"$MAPI_ROLE_ID\"]"
      else
        echo "  ⚠️  Management API role not found - Studio may not be able to query Logto API" >&2
        echo "  [DEBUG] Available role names: $(echo "$ALL_ROLES" | jq -r '.[].name' | tr '\n' ', ')" >&2
      fi
      
      echo "  [DEBUG] Assigning roles: $ROLE_IDS" >&2
      RESPONSE=$(logto_api PUT "/applications/$studio_app_id/roles" "{\"roleIds\": $ROLE_IDS}")
      if echo "$RESPONSE" | jq -e '.' > /dev/null 2>&1; then
        echo "  ✅ Roles assigned to Studio App" >&2
        echo "  [DEBUG] Assignment response: $RESPONSE" >&2
      else
        echo "  ⚠️  Role assignment response: $RESPONSE" >&2
      fi
    else
      echo "  ⚠️  No Studio App ID available to assign roles" >&2
    fi
    
    # 4.5 Assign Management API Role to Backend App
    if [ -n "$backend_app_id" ] && [ "$backend_app_id" != "null" ]; then
      echo "Assigning Management API role to Backend App ($backend_app_id)..." >&2
      
      # Find Management API role ID (reuse the logic from Studio)
      if [ -z "$MAPI_ROLE_ID" ] || [ "$MAPI_ROLE_ID" = "null" ]; then
        ALL_ROLES=$(logto_api GET "/roles")
        MAPI_ROLE_ID=$(echo "$ALL_ROLES" | jq -r '.[] | select(.name == "Logto Management API access") | .id')
        
        if [ -z "$MAPI_ROLE_ID" ] || [ "$MAPI_ROLE_ID" = "null" ]; then
          MAPI_ROLE_ID=$(echo "$ALL_ROLES" | jq -r '.[] | select(.name | contains("Management API")) | .id' | head -1)
        fi
      fi
      
      if [ -n "$MAPI_ROLE_ID" ] && [ "$MAPI_ROLE_ID" != "null" ]; then
        echo "  [DEBUG] Found Management API role: $MAPI_ROLE_ID" >&2
        RESPONSE=$(logto_api PUT "/applications/$backend_app_id/roles" "{\"roleIds\": [\"$MAPI_ROLE_ID\"]}")
        if echo "$RESPONSE" | jq -e '.' > /dev/null 2>&1; then
          echo "  ✅ Management API role assigned to Backend App" >&2
        else
          echo "  ⚠️  Role assignment response: $RESPONSE" >&2
        fi
      else
        echo "  ⚠️  Management API role not found - Backend may not be able to query Logto API" >&2
      fi
    fi
  fi
  
  # Return only the role ID (to stdout)
  echo "$role_id"
}

