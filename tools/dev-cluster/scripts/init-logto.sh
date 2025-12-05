#!/bin/sh
# Don't use set -e globally - we'll handle errors explicitly
# set -e

# Track if we had any critical errors
CRITICAL_ERROR=0

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║         🚀 LOGTO INITIALIZATION SCRIPT STARTING             ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo "  [DEBUG] Script started at: $(date)"
echo "  [DEBUG] Working directory: $(pwd)"
echo ""

# Install jq for reliable JSON parsing
echo "📦 Installing dependencies..."
apk add --no-cache jq curl > /dev/null 2>&1
echo "  ✅ Dependencies installed"

echo "🔧 Auto-configuring Logto..."
echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║              ENVIRONMENT CONFIGURATION                      ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo "  LOGTO_ADMIN_USERNAME: ${LOGTO_ADMIN_USERNAME:-admin}"
echo "  LOGTO_ADMIN_PASSWORD: ${LOGTO_ADMIN_PASSWORD:+***hidden***}"
echo "  NGROK_FRONTEND_URL: ${NGROK_FRONTEND_URL:-not set}"
echo "  NGROK_STUDIO_URL: ${NGROK_STUDIO_URL:-not set}"
echo "  NGROK_BACKEND_URL: ${NGROK_BACKEND_URL:-not set}"
echo "  SENDGRID_API_KEY: ${SENDGRID_API_KEY:+***set***}${SENDGRID_API_KEY:-not set}"
echo "  STRIPE_SECRET_KEY: ${STRIPE_SECRET_KEY:+***set***}${STRIPE_SECRET_KEY:-not set}"
echo ""

# Wait for Logto to be fully ready
echo "Waiting for Logto API..."
for i in $(seq 1 90); do
  if wget -q -O- http://logto:3001/oidc/.well-known/openid-configuration > /dev/null 2>&1; then
    echo "✅ Logto is ready"
    break
  fi
  if [ $i -eq 90 ]; then
    echo "⚠️  Logto may not be fully ready, continuing anyway..."
  fi
  sleep 2
done

sleep 10  # Extra wait for full initialization

# Inject a bootstrapper application into the default tenant to ensure we have access
echo "Ensuring bootstrapper application exists..."
echo "  [DEBUG] Checking for Management API role..."
PGPASSWORD=password psql -h postgres -U postgres -d logto <<'SQL'
DO $$
DECLARE
  role_id text;
BEGIN
  -- Get the management API role ID for default tenant
  SELECT id INTO role_id FROM roles WHERE name = 'Logto Management API access' AND tenant_id = 'default';
  
  IF role_id IS NOT NULL THEN
    -- Create bootstrapper app if it doesn't exist
    -- Use jsonb_build_object to properly construct JSON with empty arrays
    INSERT INTO applications (tenant_id, id, name, secret, type, oidc_client_metadata, custom_client_metadata, custom_data, is_third_party)
    VALUES (
      'default', 
      'bootstrapper', 
      'Bootstrapper', 
      'bootstrapper_secret', 
      'MachineToMachine', 
      jsonb_build_object(
        'redirectUris', '[]'::jsonb,
        'postLogoutRedirectUris', '[]'::jsonb
      ),
      '{}'::jsonb, 
      '{}'::jsonb, 
      false
    )
    ON CONFLICT (id) DO NOTHING;
    
    -- Assign role if not assigned
    INSERT INTO applications_roles (tenant_id, id, application_id, role_id)
    VALUES ('default', 'boot_role_rel', 'bootstrapper', role_id)
    ON CONFLICT DO NOTHING;
    
    RAISE NOTICE 'Bootstrapper app ensured';
  ELSE
    RAISE NOTICE 'Could not find Management API role';
  END IF;
END $$;
SQL

if [ $? -eq 0 ]; then
  echo "  ✅ Bootstrapper app creation completed"
else
  echo "  ⚠️  Bootstrapper app creation had errors (may already exist)"
fi

APP_ID="bootstrapper"
APP_SECRET="bootstrapper_secret"
ACCESS_TOKEN=""

