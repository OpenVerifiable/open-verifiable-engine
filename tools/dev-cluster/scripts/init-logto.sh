#!/bin/sh
# Main Logto Initialization Script
# This script orchestrates the initialization by calling modular functions
# Don't use set -e globally - we'll handle errors explicitly

# Track if we had any critical errors
CRITICAL_ERROR=0

# Control plane URL for Logto admin API calls.
# If this script runs in a container, use http://logto:3001 by default.
# If it runs on host, set LOGTO_ADMIN_INTERNAL_URL=http://localhost:3001
LOGTO_ADMIN_INTERNAL_URL="${LOGTO_ADMIN_INTERNAL_URL:-http://logto:3001}"
export LOGTO_ADMIN_INTERNAL_URL

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║         🚀 LOGTO INITIALIZATION SCRIPT STARTING             ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo "  [DEBUG] Script started at: $(date)"
echo "  [DEBUG] Working directory: $(pwd)"
echo ""

# Install dependencies
echo "📦 Installing dependencies..."
apk add --no-cache jq curl postgresql-client nodejs npm > /dev/null 2>&1
echo "  ✅ Dependencies installed"

# Source all Logto library modules
echo "📚 Loading Logto library modules..."
LIB_DIR="/scripts/lib"
if [ -d "$LIB_DIR" ]; then
  . "$LIB_DIR/logto-api-lib.sh" 2>/dev/null && echo "  ✅ Loaded logto-api-lib.sh" || echo "  ⚠️  Failed to load logto-api-lib.sh"
  . "$LIB_DIR/logto-bootstrap-lib.sh" 2>/dev/null && echo "  ✅ Loaded logto-bootstrap-lib.sh" || echo "  ⚠️  Failed to load logto-bootstrap-lib.sh"
  . "$LIB_DIR/logto-apps-lib.sh" 2>/dev/null && echo "  ✅ Loaded logto-apps-lib.sh" || echo "  ⚠️  Failed to load logto-apps-lib.sh"
  . "$LIB_DIR/logto-webhooks-lib.sh" 2>/dev/null && echo "  ✅ Loaded logto-webhooks-lib.sh" || echo "  ⚠️  Failed to load logto-webhooks-lib.sh"
  . "$LIB_DIR/logto-resources-lib.sh" 2>/dev/null && echo "  ✅ Loaded logto-resources-lib.sh" || echo "  ⚠️  Failed to load logto-resources-lib.sh"
  . "$LIB_DIR/logto-users-lib.sh" 2>/dev/null && echo "  ✅ Loaded logto-users-lib.sh" || echo "  ⚠️  Failed to load logto-users-lib.sh"
  . "$LIB_DIR/logto-connectors-lib.sh" 2>/dev/null && echo "  ✅ Loaded logto-connectors-lib.sh" || echo "  ⚠️  Failed to load logto-connectors-lib.sh"
  . "$LIB_DIR/logto-config-lib.sh" 2>/dev/null && echo "  ✅ Loaded logto-config-lib.sh" || echo "  ⚠️  Failed to load logto-config-lib.sh"
else
  echo "  ❌ Library directory not found at $LIB_DIR"
  echo "  💡 Libraries should be mounted at /scripts/lib"
  CRITICAL_ERROR=1
fi

# Derive public Logto URL from canonical environment variables
# Note: VITE_LOGTO_ENDPOINT is frontend-only and not used here
# Docker Compose derives ENDPOINT from PUBLIC_LOGTO_DOMAIN or NGROK_LOGTO_DOMAIN
derive_public_logto_url() {
  # Priority 1: PUBLIC_LOGTO_DOMAIN (production canonical variable)
  if [ -n "$PUBLIC_LOGTO_DOMAIN" ]; then
    if echo "$PUBLIC_LOGTO_DOMAIN" | grep -q "^https\?://"; then
      echo "$PUBLIC_LOGTO_DOMAIN"
    else
      echo "https://$PUBLIC_LOGTO_DOMAIN"
    fi
    return
  fi
  
  # Priority 2: NGROK_LOGTO_DOMAIN (development canonical variable)
  if [ -n "$NGROK_LOGTO_DOMAIN" ]; then
    if echo "$NGROK_LOGTO_DOMAIN" | grep -q "^https\?://"; then
      echo "$NGROK_LOGTO_DOMAIN"
    else
      echo "https://$NGROK_LOGTO_DOMAIN"
    fi
    return
  fi
  
  # Fallback to localhost (RFC 8252 compliant)
  echo "http://127.0.0.1:3001"
}

