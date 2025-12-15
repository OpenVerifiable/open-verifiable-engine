#!/bin/sh
set -e

echo "🔧 Studio startup - loading configuration..."

# Docker-compose sets env vars but when we use them in a startup script,
# they should already be available. Let's check:
echo "  [DEBUG] Initial COOKIE_SECRET: ${COOKIE_SECRET:-(not set)}"
echo "  [DEBUG] Initial ENABLE_EXTERNAL_DB: ${ENABLE_EXTERNAL_DB:-(not set)}"

# Load from Vault using HTTP API (vault CLI not available in Studio container)
export VAULT_ADDR="${VAULT_ADDR:-http://vault:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"

# Helper functions for Vault access (defined before use)
get_vault() {
  local var_name="$1"
  
  # Try to get all data from the public path (where we store most config)
  # Vault KV v2 API returns: {"data":{"data":{"KEY":"value",...}}}
  response=$(wget -qO- --header="X-Vault-Token: $VAULT_TOKEN" "$VAULT_ADDR/v1/kv/data/ove/config/public" 2>/dev/null || echo "")
  
  # Extract value from .data.data object
  # Try with jq first if available, otherwise use grep
  if command -v jq >/dev/null 2>&1; then
    result=$(echo "$response" | jq -r ".data.data.\"$var_name\" // empty" 2>/dev/null)
  else
    # Fallback: extract using grep (look for "KEY":"value" in the data section)
    result=$(echo "$response" | grep -o "\"$var_name\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" | sed 's/.*"\([^"]*\)".*/\1/' || echo "")
  fi
  
  # If still empty, try the secret path
  if [ -z "$result" ] || [ "$result" = "null" ]; then
    response=$(wget -qO- --header="X-Vault-Token: $VAULT_TOKEN" "$VAULT_ADDR/v1/kv/data/ove/config" 2>/dev/null || echo "")
    if command -v jq >/dev/null 2>&1; then
      result=$(echo "$response" | jq -r ".data.data.\"$var_name\" // empty" 2>/dev/null)
    else
      result=$(echo "$response" | grep -o "\"$var_name\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" | sed 's/.*"\([^"]*\)".*/\1/' || echo "")
    fi
  fi
  
  echo "$result"
}

# Helper function to get value from Vault secret path only
get_vault_secret() {
  local var_name="$1"
  response=$(wget -qO- --header="X-Vault-Token: $VAULT_TOKEN" "$VAULT_ADDR/v1/kv/data/ove/config" 2>/dev/null || echo "")
  result=$(echo "$response" | grep -o "\"$var_name\":\"[^\"]*\"" | cut -d'"' -f4)
  echo "$result"
}