echo "Getting admin access token using bootstrapper..."
TOKEN_RESPONSE=$(curl -s -X POST http://logto:3001/oidc/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=${APP_ID}&client_secret=${APP_SECRET}&resource=https://default.logto.app/api&scope=all")

ACCESS_TOKEN=$(echo "$TOKEN_RESPONSE" | jq -r '.access_token // empty')

if [ -z "$ACCESS_TOKEN" ]; then
  echo "⚠️  Could not get access token from bootstrapper"
  echo "  [DEBUG] Token response: $TOKEN_RESPONSE"
  echo "  [DEBUG] Attempted with APP_ID=$APP_ID, APP_SECRET=$APP_SECRET"
  CRITICAL_ERROR=1
  # Don't exit here - continue and let the script handle it at the end
fi

echo "✅ Access token obtained"
echo "  [DEBUG] Access token length: ${#ACCESS_TOKEN} characters"

# Helper function to make API calls with logging
logto_api() {
  local method=$1
  local endpoint=$2
  local data=$3
  
  echo "  [API] $method $endpoint" >&2
  
  if [ -n "$data" ]; then
    response=$(curl -s -w "\n%{http_code}" -X "$method" "http://logto:3001/api$endpoint" \
      -H "Authorization: Bearer $ACCESS_TOKEN" \
      -H "Content-Type: application/json" \
      -d "$data")
  else
    response=$(curl -s -w "\n%{http_code}" -X "$method" "http://logto:3001/api$endpoint" \
      -H "Authorization: Bearer $ACCESS_TOKEN" \
      -H "Content-Type: application/json")
  fi
  
  http_code=$(echo "$response" | tail -n1 || echo "000")
  body=$(echo "$response" | sed '$d' || echo "")
  
  echo "  [API] Response: HTTP $http_code" >&2
  if [ "$http_code" -ge 400 ]; then
    echo "  [API] ❌ Error body: $body" >&2
  elif [ "$http_code" -ge 200 ] && [ "$http_code" -lt 300 ]; then
    echo "  [API] ✅ Success" >&2
  fi
  
  # Log response body for debugging (truncate if too long)
  body_len=${#body}
  if [ "$body_len" -lt 500 ]; then
    echo "  [API] Response body: $body" >&2 || true
  else
    # Use parameter expansion to truncate safely
    truncated_body=$(echo "$body" | head -c 200) || truncated_body="${body%??????????????????????????????????????????????????????????????????????????????????????????????????}"
    echo "  [API] Response body: ${truncated_body}... (truncated)" >&2 || true
  fi
  
  echo "$body"
}

# Determine frontend URL (ngrok or localhost)
FRONTEND_URL="${NGROK_FRONTEND_URL:-${VITE_PUBLIC_URL:-}}"

# If NGROK_FRONTEND_DOMAIN is set, construct URL from it
if [ -z "$FRONTEND_URL" ] && [ -n "$NGROK_FRONTEND_DOMAIN" ]; then
  # Construct URL from domain (add https:// if not present)
  if [[ "$NGROK_FRONTEND_DOMAIN" =~ ^https?:// ]]; then
    FRONTEND_URL="$NGROK_FRONTEND_DOMAIN"
  else
    FRONTEND_URL="https://$NGROK_FRONTEND_DOMAIN"
  fi
fi

if [ -z "$FRONTEND_URL" ]; then
  # Fallback to localhost URLs
  FRONTEND_REDIRECT_URIS='["http://localhost:5173/auth/callback", "http://put.localhost/auth/callback"]'
  FRONTEND_POST_LOGOUT_URIS='["http://localhost:5173", "http://put.localhost"]'
else
  # Include both ngrok URL and localhost URLs for flexibility
  FRONTEND_REDIRECT_URIS="[\"$FRONTEND_URL/auth/callback\", \"http://localhost:5173/auth/callback\", \"http://put.localhost/auth/callback\"]"
  FRONTEND_POST_LOGOUT_URIS="[\"$FRONTEND_URL\", \"http://localhost:5173\", \"http://put.localhost\"]"
  echo "✅ Using ngrok frontend URL: $FRONTEND_URL (localhost URLs also included)"
fi

# 1. Create SPA application (for Frontend)
echo "Creating SPA application..."
echo "  [DEBUG] Redirect URIs: $FRONTEND_REDIRECT_URIS"

# Check for existing apps with same name first
EXISTING_APPS=$(logto_api GET "/applications")
EXISTING_APP_IDS=$(echo "$EXISTING_APPS" | jq -r '.[] | select(.name == "Open Verifiable PUT") | .id' | grep -v "^null$" | grep -v "^$" | tr '\n' ' ')

if [ -n "$EXISTING_APP_IDS" ]; then
  echo "  ℹ️  Found existing app(s) with same name"
  FIRST_APP=true
  for app_id in $EXISTING_APP_IDS; do
    if [ -n "$app_id" ] && [ "$app_id" != "null" ]; then
      if [ "$FIRST_APP" = "true" ]; then
        # Keep the first one and update it
        echo "    - Keeping and updating App ID: $app_id"
        echo "  → Updating redirect URIs to include ngrok URLs..."
        
        # Update the existing app's redirect URIs
        UPDATE_RESPONSE=$(logto_api PATCH "/applications/$app_id" "{
          \"oidcClientMetadata\": {
            \"redirectUris\": $FRONTEND_REDIRECT_URIS,
            \"postLogoutRedirectUris\": $FRONTEND_POST_LOGOUT_URIS
          }
        }")
        
        if echo "$UPDATE_RESPONSE" | jq -e '.id' > /dev/null 2>&1; then
          echo "  ✅ Updated existing app redirect URIs"
          SPA_APP_ID="$app_id"
          echo "  [DEBUG] Updated app response: $UPDATE_RESPONSE"
        else
          echo "  ⚠️  Failed to update existing app, will create new one"
          echo "  [DEBUG] Update response: $UPDATE_RESPONSE"
        fi
        FIRST_APP=false
      else
        # Delete duplicate apps
        echo "    - Deleting duplicate App ID: $app_id"
        DELETE_RESPONSE=$(logto_api DELETE "/applications/$app_id" "" 2>&1)
        # DELETE typically returns 204 No Content (empty body) on success
        if [ -z "$DELETE_RESPONSE" ] || echo "$DELETE_RESPONSE" | grep -q "204\|200"; then
          echo "  ✅ Deleted duplicate app"
        else
          echo "  ⚠️  Delete response: $DELETE_RESPONSE"
          echo "  💡 App may have been deleted or doesn't exist"
        fi
      fi
    fi
  done
fi

# Create new app if we don't have one
if [ -z "$SPA_APP_ID" ] || [ "$SPA_APP_ID" = "null" ]; then
  SPA_APP_RESPONSE=$(logto_api POST "/applications" "{
    \"name\": \"Open Verifiable PUT\",
    \"type\": \"SPA\",
    \"oidcClientMetadata\": {
      \"redirectUris\": $FRONTEND_REDIRECT_URIS,
      \"postLogoutRedirectUris\": $FRONTEND_POST_LOGOUT_URIS
    }
  }")

  SPA_APP_ID=$(echo "$SPA_APP_RESPONSE" | jq -r '.id // empty')
  if [ -n "$SPA_APP_ID" ] && [ "$SPA_APP_ID" != "null" ]; then
    echo "  ✅ SPA App created with ID: $SPA_APP_ID"
    echo "  [DEBUG] Full response: $SPA_APP_RESPONSE"
  else
    echo "  ⚠️  Failed to create SPA app"
    echo "  [DEBUG] Response: $SPA_APP_RESPONSE"
  fi
fi

# 2. Create Machine-to-Machine application (for Cheqd Studio)
echo "Creating Cheqd Studio M2M application..."
STUDIO_APP_RESPONSE=$(logto_api POST "/applications" '{
  "name": "Cheqd Studio Service",
  "type": "MachineToMachine",
  "oidcClientMetadata": {
    "redirectUris": [],
    "postLogoutRedirectUris": []
  }
}')

STUDIO_APP_ID=$(echo "$STUDIO_APP_RESPONSE" | jq -r '.id // empty')
if [ -n "$STUDIO_APP_ID" ] && [ "$STUDIO_APP_ID" != "null" ]; then
  echo "  ✅ Studio M2M App created with ID: $STUDIO_APP_ID"
  echo "  [DEBUG] Full response: $STUDIO_APP_RESPONSE"
else
  echo "  ⚠️  Failed to create Studio M2M app"
  echo "  [DEBUG] Response: $STUDIO_APP_RESPONSE"
fi

# Force-set a known secret for Studio because API returns hashed/internal secret
STUDIO_APP_SECRET_PLAIN="cheqd_studio_secret_$(date +%s)"
if [ -n "$STUDIO_APP_ID" ]; then
  echo "Force-setting secret for Studio App ($STUDIO_APP_ID)..."
  PGPASSWORD=password psql -h postgres -U postgres -d logto -c "UPDATE applications SET secret = '$STUDIO_APP_SECRET_PLAIN' WHERE id = '$STUDIO_APP_ID';" > /dev/null
fi

# 3. Create Webhook for Studio Bootstrap
# Determine Studio URL (ngrok or internal)
STUDIO_URL="${NGROK_STUDIO_URL:-${CHEQD_STUDIO_URL:-}}"
if [ -z "$STUDIO_URL" ]; then
  # Fallback to internal Docker network URL
  STUDIO_WEBHOOK_URL="http://studio:3000/account/bootstrap"
else
  # Use ngrok URL
  STUDIO_WEBHOOK_URL="$STUDIO_URL/account/bootstrap"
  echo "✅ Using ngrok Studio URL: $STUDIO_URL"
fi

echo "Creating Studio Webhook..."
echo "  [DEBUG] Webhook URL: $STUDIO_WEBHOOK_URL"
WEBHOOK_RESPONSE=$(logto_api POST "/hooks" "{
  \"name\": \"Studio Bootstrap\",
  \"events\": [\"PostRegister\"],
  \"config\": {
    \"url\": \"$STUDIO_WEBHOOK_URL\",
    \"headers\": {},
    \"retries\": 3
  }
}")

WEBHOOK_SECRET=$(echo "$WEBHOOK_RESPONSE" | jq -r '.signingKey // .secret // empty')
WEBHOOK_ID=$(echo "$WEBHOOK_RESPONSE" | jq -r '.id // empty')
if [ -n "$WEBHOOK_ID" ] && [ "$WEBHOOK_ID" != "null" ]; then
  echo "  ✅ Webhook created with ID: $WEBHOOK_ID"
  if [ -n "$WEBHOOK_SECRET" ] && [ "$WEBHOOK_SECRET" != "null" ]; then
    echo "  ✅ Webhook signing key obtained"
  else
    echo "  ⚠️  Webhook created but no signing key returned"
  fi
  echo "  [DEBUG] Full response: $WEBHOOK_RESPONSE"
else
  echo "  ⚠️  Failed to create webhook"
  echo "  [DEBUG] Response: $WEBHOOK_RESPONSE"
fi

# 4. Create API Resource for Studio
# Determine backend/Studio API URL (ngrok or localhost)
BACKEND_URL="${NGROK_BACKEND_URL:-${OVE_PUBLIC_ENDPOINT:-}}"
if [ -z "$BACKEND_URL" ]; then
  # Fallback to localhost
  RESOURCE_INDICATOR="http://localhost:3000"
else
  # Use ngrok URL
  RESOURCE_INDICATOR="$BACKEND_URL"
  echo "✅ Using ngrok backend URL: $BACKEND_URL"
fi

echo "Creating Studio API Resource..."
RESOURCE_ID=""
RESOURCE_RESPONSE=$(logto_api POST "/resources" "{
  \"name\": \"Cheqd Studio API\",
  \"indicator\": \"$RESOURCE_INDICATOR\",
  \"accessTokenTtl\": 3600
}")

RESOURCE_ID=$(echo "$RESOURCE_RESPONSE" | jq -r '.id // empty')

# If creation failed, find existing
if [ -z "$RESOURCE_ID" ]; then
  echo "  [DEBUG] Resource creation returned empty ID, checking if it already exists..."
  echo "  [DEBUG] Resource response: $RESOURCE_RESPONSE"
  RESOURCES_LIST=$(logto_api GET "/resources")
  RESOURCE_ID=$(echo "$RESOURCES_LIST" | jq -r ".[] | select(.indicator == \"$RESOURCE_INDICATOR\") | .id")
  if [ -n "$RESOURCE_ID" ]; then
    echo "  ✅ Found existing resource with ID: $RESOURCE_ID"
  fi
fi

if [ -n "$RESOURCE_ID" ]; then
  echo "✅ Studio API Resource ID: $RESOURCE_ID"
  echo "  [DEBUG] Resource indicator: $RESOURCE_INDICATOR"
  
  # 4.1 Create 'all' scope
  echo "Ensuring 'all' scope exists..."
  SCOPE_RESPONSE=$(logto_api POST "/resources/$RESOURCE_ID/scopes" '{
    "name": "all",
    "description": "Full access to Cheqd Studio"
  }')
  
  SCOPE_ID=$(echo "$SCOPE_RESPONSE" | jq -r '.id // empty')
  
  if [ -z "$SCOPE_ID" ]; then
    echo "  [DEBUG] Scope creation returned empty ID, checking if it already exists..."
    SCOPES_LIST=$(logto_api GET "/resources/$RESOURCE_ID/scopes")
    SCOPE_ID=$(echo "$SCOPES_LIST" | jq -r '.[] | select(.name == "all") | .id')
    if [ -n "$SCOPE_ID" ]; then
      echo "  ✅ Found existing scope with ID: $SCOPE_ID"
    else
      echo "  ⚠️  Could not find or create 'all' scope"
    fi
  else
    echo "  ✅ Scope created with ID: $SCOPE_ID"
  fi
  
  # 4.2 Create Role
  echo "Ensuring Studio Access Role exists..."
  ROLE_RESPONSE=$(logto_api POST "/roles" '{
    "name": "Cheqd Studio Access",
    "description": "Access to Cheqd Studio API",
    "type": "MachineToMachine"
  }')
  
  ROLE_ID=$(echo "$ROLE_RESPONSE" | jq -r '.id // empty')
  
  # If creation failed, find existing role by name
  if [ -z "$ROLE_ID" ]; then
    echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..."
    echo "  [DEBUG] Role response: $ROLE_RESPONSE"
    # Note: Roles listing usually needs paging, but for init usually few roles. 
    # Logto roles are tenant specific.
    ROLES_LIST=$(logto_api GET "/roles")
    ROLE_ID=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "Cheqd Studio Access") | .id')
    if [ -n "$ROLE_ID" ]; then
      echo "  ✅ Found existing role with ID: $ROLE_ID"
    else
      echo "  ⚠️  Could not find or create 'Cheqd Studio Access' role"
    fi
  else
    echo "  ✅ Role created with ID: $ROLE_ID"
  fi
  
  if [ -n "$ROLE_ID" ]; then
    echo "✅ Role ID: $ROLE_ID"
    
    # 4.3 Assign Scope to Role
    if [ -n "$SCOPE_ID" ]; then
      echo "Assigning scope ($SCOPE_ID) to role ($ROLE_ID)..."
      # POST /api/roles/:id/scopes
      RESPONSE=$(logto_api POST "/roles/$ROLE_ID/scopes" "{\"scopeIds\": [\"$SCOPE_ID\"]}")
      if echo "$RESPONSE" | jq -e '.' > /dev/null 2>&1; then
        echo "  ✅ Scope assigned to role"
      else
        echo "  ⚠️  Scope assignment response: $RESPONSE"
      fi
    else
      echo "  ⚠️  No scope ID available to assign"
    fi
    
    # 4.4 Assign Role to Studio App
    if [ -n "$STUDIO_APP_ID" ]; then
      echo "Assigning role ($ROLE_ID) to Studio App ($STUDIO_APP_ID)..."
      # PUT /api/applications/:applicationId/roles
      
      # We need to include the Management API role as well so Studio can fetch resources
      # Find Management API role ID
      MAPI_ROLE_ID=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "Logto Management API access") | .id')
      
      ROLE_IDS="[\"$ROLE_ID\"]"
      if [ -n "$MAPI_ROLE_ID" ]; then
        echo "  [DEBUG] Also assigning Management API role ($MAPI_ROLE_ID)..."
        ROLE_IDS="[\"$ROLE_ID\", \"$MAPI_ROLE_ID\"]"
      fi
      
      echo "  [DEBUG] Assigning roles: $ROLE_IDS"
      RESPONSE=$(logto_api PUT "/applications/$STUDIO_APP_ID/roles" "{\"roleIds\": $ROLE_IDS}")
      if echo "$RESPONSE" | jq -e '.' > /dev/null 2>&1; then
        echo "  ✅ Roles assigned to Studio App"
      else
        echo "  ⚠️  Role assignment response: $RESPONSE"
      fi
    else
      echo "  ⚠️  No Studio App ID available to assign roles"
    fi
  fi