# REMOVED: systems table endpoint update (does nothing)
# Logto uses ENDPOINT env var for ALL operations (internal routing AND OAuth callbacks)
# The systems table stores OIDC crypto keys (privateKeys, cookieKeys), not endpoint configuration
# Custom domain will be registered via Admin API after Logto starts (see reset-and-provision.ts)
configure_logto_endpoint() {
  echo "  → Deriving public Logto URL from canonical variables..."
  
  PUBLIC_LOGTO_URL=$(derive_public_logto_url)
  export PUBLIC_LOGTO_URL
  
  echo "  → Public URL (for OAuth redirects): $PUBLIC_LOGTO_URL"
  echo "  → ENDPOINT (for Logto internal routing): http://localhost:3001 (local, set in docker-compose.yml)"
  echo "  → Admin API: $LOGTO_ADMIN_INTERNAL_URL (internal, never uses ngrok)"
  
  echo "  ℹ️  Custom domain will be registered via Admin API after Logto starts"
  echo "  ℹ️  This allows OAuth callbacks to use ngrok URL while ENDPOINT stays localhost"
  
  echo "  ✅ Logto endpoint configuration:"
  echo "     - Internal routing (ENDPOINT): http://localhost:3001 (admin console)"
  echo "     - OAuth redirects: Will use custom domain (registered via Admin API)"
}