if [ -n "$VAULT_ADDR" ] && [ -n "$VAULT_TOKEN" ]; then
  echo "  → Loading secrets from Vault via HTTP API..."
  
  # Load Stripe (only if configured)
  STRIPE_SECRET_KEY=$(get_vault "STRIPE_SECRET_KEY")
  STRIPE_WEBHOOK_SECRET=$(get_vault "STRIPE_WEBHOOK_SECRET")
  STRIPE_BUILD_PLAN_ID=$(get_vault "STRIPE_BUILD_PLAN_ID")
  STRIPE_TEST_PLAN_ID=$(get_vault "STRIPE_TEST_PLAN_ID")
  STRIPE_ENABLED=$(get_vault "STRIPE_ENABLED")
  
  if [ -n "$STRIPE_SECRET_KEY" ]; then
    export STRIPE_SECRET_KEY
    export STRIPE_WEBHOOK_SECRET
    export STRIPE_BUILD_PLAN_ID
    export STRIPE_TEST_PLAN_ID
    export STRIPE_ENABLED
    echo "  ✓ Stripe configuration loaded from Vault"
  else
    echo "  ℹ️ Stripe not configured in Vault (fallback customer creation will be used)"
  fi
  
  # Load Studio config (required)
  APPLICATION_BASE_URL=$(get_vault "APPLICATION_BASE_URL")
  CORS_ALLOWED_ORIGINS=$(get_vault "CORS_ALLOWED_ORIGINS")
  CHEQD_ISSUER_DID=$(get_vault "CHEQD_ISSUER_DID")
  ENABLE_AUTHENTICATION=$(get_vault "ENABLE_AUTHENTICATION")
  LOGTO_DEFAULT_RESOURCE_URL_VAULT=$(get_vault "LOGTO_DEFAULT_RESOURCE_URL")
  LOGTO_MANAGEMENT_API_VAULT=$(get_vault "LOGTO_MANAGEMENT_API")
  # Role IDs loaded later after /shared/.env.logto (see below)
  VITE_LOGTO_ENDPOINT_VAULT=$(get_vault "VITE_LOGTO_ENDPOINT")
  COOKIE_SECRET_VAULT=$(get_vault "COOKIE_SECRET")
  
  # Load system admin customer ID
  SYSTEM_ADMIN_CUSTOMER_ID=$(get_vault "SYSTEM_ADMIN_CUSTOMER_ID")
  
  # Load mainnet configuration
  MAINNET_RPC_URL=$(get_vault "MAINNET_RPC_URL")
  MAINNET_MINIMUM_BALANCE=$(get_vault "MAINNET_MINIMUM_BALANCE")
  
  # Load M2M credentials from Vault (secret path)
  LOGTO_M2M_APP_ID_VAULT=$(get_vault_secret "LOGTO_M2M_APP_ID")
  LOGTO_M2M_APP_SECRET_VAULT=$(get_vault_secret "LOGTO_M2M_APP_SECRET")
  LOGTO_APP_ID_VAULT=$(get_vault_secret "LOGTO_APP_ID")
  LOGTO_APP_SECRET_VAULT=$(get_vault_secret "LOGTO_APP_SECRET")
  LOGTO_WEBHOOK_SECRET_VAULT=$(get_vault_secret "LOGTO_WEBHOOK_SECRET")
  
  # Debug: Check if webhook secret was found
  if [ -n "$LOGTO_WEBHOOK_SECRET_VAULT" ]; then
    echo "  [DEBUG] LOGTO_WEBHOOK_SECRET from Vault: ${LOGTO_WEBHOOK_SECRET_VAULT:0:16}... (${#LOGTO_WEBHOOK_SECRET_VAULT} chars)"
  else
    echo "  [DEBUG] ⚠️  LOGTO_WEBHOOK_SECRET not found in Vault at kv/data/ove/config"
    echo "  [DEBUG] Attempting to read raw Vault response for debugging..."
    response_debug=$(wget -qO- --header="X-Vault-Token: $VAULT_TOKEN" "$VAULT_ADDR/v1/kv/data/ove/config" 2>/dev/null || echo "")
    if [ -n "$response_debug" ]; then
      echo "  [DEBUG] Vault response (first 200 chars): ${response_debug:0:200}..."
      # Check if LOGTO_WEBHOOK_SECRET key exists in response
      if echo "$response_debug" | grep -q "LOGTO_WEBHOOK_SECRET"; then
        echo "  [DEBUG] ✓ LOGTO_WEBHOOK_SECRET key found in Vault response"
        # Try to extract it manually
        manual_extract=$(echo "$response_debug" | grep -o "\"LOGTO_WEBHOOK_SECRET\":\"[^\"]*\"" | cut -d'"' -f4)
        if [ -n "$manual_extract" ]; then
          echo "  [DEBUG] ✓ Manually extracted: ${manual_extract:0:16}... (${#manual_extract} chars)"
          LOGTO_WEBHOOK_SECRET_VAULT="$manual_extract"
        else
          echo "  [DEBUG] ✗ Failed to extract value even though key exists"
        fi
      else
        echo "  [DEBUG] ✗ LOGTO_WEBHOOK_SECRET key NOT found in Vault response"
      fi
    else
      echo "  [DEBUG] ✗ Failed to get Vault response"
    fi
  fi
  
  echo "  [DEBUG] COOKIE_SECRET from docker-compose: ${COOKIE_SECRET:-(empty)}"
  echo "  [DEBUG] COOKIE_SECRET from Vault: ${COOKIE_SECRET_VAULT:-(empty)}"
  
  # Set defaults if Vault didn't have values
  export APPLICATION_BASE_URL="${APPLICATION_BASE_URL:-http://localhost:3003}"
  export CORS_ALLOWED_ORIGINS="${CORS_ALLOWED_ORIGINS:-http://localhost:5173,http://put.localhost}"
  export ENABLE_AUTHENTICATION="${ENABLE_AUTHENTICATION:-true}"
  
  # Set LOGTO_DEFAULT_RESOURCE_URL - this should be the Management API resource URL
  # Studio uses this resource to authenticate with Logto's Management API
  # Default is https://default.logto.app/api (standard Management API resource)
  if [ -n "$LOGTO_DEFAULT_RESOURCE_URL_VAULT" ]; then
    export LOGTO_DEFAULT_RESOURCE_URL="$LOGTO_DEFAULT_RESOURCE_URL_VAULT"
    echo "  [DEBUG] LOGTO_DEFAULT_RESOURCE_URL from Vault: $LOGTO_DEFAULT_RESOURCE_URL"
  else
    # Default to Management API resource URL
    export LOGTO_DEFAULT_RESOURCE_URL="https://default.logto.app/api"
    echo "  [DEBUG] LOGTO_DEFAULT_RESOURCE_URL using default (Management API): $LOGTO_DEFAULT_RESOURCE_URL"
  fi
  
  # Set LOGTO_MANAGEMENT_API - should match LOGTO_DEFAULT_RESOURCE_URL
  # This is the Management API endpoint Studio uses for M2M authentication
  if [ -n "$LOGTO_MANAGEMENT_API_VAULT" ]; then
    export LOGTO_MANAGEMENT_API="$LOGTO_MANAGEMENT_API_VAULT"
    echo "  [DEBUG] LOGTO_MANAGEMENT_API from Vault: $LOGTO_MANAGEMENT_API"
  else
    # Default to Management API URL (same as LOGTO_DEFAULT_RESOURCE_URL)
    export LOGTO_MANAGEMENT_API="https://default.logto.app/api"
    echo "  [DEBUG] LOGTO_MANAGEMENT_API using default: $LOGTO_MANAGEMENT_API"
  fi
  
  # Set COOKIE_SECRET from Vault if available, otherwise use docker-compose value or fallback
  if [ -n "$COOKIE_SECRET_VAULT" ]; then
    export COOKIE_SECRET="$COOKIE_SECRET_VAULT"
    echo "  [DEBUG] Using COOKIE_SECRET from Vault"
  elif [ -n "$COOKIE_SECRET" ]; then
    export COOKIE_SECRET
    echo "  [DEBUG] Using COOKIE_SECRET from docker-compose"
  else
    # Fallback to hardcoded value for dev-cluster
    export COOKIE_SECRET="super-secret-cookie-key-for-development-only"
    echo "  [DEBUG] Using fallback COOKIE_SECRET (dev-cluster default)"
  fi
  
  if [ -n "$CHEQD_ISSUER_DID" ]; then
    export CHEQD_ISSUER_DID
  fi
  
  # Export system admin customer ID if available
  if [ -n "$SYSTEM_ADMIN_CUSTOMER_ID" ]; then
    export SYSTEM_ADMIN_CUSTOMER_ID
    echo "  ✓ System admin customer ID loaded: ${SYSTEM_ADMIN_CUSTOMER_ID:0:8}..."
  fi
  
  # Export mainnet configuration if available
  if [ -n "$MAINNET_RPC_URL" ]; then
    export MAINNET_RPC_URL
    echo "  [DEBUG] MAINNET_RPC_URL from Vault: $MAINNET_RPC_URL"
  fi
  if [ -n "$MAINNET_MINIMUM_BALANCE" ]; then
    export MAINNET_MINIMUM_BALANCE
    echo "  [DEBUG] MAINNET_MINIMUM_BALANCE from Vault: $MAINNET_MINIMUM_BALANCE"
  fi
  
  # Load cosmos payer seed from Vault (secret path)
  COSMOS_PAYER_SEED_VAULT=$(get_vault_secret "COSMOS_PAYER_SEED")
  if [ -n "$COSMOS_PAYER_SEED_VAULT" ]; then
    export COSMOS_PAYER_SEED="$COSMOS_PAYER_SEED_VAULT"
    echo "  [DEBUG] COSMOS_PAYER_SEED from Vault: ${COSMOS_PAYER_SEED:0:10}..."
  fi
  
  # Role IDs loaded later after /shared/.env.logto (see below)
  
  # Export M2M credentials from Vault if available (fallback if not in shared file)
  if [ -n "$LOGTO_M2M_APP_ID_VAULT" ]; then
    export LOGTO_M2M_APP_ID="$LOGTO_M2M_APP_ID_VAULT"
    echo "  [DEBUG] LOGTO_M2M_APP_ID from Vault: ${LOGTO_M2M_APP_ID:0:10}..."
  fi
  if [ -n "$LOGTO_M2M_APP_SECRET_VAULT" ]; then
    export LOGTO_M2M_APP_SECRET="$LOGTO_M2M_APP_SECRET_VAULT"
    echo "  [DEBUG] LOGTO_M2M_APP_SECRET from Vault: ${LOGTO_M2M_APP_SECRET:0:10}..."
  fi
  if [ -n "$LOGTO_APP_ID_VAULT" ] && [ "$LOGTO_APP_ID_VAULT" != "null" ]; then
    export LOGTO_APP_ID="$LOGTO_APP_ID_VAULT"
    echo "  [DEBUG] LOGTO_APP_ID from Vault: ${LOGTO_APP_ID:0:10}..."
  fi
  if [ -n "$LOGTO_APP_SECRET_VAULT" ] && [ "$LOGTO_APP_SECRET_VAULT" != "null" ]; then
    export LOGTO_APP_SECRET="$LOGTO_APP_SECRET_VAULT"
    echo "  [DEBUG] LOGTO_APP_SECRET from Vault: ${LOGTO_APP_SECRET:0:10}..."
  fi
  if [ -n "$LOGTO_WEBHOOK_SECRET_VAULT" ]; then
    export LOGTO_WEBHOOK_SECRET="$LOGTO_WEBHOOK_SECRET_VAULT"
    echo "  [DEBUG] ✓ LOGTO_WEBHOOK_SECRET exported: ${LOGTO_WEBHOOK_SECRET:0:16}... (${#LOGTO_WEBHOOK_SECRET} chars)"
  else
    echo "  [DEBUG] ⚠️  LOGTO_WEBHOOK_SECRET not set - webhook signature verification will fail"
    echo "  [DEBUG] Check that the secret is stored in Vault at kv/data/ove/config with key LOGTO_WEBHOOK_SECRET"
  fi
  
  echo "  ✓ Studio configuration loaded (ENABLE_AUTHENTICATION=$ENABLE_AUTHENTICATION)"