else
  echo "⚠️  Studio API Resource configuration failed"
fi

# 5. Create Admin User (to bootstrap Studio account via webhook)
echo "Creating Admin User..."
ADMIN_USERNAME="${LOGTO_ADMIN_USERNAME:-admin}"
ADMIN_PASSWORD="${LOGTO_ADMIN_PASSWORD:-admin123}"

# Check if user already exists
echo "  [DEBUG] Checking for existing user: $ADMIN_USERNAME"
USERS_LIST=$(logto_api GET "/users?search=$ADMIN_USERNAME")
echo "  [DEBUG] Users search result: $USERS_LIST"
EXISTING_ID=$(echo "$USERS_LIST" | jq -r '.[] | select(.username == "'"$ADMIN_USERNAME"'") | .id // empty')

if [ -n "$EXISTING_ID" ] && [ "$EXISTING_ID" != "null" ]; then
  echo "✅ Found existing Admin User: $EXISTING_ID"
  ADMIN_USER_ID="$EXISTING_ID"
else
  # Create user via Management API
  # Note: This triggers the PostRegister webhook which bootstraps the account in Cheqd Studio
  echo "  [DEBUG] Creating new admin user..."
  ADMIN_USER_RESPONSE=$(logto_api POST "/users" '{
    "username": "'"$ADMIN_USERNAME"'",
    "primaryEmail": "admin@originvault.io",
    "password": "'"$ADMIN_PASSWORD"'",
    "name": "System Admin"
  }')

  ADMIN_USER_ID=$(echo "$ADMIN_USER_RESPONSE" | jq -r '.id // empty')

  if [ -z "$ADMIN_USER_ID" ] || [ "$ADMIN_USER_ID" = "null" ]; then
    echo "⚠️  Admin user creation failed"
    echo "  [DEBUG] Response: $ADMIN_USER_RESPONSE"
    ADMIN_USER_ID=""
  else
    echo "✅ Admin User created: $ADMIN_USER_ID"
    echo "  [DEBUG] Full response: $ADMIN_USER_RESPONSE"
  fi