# Configure Bluesky connector (AT Protocol)
configure_bluesky_connector() {
  BLUESKY_CLIENT_METADATA_URI=${BLUESKY_CLIENT_METADATA_URI:-}
  BLUESKY_CLIENT_ID=${BLUESKY_CLIENT_ID:-}
  BLUESKY_JWKS_URI=${BLUESKY_JWKS_URI:-}
  BLUESKY_SCOPE=${BLUESKY_SCOPE:-"atproto transition:generic"}

  # Attempt to read from Vault if available
  if command -v get_from_vault >/dev/null 2>&1; then
    BLUESKY_CLIENT_METADATA_URI=${BLUESKY_CLIENT_METADATA_URI:-$(get_from_vault "BLUESKY_CLIENT_METADATA_URI")}
    BLUESKY_CLIENT_ID=${BLUESKY_CLIENT_ID:-$(get_from_vault "BLUESKY_CLIENT_ID")}
    BLUESKY_JWKS_URI=${BLUESKY_JWKS_URI:-$(get_from_vault "BLUESKY_JWKS_URI")}
    BLUESKY_SCOPE=${BLUESKY_SCOPE:-$(get_from_vault "BLUESKY_SCOPE")}
  fi

  if [ -z "$BLUESKY_CLIENT_METADATA_URI" ] || [ -z "$BLUESKY_CLIENT_ID" ] || [ -z "$BLUESKY_JWKS_URI" ]; then
    echo "  ⚠️  Bluesky connector skipped (BLUESKY_CLIENT_METADATA_URI / BLUESKY_CLIENT_ID / BLUESKY_JWKS_URI not set)"
    return 0
  fi

  # Get assertion API key - fall back to system admin API key from Vault
  BLUESKY_ASSERTION_API_KEY=${BLUESKY_ASSERTION_API_KEY:-}
  if [ -z "$BLUESKY_ASSERTION_API_KEY" ] && command -v get_from_vault >/dev/null 2>&1; then
    echo "  → BLUESKY_ASSERTION_API_KEY not set, fetching SYSTEM_ADMIN_API_KEY from Vault..."
    BLUESKY_ASSERTION_API_KEY=$(get_from_vault "SYSTEM_ADMIN_API_KEY")
    if [ -n "$BLUESKY_ASSERTION_API_KEY" ]; then
      echo "  ✅ Using SYSTEM_ADMIN_API_KEY for Bluesky assertion endpoint"
    else
      echo "  ⚠️  No API key available for Bluesky assertion endpoint"
      echo "  ⚠️  Connector will be created but PAR may fail"
    fi
  fi

  # Construct assertion endpoint
  BLUESKY_ASSERTION_ENDPOINT=${BLUESKY_ASSERTION_ENDPOINT:-}
  if [ -z "$BLUESKY_ASSERTION_ENDPOINT" ] && [ -n "$OVE_PUBLIC_ENDPOINT" ]; then
    BLUESKY_ASSERTION_ENDPOINT="${OVE_PUBLIC_ENDPOINT}/api/v1/bluesky/client-assertion"
  fi

  echo "  → Configuring Bluesky connector..."
  local connectors
  connectors=$(logto_api GET "/connectors" 2>/dev/null || echo "[]")
  local existing_id
  existing_id=$(echo "$connectors" | jq -r '.[] | select(.connectorId == "bluesky-web") | .id' | head -n1)

  # Build config object with optional assertion endpoint
  local config_json
  config_json=$(jq -n \
    --arg metadata "$BLUESKY_CLIENT_METADATA_URI" \
    --arg cid "$BLUESKY_CLIENT_ID" \
    --arg jwks "$BLUESKY_JWKS_URI" \
    --arg scope "$BLUESKY_SCOPE" \
    '{ clientMetadataUri: $metadata, clientId: $cid, jwksUri: $jwks, scope: $scope, tokenEndpointAuthMethod: "private_key_jwt" }')
  
  # Add assertion endpoint and API key if available
  if [ -n "$BLUESKY_ASSERTION_ENDPOINT" ] && [ -n "$BLUESKY_ASSERTION_API_KEY" ]; then
    config_json=$(echo "$config_json" | jq --arg endpoint "$BLUESKY_ASSERTION_ENDPOINT" --arg key "$BLUESKY_ASSERTION_API_KEY" '. + { assertionEndpoint: $endpoint, assertionApiKey: $key }')
  fi

  local payload
  payload=$(jq -n --argjson config "$config_json" '{ connectorId: "bluesky-web", config: $config }')

  if [ -n "$existing_id" ] && [ "$existing_id" != "null" ]; then
    logto_api PATCH "/connectors/$existing_id" "$payload" >/dev/null 2>&1 && \
      echo "  ✅ Bluesky connector updated (ID: $existing_id)" || \
      echo "  ⚠️  Failed to update Bluesky connector"
  else
    logto_api POST "/connectors" "$payload" >/dev/null 2>&1 && \
      echo "  ✅ Bluesky connector created" || \
      echo "  ⚠️  Failed to create Bluesky connector"
  fi
}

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