fi

# Wait for and load Logto config from shared file first
echo "  → Waiting for Logto configuration..."
while [ ! -f /shared/.env.logto ]; do 
  sleep 2
done

# 1) Load /shared/.env.logto
if [ -f /shared/.env.logto ]; then
  echo "  [DEBUG] Loading /shared/.env.logto"
  set -a
  . /shared/.env.logto
  set +a
  echo "  ✓ Loaded config from /shared/.env.logto"
fi

# 2) Load from Vault (get_vault should read kv/ove/config/public)
# Override shared file values with Vault values (Vault is source of truth)
LOGTO_DEFAULT_ROLE_ID_VAULT=$(get_vault "LOGTO_DEFAULT_ROLE_ID")
if [ -n "$LOGTO_DEFAULT_ROLE_ID_VAULT" ]; then
  export LOGTO_DEFAULT_ROLE_ID="$LOGTO_DEFAULT_ROLE_ID_VAULT"
  echo "  [DEBUG] LOGTO_DEFAULT_ROLE_ID from Vault: $LOGTO_DEFAULT_ROLE_ID"
fi

LOGTO_TESTNET_ROLE_ID_VAULT=$(get_vault "LOGTO_TESTNET_ROLE_ID")
[ -n "$LOGTO_TESTNET_ROLE_ID_VAULT" ] && export LOGTO_TESTNET_ROLE_ID="$LOGTO_TESTNET_ROLE_ID_VAULT"