fi

# 5.1 Set up admin privileges (add to organization, assign roles, update sign-in mode)
if [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ]; then
  echo "Setting up admin privileges..."
  
  # Add user to default organization
  echo "  → Adding user to organization..."
  ORG_RESPONSE=$(logto_api POST "/organizations/t-default/users" "{\"userIds\": [\"$ADMIN_USER_ID\"]}")
  if echo "$ORG_RESPONSE" | jq -e '.id' > /dev/null 2>&1 || echo "$ORG_RESPONSE" | grep -q "already exists"; then
    echo "  ✅ User added to organization"
  else
    echo "  ⚠️  Organization assignment response: $ORG_RESPONSE"
  fi
  
  # Assign organization admin role
  echo "  → Assigning organization admin role..."
  ORG_ROLE_RESPONSE=$(logto_api POST "/organizations/t-default/users/roles" "{
    \"userIds\": [\"$ADMIN_USER_ID\"],
    \"organizationRoleIds\": [\"admin\"]
  }")
  if echo "$ORG_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
    echo "  ✅ Organization admin role assigned"
  else
    echo "  ⚠️  Organization role assignment response: $ORG_ROLE_RESPONSE"
  fi
  
  # Get all user roles and assign them
  echo "  → Getting user roles..."
  USER_ROLES=$(logto_api GET "/roles?type=User")
  ROLE_IDS=$(echo "$USER_ROLES" | jq -r '[.[] | .id]')
  
  if [ -n "$ROLE_IDS" ] && [ "$ROLE_IDS" != "null" ] && [ "$ROLE_IDS" != "[]" ]; then
    echo "  → Assigning user roles..."
    USER_ROLE_RESPONSE=$(logto_api POST "/users/$ADMIN_USER_ID/roles" "{\"roleIds\": $ROLE_IDS}")
    if echo "$USER_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
      echo "  ✅ User roles assigned"
    else
      echo "  ⚠️  User role assignment response: $USER_ROLE_RESPONSE"
    fi
  fi
  
  # Update sign-in mode to SignIn (allows login)
  echo "  → Updating sign-in mode..."
  echo "  [DEBUG] PATCH /sign-in-exp payload: {\"signInMode\": \"SignIn\"}"
  SIGNIN_RESPONSE=$(logto_api PATCH "/sign-in-exp" "{
    \"signInMode\": \"SignIn\"
  }")
  if echo "$SIGNIN_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
    echo "  ✅ Sign-in mode updated"
    echo "  [DEBUG] Response: $SIGNIN_RESPONSE"
  else
    echo "  ⚠️  Sign-in mode update failed"
    echo "  [DEBUG] Response: $SIGNIN_RESPONSE"
  fi
  
  echo "✅ Admin privileges configured"
  echo "   Webhook should have triggered Studio bootstrap."