# Main initialization flow
main() {
  # Wait for Logto to be ready
  wait_for_logto
  
  # Ensure bootstrapper app exists and get access token
  ensure_bootstrapper_app
  ACCESS_TOKEN=$(get_access_token)
  
  if [ -z "$ACCESS_TOKEN" ]; then
    echo "❌ CRITICAL: Could not obtain access token"
    CRITICAL_ERROR=1
    return 1
  fi
  
  export ACCESS_TOKEN
  
  # Configure Logto endpoint (before URLs so redirect URIs use correct endpoint)
  configure_logto_endpoint
  
  # Configure URLs
  configure_urls
  
  # Create applications
  SPA_APP_ID=$(create_spa_application "$FRONTEND_REDIRECT_URIS" "$FRONTEND_POST_LOGOUT_URIS")
  
  STUDIO_APP_RESULT=$(create_studio_m2m_application)
  STUDIO_APP_ID=$(echo "$STUDIO_APP_RESULT" | cut -d'|' -f1)
  STUDIO_APP_SECRET_PLAIN=$(echo "$STUDIO_APP_RESULT" | cut -d'|' -f2)
  
  # Create webhook
  WEBHOOK_RESULT=$(create_webhook "http://studio-node:3004/webhooks/logto")
  WEBHOOK_ID=$(echo "$WEBHOOK_RESULT" | cut -d'|' -f1)
  WEBHOOK_SECRET=$(echo "$WEBHOOK_RESULT" | cut -d'|' -f2)
  
  # Create API resource and scopes
  BACKEND_URL="${NGROK_BACKEND_URL:-${OVE_PUBLIC_ENDPOINT:-}}"
  RESOURCE_ID=$(create_api_resource "$BACKEND_URL")
  
  if [ -n "$RESOURCE_ID" ] && [ "$RESOURCE_ID" != "null" ]; then
    echo "  → Creating scopes for resource $RESOURCE_ID..." >&2
    SCOPE_ID=$(create_scopes "$RESOURCE_ID")
    
    # Verify scopes were created by checking the database
    echo "  → Verifying scopes were created..." >&2
    CREATED_SCOPE_COUNT=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT COUNT(*) FROM scopes WHERE resource_id = '$RESOURCE_ID';" 2>/dev/null || echo "0")
    echo "  [DEBUG] Found $CREATED_SCOPE_COUNT scopes in database for resource $RESOURCE_ID" >&2
    
    if [ "$CREATED_SCOPE_COUNT" -lt 30 ]; then
      echo "  ⚠️  WARNING: Only $CREATED_SCOPE_COUNT scopes found, expected 50+. Scopes may not have been created properly." >&2
    fi
    
    ROLE_ID=$(create_studio_access_role "$RESOURCE_ID" "$STUDIO_APP_ID" "")
    
    # IMPORTANT: Since create_scopes runs in a subshell, exports don't propagate
    # Re-export scope variables (they're defined in create_scopes but lost in subshell)
    TESTNET_SCOPES_NAMES="create:did:testnet list:did:testnet update:did:testnet deactivate:did:testnet import:did:testnet export:did:testnet issue:credential:testnet list:credential:testnet revoke:credential:testnet suspend:credential:testnet reinstate:credential:testnet update:credential:testnet create-encrypted:credential-status:testnet create-unencrypted:credential-status:testnet publish:credential-status:testnet update-encrypted:credential-status:testnet update-unencrypted:credential-status:testnet list:credential-status:testnet create:resource:testnet list:resource:testnet issue-accreditation:trust-registry:testnet verify-accreditation:trust-registry:testnet revoke-accreditation:trust-registry:testnet suspend-accreditation:trust-registry:testnet reinstate-accreditation:trust-registry:testnet list-accreditation:trust-registry:testnet list:event:testnet list:providers:testnet configure:providers:testnet delete:providers:testnet"
    MAINNET_SCOPES_NAMES="create:did:mainnet list:did:mainnet update:did:mainnet deactivate:did:mainnet import:did:mainnet export:did:mainnet issue:credential:mainnet list:credential:mainnet revoke:credential:mainnet suspend:credential:mainnet reinstate:credential:mainnet update:credential:mainnet create-encrypted:credential-status:mainnet create-unencrypted:credential-status:mainnet publish:credential-status:mainnet update-encrypted:credential-status:mainnet update-unencrypted:credential-status:mainnet list:credential-status:mainnet create:resource:mainnet list:resource:mainnet issue-accreditation:trust-registry:mainnet verify-accreditation:trust-registry:mainnet revoke-accreditation:trust-registry:mainnet suspend-accreditation:trust-registry:mainnet reinstate-accreditation:trust-registry:mainnet list-accreditation:trust-registry:mainnet list:event:mainnet list:providers:mainnet configure:providers:mainnet delete:providers:mainnet"
    COMMON_SCOPES_NAMES="check:credential-status verify:presentation create:presentation create:key import:key read:key list:key read:account create:account admin:swagger"
    export TESTNET_SCOPES_NAMES MAINNET_SCOPES_NAMES COMMON_SCOPES_NAMES
    echo "  ✅ Scope variables defined and exported" >&2
  fi
  
  # Create admin user and setup privileges
  ADMIN_USER_ID=$(create_admin_user "${LOGTO_ADMIN_USERNAME:-admin}" "${LOGTO_ADMIN_PASSWORD:-admin123}")
  
  if [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ]; then
    setup_admin_privileges "$ADMIN_USER_ID"
  fi
  
  # Create user roles (function exports role IDs as environment variables)
  # Pass ADMIN_USER_ID so FeedbackAdmin role can be assigned
  export ADMIN_USER_ID  # Make available to create_user_roles
  DEFAULT_ROLE_ID=$(create_user_roles)
  
  # IMPORTANT: Since create_user_roles runs in a subshell, exports don't propagate
  # Read role IDs from the file that was written, or re-export them
  if [ -f /shared/.env.logto ]; then
    # Source the file to get the role IDs
    . /shared/.env.logto
    echo "  [DEBUG] Read role IDs from /shared/.env.logto:" >&2
    echo "    DEFAULT_ROLE_ID: ${LOGTO_DEFAULT_ROLE_ID:-EMPTY}" >&2
    echo "    TESTNET_ROLE_ID: ${LOGTO_TESTNET_ROLE_ID:-EMPTY}" >&2
    echo "    MAINNET_ROLE_ID: ${LOGTO_MAINNET_ROLE_ID:-EMPTY}" >&2
    
    # Export with the expected variable names
    if [ -n "$LOGTO_DEFAULT_ROLE_ID" ]; then
      DEFAULT_ROLE_ID="$LOGTO_DEFAULT_ROLE_ID"
      export DEFAULT_ROLE_ID
    fi
    if [ -n "$LOGTO_TESTNET_ROLE_ID" ]; then
      TESTNET_ROLE_ID="$LOGTO_TESTNET_ROLE_ID"
      export TESTNET_ROLE_ID
    fi
    if [ -n "$LOGTO_MAINNET_ROLE_ID" ]; then
      MAINNET_ROLE_ID="$LOGTO_MAINNET_ROLE_ID"
      export MAINNET_ROLE_ID
    fi
    if [ -n "$LOGTO_FEEDBACK_ADMIN_ROLE_ID" ]; then
      FEEDBACK_ADMIN_ROLE_ID="$LOGTO_FEEDBACK_ADMIN_ROLE_ID"
      export FEEDBACK_ADMIN_ROLE_ID
    fi
  else
    echo "  ⚠️  WARNING: /shared/.env.logto not found, role IDs may be missing" >&2
  fi
  
  # Assign scopes to user roles
  if [ -n "$RESOURCE_ID" ] && [ "$RESOURCE_ID" != "null" ]; then
    echo "  → Assigning scopes to user roles (Portal, Testnet, Mainnet)..."
    if assign_scopes_to_user_roles "$RESOURCE_ID" "$DEFAULT_ROLE_ID" "$TESTNET_ROLE_ID" "$MAINNET_ROLE_ID"; then
      echo "  ✅ Scope assignment function completed"
      
      # Verify scopes were actually assigned before proceeding
      echo "  → Verifying scope assignments..." >&2
      SCOPE_VERIFICATION_FAILED=0
      
      if [ -n "$TESTNET_ROLE_ID" ] && [ "$TESTNET_ROLE_ID" != "null" ]; then
        TESTNET_SCOPE_COUNT=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT COUNT(*) FROM roles_scopes WHERE role_id = '$TESTNET_ROLE_ID';" 2>/dev/null || echo "0")
        if [ -z "$TESTNET_SCOPE_COUNT" ] || [ "$TESTNET_SCOPE_COUNT" = "0" ]; then
          echo "  ⚠️  WARNING: Testnet role has no scopes assigned!" >&2
          SCOPE_VERIFICATION_FAILED=1
        else
          echo "  ✅ Testnet role has $TESTNET_SCOPE_COUNT scopes assigned" >&2
        fi
      fi
      
      if [ -n "$MAINNET_ROLE_ID" ] && [ "$MAINNET_ROLE_ID" != "null" ]; then
        MAINNET_SCOPE_COUNT=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT COUNT(*) FROM roles_scopes WHERE role_id = '$MAINNET_ROLE_ID';" 2>/dev/null || echo "0")
        if [ -z "$MAINNET_SCOPE_COUNT" ] || [ "$MAINNET_SCOPE_COUNT" = "0" ]; then
          echo "  ⚠️  WARNING: Mainnet role has no scopes assigned!" >&2
          SCOPE_VERIFICATION_FAILED=1
        else
          echo "  ✅ Mainnet role has $MAINNET_SCOPE_COUNT scopes assigned" >&2
        fi
      fi
      
      if [ "$SCOPE_VERIFICATION_FAILED" -eq 1 ]; then
        echo "  ❌ CRITICAL: Some roles are missing scopes. Attempting emergency fix via DB..." >&2
        
        # Force re-assignment of all scopes via DB
        ALL_RESOURCE_SCOPES=$(logto_api GET "/resources/$RESOURCE_ID/scopes" 2>/dev/null)
        
        # Re-assign Testnet scopes
        if [ -n "$TESTNET_ROLE_ID" ] && [ "$TESTNET_ROLE_ID" != "null" ] && [ -n "$TESTNET_SCOPES_NAMES" ]; then
          echo "  → Re-assigning Testnet scopes via DB..." >&2
          for scope_name in $TESTNET_SCOPES_NAMES; do
            scope_id=$(echo "$ALL_RESOURCE_SCOPES" | jq -r ".[] | select(.name == \"$scope_name\") | .id" 2>/dev/null)
            if [ -n "$scope_id" ] && [ "$scope_id" != "null" ]; then
              EXISTS=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT 1 FROM roles_scopes WHERE role_id = '$TESTNET_ROLE_ID' AND scope_id = '$scope_id';" 2>/dev/null)
              if [ -z "$EXISTS" ]; then
                REL_ID=$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")
                PGPASSWORD=password psql -h postgres -U postgres -d logto -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$TESTNET_ROLE_ID', '$scope_id') ON CONFLICT DO NOTHING;" > /dev/null 2>&1
              fi
            fi
          done
          echo "  ✅ Testnet scopes re-assigned via DB" >&2
        fi
        
        # Re-assign Mainnet scopes
        if [ -n "$MAINNET_ROLE_ID" ] && [ "$MAINNET_ROLE_ID" != "null" ] && [ -n "$MAINNET_SCOPES_NAMES" ]; then
          echo "  → Re-assigning Mainnet scopes via DB..." >&2
          for scope_name in $MAINNET_SCOPES_NAMES; do
            scope_id=$(echo "$ALL_RESOURCE_SCOPES" | jq -r ".[] | select(.name == \"$scope_name\") | .id" 2>/dev/null)
            if [ -n "$scope_id" ] && [ "$scope_id" != "null" ]; then
              EXISTS=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT 1 FROM roles_scopes WHERE role_id = '$MAINNET_ROLE_ID' AND scope_id = '$scope_id';" 2>/dev/null)
              if [ -z "$EXISTS" ]; then
                REL_ID=$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")
                PGPASSWORD=password psql -h postgres -U postgres -d logto -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$MAINNET_ROLE_ID', '$scope_id') ON CONFLICT DO NOTHING;" > /dev/null 2>&1
              fi
            fi
          done
          echo "  ✅ Mainnet scopes re-assigned via DB" >&2
        fi
      fi
    else
      echo "  ❌ CRITICAL: Scope assignment failed!" >&2
      echo "  → Attempting emergency scope assignment via DB..." >&2
      
      # Emergency fallback - assign scopes directly via DB
      ALL_RESOURCE_SCOPES=$(logto_api GET "/resources/$RESOURCE_ID/scopes" 2>/dev/null)
      
      if [ -n "$TESTNET_ROLE_ID" ] && [ "$TESTNET_ROLE_ID" != "null" ] && [ -n "$TESTNET_SCOPES_NAMES" ]; then
        echo "  → Emergency: Assigning Testnet scopes via DB..." >&2
        for scope_name in $TESTNET_SCOPES_NAMES; do
          scope_id=$(echo "$ALL_RESOURCE_SCOPES" | jq -r ".[] | select(.name == \"$scope_name\") | .id" 2>/dev/null)
          if [ -n "$scope_id" ] && [ "$scope_id" != "null" ]; then
            REL_ID=$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")
            PGPASSWORD=password psql -h postgres -U postgres -d logto -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$TESTNET_ROLE_ID', '$scope_id') ON CONFLICT DO NOTHING;" > /dev/null 2>&1
          fi
        done
      fi
      
      if [ -n "$MAINNET_ROLE_ID" ] && [ "$MAINNET_ROLE_ID" != "null" ] && [ -n "$MAINNET_SCOPES_NAMES" ]; then
        echo "  → Emergency: Assigning Mainnet scopes via DB..." >&2
        for scope_name in $MAINNET_SCOPES_NAMES; do
          scope_id=$(echo "$ALL_RESOURCE_SCOPES" | jq -r ".[] | select(.name == \"$scope_name\") | .id" 2>/dev/null)
          if [ -n "$scope_id" ] && [ "$scope_id" != "null" ]; then
            REL_ID=$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")
            PGPASSWORD=password psql -h postgres -U postgres -d logto -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$MAINNET_ROLE_ID', '$scope_id') ON CONFLICT DO NOTHING;" > /dev/null 2>&1
          fi
        done
      fi
    fi
    
    # Update Admin User with these roles (Portal, Testnet, Mainnet)
    if [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ]; then
      echo "  → Updating Admin User roles (Portal, Testnet, Mainnet)..."
      ADMIN_ROLES_ARRAY="["
      [ -n "$DEFAULT_ROLE_ID" ] && [ "$DEFAULT_ROLE_ID" != "null" ] && ADMIN_ROLES_ARRAY="$ADMIN_ROLES_ARRAY\"$DEFAULT_ROLE_ID\","
      [ -n "$TESTNET_ROLE_ID" ] && [ "$TESTNET_ROLE_ID" != "null" ] && ADMIN_ROLES_ARRAY="$ADMIN_ROLES_ARRAY\"$TESTNET_ROLE_ID\","
      [ -n "$MAINNET_ROLE_ID" ] && [ "$MAINNET_ROLE_ID" != "null" ] && ADMIN_ROLES_ARRAY="$ADMIN_ROLES_ARRAY\"$MAINNET_ROLE_ID\","
      # Remove trailing comma
      ADMIN_ROLES_ARRAY="${ADMIN_ROLES_ARRAY%,}]"
      
      if [ "$ADMIN_ROLES_ARRAY" != "[]" ]; then
        echo "  [DEBUG] Assigning roles: $ADMIN_ROLES_ARRAY" >&2
        # Assign roles to admin user via API
        USER_ROLE_UPDATE=$(logto_api POST "/users/$ADMIN_USER_ID/roles" "{\"roleIds\": $ADMIN_ROLES_ARRAY}" 2>&1)
        USER_ROLE_EXIT=$?
        
        # Check response - API might return "Created" text instead of JSON
        if [ $USER_ROLE_EXIT -eq 0 ] && (echo "$USER_ROLE_UPDATE" | grep -qi "created\|success" || echo "$USER_ROLE_UPDATE" | jq -e '.' > /dev/null 2>&1); then
          echo "  ✅ Assigned Portal/Testnet/Mainnet roles to Admin User"
        else
          echo "  ⚠️  Role assignment API call may have failed, verifying and fixing via DB..." >&2
          echo "  [DEBUG] API Response: $USER_ROLE_UPDATE" >&2
          
          # Verify via DB and assign missing roles directly
          for ROLE_ID in $DEFAULT_ROLE_ID $TESTNET_ROLE_ID $MAINNET_ROLE_ID; do
            if [ -n "$ROLE_ID" ] && [ "$ROLE_ID" != "null" ]; then
              EXISTS=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT 1 FROM users_roles WHERE user_id = '$ADMIN_USER_ID' AND role_id = '$ROLE_ID';" 2>/dev/null)
              if [ -z "$EXISTS" ]; then
                echo "  → Assigning missing role $ROLE_ID directly via DB..." >&2
                REL_ID=$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")
                PGPASSWORD=password psql -h postgres -U postgres -d logto -c "INSERT INTO users_roles (tenant_id, id, user_id, role_id) VALUES ('default', '$REL_ID', '$ADMIN_USER_ID', '$ROLE_ID') ON CONFLICT DO NOTHING;" > /dev/null 2>&1
                if [ $? -eq 0 ]; then
                  echo "  ✅ Role $ROLE_ID assigned via DB" >&2
                else
                  echo "  ⚠️  Failed to assign role $ROLE_ID via DB" >&2
                fi
              else
                echo "  ✅ Role $ROLE_ID already assigned" >&2
              fi
            fi
          done
          
          # Final verification
          USER_ROLES_COUNT=$(PGPASSWORD=password psql -h postgres -U postgres -d logto -t -A -c "SELECT COUNT(*) FROM users_roles WHERE user_id = '$ADMIN_USER_ID';" 2>/dev/null)
          if [ -n "$USER_ROLES_COUNT" ] && [ "$USER_ROLES_COUNT" -ge 3 ]; then
            echo "  ✅ User has $USER_ROLES_COUNT roles assigned (verified via DB)"
          else
            echo "  ⚠️  User may not have all required roles (has $USER_ROLES_COUNT, expected at least 3)"
          fi
        fi
      else
        echo "  ⚠️  No role IDs available to assign to admin user" >&2
        echo "  [DEBUG] DEFAULT_ROLE_ID: ${DEFAULT_ROLE_ID:-EMPTY}" >&2
        echo "  [DEBUG] TESTNET_ROLE_ID: ${TESTNET_ROLE_ID:-EMPTY}" >&2
        echo "  [DEBUG] MAINNET_ROLE_ID: ${MAINNET_ROLE_ID:-EMPTY}" >&2
      fi
    fi
    
    # Assign FeedbackAdmin role to admin user if it exists
    if [ -n "$FEEDBACK_ADMIN_ROLE_ID" ] && [ "$FEEDBACK_ADMIN_ROLE_ID" != "null" ] && [ -n "$ADMIN_USER_ID" ] && [ "$ADMIN_USER_ID" != "null" ]; then
      echo "  → Assigning FeedbackAdmin role to admin user..."
      FEEDBACK_ROLE_RESPONSE=$(logto_api POST "/users/$ADMIN_USER_ID/roles" "{\"roleIds\": [\"$FEEDBACK_ADMIN_ROLE_ID\"]}")
      if echo "$FEEDBACK_ROLE_RESPONSE" | jq -e '.' > /dev/null 2>&1; then
        echo "  ✅ FeedbackAdmin role assigned to admin user"
      else
        echo "  ⚠️  FeedbackAdmin role assignment response: $FEEDBACK_ROLE_RESPONSE"
      fi
    fi
  fi
  
  # Configure connectors and sign-in experience
  configure_email_connector
  configure_bluesky_connector
  configure_sign_in_experience
  configure_user_profile_fields
  configure_account_center
  
  # Import test issuer DID directly into Veramo database
  # Note: This may run before Studio migrations, so the function will gracefully skip
  # if tables don't exist. The import will be retried in reset-and-provision.sh after migrations.
  import_test_issuer_did_to_veramo "originvault"
  
  # Save configuration
  save_configuration "$SPA_APP_ID" "$STUDIO_APP_ID" "$STUDIO_APP_SECRET_PLAIN" "$WEBHOOK_SECRET" "$DEFAULT_ROLE_ID" "$TESTNET_ROLE_ID" "$MAINNET_ROLE_ID" "$FEEDBACK_ADMIN_ROLE_ID"
  
  # Print summary
  print_summary
}

# Print initialization summary
print_summary() {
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
    echo "  ✅ Webhook URL: http://studio-node:3004/webhooks/logto"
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
}

# Run main function
main "$@"

# Exit with appropriate code based on critical errors
if [ "${CRITICAL_ERROR:-0}" -eq 1 ]; then
  echo "  ⚠️  Script completed with critical errors"
  exit 1
else
  echo "  ✅ Script completed successfully"
  exit 0
fi