LOGTO_MAINNET_ROLE_ID_VAULT=$(get_vault "LOGTO_MAINNET_ROLE_ID")
[ -n "$LOGTO_MAINNET_ROLE_ID_VAULT" ] && export LOGTO_MAINNET_ROLE_ID="$LOGTO_MAINNET_ROLE_ID_VAULT"

# Also override other Logto vars from Vault if present
LOGTO_ENDPOINT_VAULT=$(get_vault "LOGTO_ENDPOINT")
[ -n "$LOGTO_ENDPOINT_VAULT" ] && export LOGTO_ENDPOINT="$LOGTO_ENDPOINT_VAULT"

LOGTO_ISSUER_VAULT=$(get_vault "LOGTO_ISSUER")
[ -n "$LOGTO_ISSUER_VAULT" ] && export LOGTO_ISSUER="$LOGTO_ISSUER_VAULT"

echo "  [DEBUG] COOKIE_SECRET after config load: ${COOKIE_SECRET:-(empty)}"
echo "  [DEBUG] LOGTO_M2M_APP_ID=${LOGTO_M2M_APP_ID:-(not set)}"
echo "  [DEBUG] LOGTO_M2M_APP_SECRET=${LOGTO_M2M_APP_SECRET:+(set)}${LOGTO_M2M_APP_SECRET:-(not set)}"
echo "  ✓ Logto config loaded"

echo "✅ Configuration complete, starting Studio..."
echo "  [DEBUG] Effective LOGTO_DEFAULT_ROLE_ID: ${LOGTO_DEFAULT_ROLE_ID:-<unset>}"
echo "  [DEBUG] Effective LOGTO_APP_ID: ${LOGTO_APP_ID:-<unset>}"
exec npm start