fi

# 5.2 Create required user roles (Portal, Testnet, Mainnet)
echo "Creating required user roles..."
ROLES_LIST=$(logto_api GET "/roles?type=User")

# Create Portal/Default Role (for general users)
echo "  → Creating Portal role..."
DEFAULT_ROLE_RESPONSE=$(logto_api POST "/roles" '{
  "name": "Portal",
  "description": "Default role for portal users",
  "type": "User"
}')

DEFAULT_ROLE_ID=$(echo "$DEFAULT_ROLE_RESPONSE" | jq -r '.id // empty')

# If creation failed, find existing role by name
if [ -z "$DEFAULT_ROLE_ID" ] || [ "$DEFAULT_ROLE_ID" = "null" ]; then
  echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..."
  DEFAULT_ROLE_ID=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "Portal") | .id')
  if [ -n "$DEFAULT_ROLE_ID" ] && [ "$DEFAULT_ROLE_ID" != "null" ]; then
    echo "  ✅ Found existing Portal role with ID: $DEFAULT_ROLE_ID"
  else
    echo "  ⚠️  Could not find or create Portal role"
  fi
else
  echo "  ✅ Portal role created with ID: $DEFAULT_ROLE_ID"
fi

# Create Testnet Role (for testnet users)
echo "  → Creating Testnet role..."
TESTNET_ROLE_RESPONSE=$(logto_api POST "/roles" '{
  "name": "Testnet",
  "description": "Role for testnet users",
  "type": "User"
}')

TESTNET_ROLE_ID=$(echo "$TESTNET_ROLE_RESPONSE" | jq -r '.id // empty')

if [ -z "$TESTNET_ROLE_ID" ] || [ "$TESTNET_ROLE_ID" = "null" ]; then
  echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..."
  TESTNET_ROLE_ID=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "Testnet") | .id')
  if [ -n "$TESTNET_ROLE_ID" ] && [ "$TESTNET_ROLE_ID" != "null" ]; then
    echo "  ✅ Found existing Testnet role with ID: $TESTNET_ROLE_ID"
  else
    echo "  ⚠️  Could not find or create Testnet role"
  fi
else
  echo "  ✅ Testnet role created with ID: $TESTNET_ROLE_ID"
fi

# Create Mainnet Role (for mainnet users)
echo "  → Creating Mainnet role..."
MAINNET_ROLE_RESPONSE=$(logto_api POST "/roles" '{
  "name": "Mainnet",
  "description": "Role for mainnet users",
  "type": "User"
}')

MAINNET_ROLE_ID=$(echo "$MAINNET_ROLE_RESPONSE" | jq -r '.id // empty')

if [ -z "$MAINNET_ROLE_ID" ] || [ "$MAINNET_ROLE_ID" = "null" ]; then
  echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..."
  MAINNET_ROLE_ID=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "Mainnet") | .id')
  if [ -n "$MAINNET_ROLE_ID" ] && [ "$MAINNET_ROLE_ID" != "null" ]; then
    echo "  ✅ Found existing Mainnet role with ID: $MAINNET_ROLE_ID"
  else
    echo "  ⚠️  Could not find or create Mainnet role"
  fi
else
  echo "  ✅ Mainnet role created with ID: $MAINNET_ROLE_ID"
fi

# Save role IDs to /shared/.env.logto
if [ -n "$DEFAULT_ROLE_ID" ] && [ "$DEFAULT_ROLE_ID" != "null" ]; then
  echo "LOGTO_DEFAULT_ROLE_ID=$DEFAULT_ROLE_ID" >> /shared/.env.logto
  echo "  [DEBUG] Wrote: LOGTO_DEFAULT_ROLE_ID=$DEFAULT_ROLE_ID"
fi

if [ -n "$TESTNET_ROLE_ID" ] && [ "$TESTNET_ROLE_ID" != "null" ]; then
  echo "LOGTO_TESTNET_ROLE_ID=$TESTNET_ROLE_ID" >> /shared/.env.logto
  echo "  [DEBUG] Wrote: LOGTO_TESTNET_ROLE_ID=$TESTNET_ROLE_ID"
fi

if [ -n "$MAINNET_ROLE_ID" ] && [ "$MAINNET_ROLE_ID" != "null" ]; then
  echo "LOGTO_MAINNET_ROLE_ID=$MAINNET_ROLE_ID" >> /shared/.env.logto
  echo "  [DEBUG] Wrote: LOGTO_MAINNET_ROLE_ID=$MAINNET_ROLE_ID"
fi

# Create FeedbackAdmin Role (for feedback management)
echo "  → Creating FeedbackAdmin role..."
FEEDBACK_ADMIN_ROLE_RESPONSE=$(logto_api POST "/roles" '{
  "name": "FeedbackAdmin",
  "description": "Role for feedback system administrators",
  "type": "User"
}')

FEEDBACK_ADMIN_ROLE_ID=$(echo "$FEEDBACK_ADMIN_ROLE_RESPONSE" | jq -r '.id // empty')

if [ -z "$FEEDBACK_ADMIN_ROLE_ID" ] || [ "$FEEDBACK_ADMIN_ROLE_ID" = "null" ]; then
  echo "  [DEBUG] Role creation returned empty ID, checking if it already exists..."
  FEEDBACK_ADMIN_ROLE_ID=$(echo "$ROLES_LIST" | jq -r '.[] | select(.name == "FeedbackAdmin") | .id')
  if [ -n "$FEEDBACK_ADMIN_ROLE_ID" ] && [ "$FEEDBACK_ADMIN_ROLE_ID" != "null" ]; then
    echo "  ✅ Found existing FeedbackAdmin role with ID: $FEEDBACK_ADMIN_ROLE_ID"
  else
    echo "  ⚠️  Could not find or create FeedbackAdmin role"
  fi
else
  echo "  ✅ FeedbackAdmin role created with ID: $FEEDBACK_ADMIN_ROLE_ID"
fi

# Save FeedbackAdmin role ID to /shared/.env.logto
if [ -n "$FEEDBACK_ADMIN_ROLE_ID" ] && [ "$FEEDBACK_ADMIN_ROLE_ID" != "null" ]; then
  echo "LOGTO_FEEDBACK_ADMIN_ROLE_ID=$FEEDBACK_ADMIN_ROLE_ID" >> /shared/.env.logto
  echo "  [DEBUG] Wrote: LOGTO_FEEDBACK_ADMIN_ROLE_ID=$FEEDBACK_ADMIN_ROLE_ID"
  
  # Assign FeedbackAdmin role to initial admin user if it exists
  if [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ]; then
    echo "  → Assigning FeedbackAdmin role to admin user..."
    FEEDBACK_ROLE_RESPONSE=$(logto_api POST "/users/$ADMIN_USER_ID/roles" "{\"roleIds\": [\"$FEEDBACK_ADMIN_ROLE_ID\"]}")
    if echo "$FEEDBACK_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
      echo "  ✅ FeedbackAdmin role assigned to admin user"
    else
      echo "  ⚠️  FeedbackAdmin role assignment response: $FEEDBACK_ROLE_RESPONSE"
    fi
  fi
fi

echo "✅ User roles created and saved to /shared/.env.logto"

# 5.3 Configure email connector for verification codes
echo "Configuring email connector for verification codes..."
echo "  → Checking for existing email connector..."
CONNECTORS=$(logto_api GET "/connectors")
EMAIL_CONNECTOR_EXISTS=$(echo "$CONNECTORS" | jq -r '[.[] | select(.type == "Email")] | length')

if [ "$EMAIL_CONNECTOR_EXISTS" -eq 0 ]; then
  # Check if SendGrid API key is provided
  if [ -n "$SENDGRID_API_KEY" ]; then
    echo "  → Creating SendGrid email connector..."
    
    # Check if SendGrid connector already exists (by checking connector IDs)
    EXISTING_SENDGRID=$(echo "$CONNECTORS" | jq -r '.[] | select(.connectorId == "sendgrid-email-service") | .id // empty')
    
    if [ -n "$EXISTING_SENDGRID" ] && [ "$EXISTING_SENDGRID" != "null" ]; then
      echo "  ✅ SendGrid email connector already exists (ID: $EXISTING_SENDGRID)"
    else
    # Get fromEmail from environment or use a default
    FROM_EMAIL="${SENDGRID_FROM_EMAIL:-noreply@originvault.io}"
    ENGINE_NAME="${OVE_ENGINE_NAME:-Open Verifiable Engine}"
    FROM_NAME="${SENDGRID_FROM_NAME:-$ENGINE_NAME}"
      
      # Create SendGrid email connector
      EMAIL_CONNECTOR_RESPONSE=$(logto_api POST "/connectors" "{
          \"connectorId\": \"sendgrid-email-service\",
          \"config\": {
            \"apiKey\": \"$SENDGRID_API_KEY\",
            \"fromEmail\": \"$FROM_EMAIL\",
            \"fromName\": \"$FROM_NAME\",
            \"templates\": [
              {
                \"usageType\": \"SignIn\",
                \"type\": \"text/plain\",
                \"subject\": \"$ENGINE_NAME - Sign-In Verification Code\",
                \"content\": \"Your sign-in verification code is {{code}}. This code will remain active for 10 minutes.\"
              },
              {
                \"usageType\": \"Register\",
                \"type\": \"text/plain\",
                \"subject\": \"$ENGINE_NAME - Registration Verification Code\",
                \"content\": \"Your sign-up verification code is {{code}}. This code will remain active for 10 minutes.\"
              },
              {
                \"usageType\": \"ForgotPassword\",
                \"type\": \"text/plain\",
                \"subject\": \"$ENGINE_NAME - Password Reset Verification Code\",
                \"content\": \"Your password reset verification code is {{code}}. This code will remain active for 10 minutes.\"
              },
              {
                \"usageType\": \"Generic\",
                \"type\": \"text/plain\",
                \"subject\": \"$ENGINE_NAME - Verification Code\",
                \"content\": \"Your verification code is {{code}}. This code will remain active for 10 minutes.\"
              },
              {
                \"usageType\": \"MfaVerification\",
                \"type\": \"text/plain\",
                \"subject\": \"$ENGINE_NAME - MFA Verification Code\",
                \"content\": \"Your MFA verification code is {{code}}. This code will remain active for 10 minutes.\"
              }
            ]
          }
      }")
      
      EMAIL_CONNECTOR_ID=$(echo "$EMAIL_CONNECTOR_RESPONSE" | jq -r '.id // empty')
      if [ -n "$EMAIL_CONNECTOR_ID" ] && [ "$EMAIL_CONNECTOR_ID" != "null" ]; then
        echo "  ✅ SendGrid email connector created successfully"
        echo "     From Email: $FROM_EMAIL"
        echo "     From Name: $FROM_NAME"
      else
        echo "  ⚠️  Failed to create SendGrid email connector"
        echo "  Response: $EMAIL_CONNECTOR_RESPONSE"
        echo ""
        echo "  💡 Please verify:"
        echo "     - SendGrid API key is valid"
        echo "     - From email address is verified in SendGrid"
        echo "     - You can configure it manually at: http://localhost:3002/console/connectors/passwordless"
      fi
    fi
  else
    echo "  ⚠️  No SendGrid API key provided (SENDGRID_API_KEY not set)"
    echo ""
    echo "  📝 To enable verification codes, provide SENDGRID_API_KEY during ove init"
    echo "     Or configure an email connector manually:"
    echo "     http://localhost:3002/console/connectors/passwordless"
    echo ""
    echo "  💡 Alternative: Use password for now, passkeys will still be mandatory MFA"
  fi
else
  echo "  ✅ Email connector already exists"
fi

# 5.3 Configure sign-in experience: Disable passwords, enable passkeys, require MFA
echo "Configuring sign-in experience (passkeys + MFA, verification codes instead of passwords)..."
echo "  → Getting current sign-in experience settings..."
CURRENT_SIGNIN_EXP=$(logto_api GET "/sign-in-exp")

if [ -n "$CURRENT_SIGNIN_EXP" ] && echo "$CURRENT_SIGNIN_EXP" | jq -e '.' > /dev/null 2>&1; then
  echo "  → Updating to use verification codes and passkeys..."
  
  # Build the update payload - use verification codes as primary, passkeys as mandatory MFA
  # Note: Logto requires at least ONE primary authentication factor (password OR verification code)
  # We use verification codes (via email connector) as primary, then passkeys as mandatory MFA
  # Also enable dark mode by default (must include all color fields)
  SIGNIN_EXP_PAYLOAD=$(cat <<EOF
{
  "color": {
    "primaryColor": "#6139F6",
    "darkPrimaryColor": "#8768F8",
    "isDarkModeEnabled": true
  },
  "signIn": {
    "methods": [
      {
        "identifier": "username",
        "password": false,
        "verificationCode": true,
        "isPasswordPrimary": false
      },
      {
        "identifier": "email",
        "password": false,
        "verificationCode": true,
        "isPasswordPrimary": false
      }
    ]
  },
  "signUp": {
    "identifiers": ["email"],
    "password": false,
    "verify": true
  },
  "mfa": {
    "factors": ["WebAuthn", "Totp"],
    "policy": "Mandatory",
    "organizationRequiredMfaPolicy": "NoPrompt"
  }
}
EOF
)
  
  SIGNIN_EXP_UPDATE=$(logto_api PATCH "/sign-in-exp" "$SIGNIN_EXP_PAYLOAD")
  
  if echo "$SIGNIN_EXP_UPDATE" | jq -e '.id' > /dev/null 2>&1; then
    echo "  ✅ Sign-in experience configured:"
    echo "     - Dark mode enabled by default"
    echo "     - Passwords disabled for sign-in and sign-up"
    echo "     - Verification codes enabled (via email connector)"
    echo "     - Passkeys (WebAuthn) enabled as mandatory MFA method"
    echo "     - TOTP enabled as backup MFA method"
    echo "     - MFA policy: Mandatory (required for all users)"
    echo ""
    echo "  📝 Authentication flow:"
    echo "     1. User enters username or email"
    echo "     2. User receives verification code (check /tmp/logto_mock_email_record.txt in container)"
    echo "     3. User enters verification code"
    echo "     4. User MUST use passkey (WebAuthn) - mandatory MFA"
    echo "     5. TOTP available as backup if passkey unavailable"
    echo ""
    echo "  🔐 Result: Passkeys are effectively the primary authentication method"
    echo "  💡 To view verification codes:"
    echo "     docker exec dev-cluster-logto-1 cat /tmp/logto_mock_email_record.txt"
  else
    ERROR_CODE=$(echo "$SIGNIN_EXP_UPDATE" | jq -r '.code // empty')
    if [ "$ERROR_CODE" = "sign_in_experiences.enabled_connector_not_found" ]; then
      echo "  ⚠️  Email connector not found - cannot use verification codes yet"
      echo ""
      echo "  📝 To complete setup:"
      echo "     1. Configure an email connector at: http://localhost:3002/console/connectors/passwordless"
      echo "     2. Then update sign-in experience at: http://localhost:3002/console/experience/sign-in-and-register"
      echo "        - Disable passwords"
      echo "        - Enable verification codes"
      echo "        - Enable WebAuthn and TOTP in MFA"
      echo "        - Set MFA policy to Mandatory"
      echo ""
      echo "  💡 For now, password is enabled (required by Logto)"
      echo "     But passkeys are still mandatory MFA after password entry"
    else
      echo "  ⚠️  Sign-in experience update failed"
      echo "  Response: $SIGNIN_EXP_UPDATE"
      echo ""
      echo "  💡 You can configure this manually in the admin console:"
      echo "     http://localhost:3002/console/experience/sign-in-and-register"
    fi
  fi
else
  echo "  ⚠️  Could not fetch current sign-in experience settings"
  echo "  💡 You can configure this manually in the admin console:"
  echo "     http://localhost:3002/console/experience/sign-in-and-register"
fi

if [ -n "$SPA_APP_ID" ] && [ "$SPA_APP_ID" != "null" ]; then
  echo "✅ SPA Application created with ID: $SPA_APP_ID"
  echo "  [DEBUG] Saving to /shared/.env.logto"
  
  # Save to shared volume for frontend to access
  echo "VITE_LOGTO_APP_ID=$SPA_APP_ID" > /shared/.env.logto
  echo "  [DEBUG] Wrote: VITE_LOGTO_APP_ID=$SPA_APP_ID"
  
  if [ -n "$STUDIO_APP_ID" ] && [ "$STUDIO_APP_ID" != "null" ]; then
    echo "✅ Studio M2M Application created with ID: $STUDIO_APP_ID"
    
    STUDIO_SECRET="$STUDIO_APP_SECRET_PLAIN"
      
    # Export variables for Studio
    echo "LOGTO_STUDIO_APP_ID=$STUDIO_APP_ID" >> /shared/.env.logto
    echo "LOGTO_STUDIO_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
    # Studio expects these specific variable names
    echo "LOGTO_APP_ID=$STUDIO_APP_ID" >> /shared/.env.logto
    echo "LOGTO_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
    echo "LOGTO_M2M_APP_ID=$STUDIO_APP_ID" >> /shared/.env.logto
    echo "LOGTO_M2M_APP_SECRET=$STUDIO_SECRET" >> /shared/.env.logto
  fi

  if [ -n "$WEBHOOK_SECRET" ] && [ "$WEBHOOK_SECRET" != "null" ]; then
    echo "✅ Studio Webhook created"
    echo "LOGTO_WEBHOOK_SECRET=$WEBHOOK_SECRET" >> /shared/.env.logto
    echo "  [DEBUG] Wrote: LOGTO_WEBHOOK_SECRET=$WEBHOOK_SECRET"
  else
    echo "⚠️  Webhook creation failed or no secret returned"
    echo "  [DEBUG] WEBHOOK_ID=$WEBHOOK_ID, WEBHOOK_SECRET=$WEBHOOK_SECRET"
  fi

  # Pass through Stripe & SendGrid variables if they exist
  if [ -n "$STRIPE_SECRET_KEY" ]; then
    echo "STRIPE_SECRET_KEY=$STRIPE_SECRET_KEY" >> /shared/.env.logto
    echo "STRIPE_ENABLED=true" >> /shared/.env.logto
  fi
  if [ -n "$STRIPE_WEBHOOK_SECRET" ]; then
    echo "STRIPE_WEBHOOK_SECRET=$STRIPE_WEBHOOK_SECRET" >> /shared/.env.logto
  fi
  if [ -n "$SENDGRID_API_KEY" ]; then
    echo "SENDGRID_API_KEY=$SENDGRID_API_KEY" >> /shared/.env.logto
  fi

  echo "LOGTO_ADMIN_USERNAME=${LOGTO_ADMIN_USERNAME:-admin}" >> /shared/.env.logto
  
  # Save ngrok URLs if they were used
  if [ -n "$FRONTEND_URL" ]; then
    echo "NGROK_FRONTEND_URL=$FRONTEND_URL" >> /shared/.env.logto
  fi
  if [ -n "$STUDIO_URL" ]; then
    echo "NGROK_STUDIO_URL=$STUDIO_URL" >> /shared/.env.logto
  fi
  if [ -n "$BACKEND_URL" ]; then
    echo "NGROK_BACKEND_URL=$BACKEND_URL" >> /shared/.env.logto
  fi
  
  echo ""
  echo "╔══════════════════════════════════════════════════════════════╗"
  echo "║          ✅ LOGTO FULLY AUTO-CONFIGURED! ✅                  ║"
  echo "╚══════════════════════════════════════════════════════════════╝"
  echo ""
  echo "Frontend App ID: $SPA_APP_ID"
  echo "Studio App ID: $STUDIO_APP_ID"
  echo "Configuration saved to /shared/.env.logto"
  echo ""
  if [ -n "$FRONTEND_URL" ] || [ -n "$STUDIO_URL" ] || [ -n "$BACKEND_URL" ]; then
    echo "🌐 Ngrok URLs configured:"
    [ -n "$FRONTEND_URL" ] && echo "   Frontend: $FRONTEND_URL"
    [ -n "$STUDIO_URL" ] && echo "   Studio: $STUDIO_URL"
    [ -n "$BACKEND_URL" ] && echo "   Backend: $BACKEND_URL"
    echo ""
  fi
  echo "Frontend will automatically use this App ID!"
else
  echo "⚠️  Could not create application"
  echo "Response: $SPA_APP_RESPONSE"
  echo ""
  echo "This may be normal on first run."
  echo "Logto requires initial admin account creation at http://localhost:3002"
  echo ""
  echo "After creating admin account, restart to auto-create app:"
  echo "  docker compose restart logto-init"
fi

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║              📊 INITIALIZATION SUMMARY                      ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""
echo "Applications Created:"
if [ -n "$SPA_APP_ID" ] && [ "$SPA_APP_ID" != "null" ]; then
  echo "  ✅ SPA App: $SPA_APP_ID"
else
  echo "  ❌ SPA App: FAILED"
fi
if [ -n "$STUDIO_APP_ID" ] && [ "$STUDIO_APP_ID" != "null" ]; then
  echo "  ✅ Studio M2M App: $STUDIO_APP_ID"
else
  echo "  ❌ Studio M2M App: FAILED"
fi
echo "  ✅ Bootstrapper App: bootstrapper"
echo ""
echo "Webhook:"
if [ -n "$WEBHOOK_ID" ] && [ "$WEBHOOK_ID" != "null" ]; then
  echo "  ✅ Webhook ID: $WEBHOOK_ID"
  echo "  ✅ Webhook URL: $STUDIO_WEBHOOK_URL"
else
  echo "  ❌ Webhook: FAILED"
fi
echo ""
echo "Admin User:"
if [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ]; then
  echo "  ✅ User ID: $ADMIN_USER_ID"
  echo "  ✅ Username: ${LOGTO_ADMIN_USERNAME:-admin}"
else
  echo "  ❌ Admin User: FAILED"
fi
echo ""
echo "Configuration File:"
if [ -f "/shared/.env.logto" ]; then
  echo "  ✅ /shared/.env.logto created"
  echo "  [DEBUG] Contents:"
  cat /shared/.env.logto | sed 's/^/    /' || true
else
  echo "  ❌ /shared/.env.logto: NOT CREATED"
fi
echo ""
  echo "╔══════════════════════════════════════════════════════════════╗"
  echo "║              ✅ INITIALIZATION COMPLETE                      ║"
  echo "╚══════════════════════════════════════════════════════════════╝"
  echo ""
  echo "Logto Admin: http://localhost:3002"
  echo "Default credentials: ${LOGTO_ADMIN_USERNAME:-admin} / ${LOGTO_ADMIN_PASSWORD:-admin123}"
  echo ""
  
  # Final verification and troubleshooting tips
  if [ -n "$SPA_APP_ID" ] && [ "$SPA_APP_ID" != "null" ]; then
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo "🔍 IMPORTANT: Verify App ID Match"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo ""
    echo "  ✅ Created/Updated App ID: $SPA_APP_ID"
    echo ""
    echo "  📝 To verify the frontend is using the correct App ID:"
    echo "     1. Check frontend .env.local file contains:"
    echo "        VITE_LOGTO_APP_ID=$SPA_APP_ID"
    echo ""
    echo "     2. If you see 'invalid_client' errors, the App ID mismatch."
    echo "        Solution: Restart the frontend container to reload config"
    echo ""
    echo "     3. If using ngrok, ensure redirect URIs include ngrok URL:"
    if [ -n "$FRONTEND_URL" ]; then
      echo "        ✅ Ngrok URL configured: $FRONTEND_URL"
      echo "        ✅ Redirect URI should include: $FRONTEND_URL/auth/callback"
    else
      echo "        ℹ️  No ngrok URL detected (using localhost)"
    fi
    echo ""
    echo "  💡 To manually verify in Logto Console:"
    echo "     http://localhost:3002/console/applications"
    echo "     Look for 'Open Verifiable PUT' app"
    echo ""
  fi
  
  echo "  [DEBUG] Script completed at: $(date)"
  echo ""

# Exit with appropriate code based on critical errors
# Use explicit exit code to ensure script completes successfully
# Reset any error state before exiting
true
if [ "${CRITICAL_ERROR:-0}" -eq 1 ]; then
  echo "  ⚠️  Script completed with critical errors"
  exec false
else
  echo "  ✅ Script completed successfully"
  # Explicitly exit with success code using exec to replace shell
  exec true
fi
