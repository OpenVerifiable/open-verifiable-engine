#!/bin/sh
# Logto API Helper Functions
# Provides core API interaction functions for Logto initialization

# Helper function to make API calls with logging
logto_api() {
  local method=$1
  local endpoint=$2
  local data=$3
  
  # ACCESS_TOKEN must be set by caller
  if [ -z "$ACCESS_TOKEN" ]; then
    echo "  [API] ❌ ERROR: ACCESS_TOKEN not set" >&2
    return 1
  fi
  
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
  
  http_code=$(echo "$response" | tail -n1 2>/dev/null | grep -E '^[0-9]{3}$' || echo "000")
  body=$(echo "$response" | sed '$d' 2>/dev/null || echo "")
  
  # Validate http_code is a number
  if ! echo "$http_code" | grep -qE '^[0-9]{3}$'; then
    http_code="000"
  fi
  
  echo "  [API] Response: HTTP $http_code" >&2
  if [ "$http_code" != "000" ] && [ "$http_code" -ge 400 ] 2>/dev/null; then
    echo "  [API] ❌ Error body: $body" >&2
  elif [ "$http_code" != "000" ] && [ "$http_code" -ge 200 ] && [ "$http_code" -lt 300 ] 2>/dev/null; then
    echo "  [API] ✅ Success" >&2
  fi
  
  # Log response body for debugging (truncate if too long)
  body_len=${#body}
  if [ "$body_len" -lt 500 ]; then
    echo "  [API] Response body: $body" >&2 || true
  else
    truncated_body=$(echo "$body" | head -c 200) || truncated_body="${body%??????????????????????????????????????????????????????????????????????????????????????????????????}"
    echo "  [API] Response body: ${truncated_body}... (truncated)" >&2 || true
  fi
  
  echo "$body"
}

# Vault configuration
export VAULT_ADDR="${VAULT_ADDR:-http://vault:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"

# Helper function to upsert a key-value pair into a Vault secret
vault_upsert() {
  local path="$1"   # e.g. "ove/config/public"
  local key="$2"    # e.g. "LOGTO_DEFAULT_ROLE_ID"
  local value="$3"  # e.g. "mzrjz6ixzqu8ee3oc6moi"
  
  # Read existing (if missing, default to {})
  local existing
  existing=$(curl -s -H "X-Vault-Token: $VAULT_TOKEN" \
    "$VAULT_ADDR/v1/kv/data/$path" | jq -r '.data.data // {}' 2>/dev/null)
  [ -z "$existing" ] && existing="{}"
  
  # Merge new key
  local merged
  merged=$(echo "$existing" | jq -c --arg k "$key" --arg v "$value" '. + {($k): $v}')
  
  # Write back
  curl -s -X PUT "$VAULT_ADDR/v1/kv/data/$path" \
    -H "X-Vault-Token: $VAULT_TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"data\": $merged}" > /dev/null
}

# Wait for Logto to be fully ready
wait_for_logto() {
  local max_attempts=${1:-90}
  
  echo "Waiting for Logto API..."
  for i in $(seq 1 $max_attempts); do
    if wget -q -O- http://logto:3001/oidc/.well-known/openid-configuration > /dev/null 2>&1; then
      echo "✅ Logto is ready"
      break
    fi
    if [ $i -eq $max_attempts ]; then
      echo "⚠️  Logto may not be fully ready, continuing anyway..."
    fi
    sleep 2
  done
  
  sleep 10  # Extra wait for full initialization
}

# Helper function to check if Studio is ready
wait_for_studio() {
  local max_attempts=${1:-30}
  local studio_url="${2:-http://studio:3000}"
  
  echo "  → Waiting for Studio to be ready..."
  echo "  [DEBUG] Checking Studio at: $studio_url/swagger (no auth required)"
  for i in $(seq 1 $max_attempts); do
    echo "  [DEBUG] Attempt $i/$max_attempts..."
    # Use /swagger endpoint which is in pathSkip (no auth required)
    if curl -s -f "$studio_url/swagger" > /dev/null 2>&1; then
      echo "  ✅ Studio is ready at $studio_url"
      return 0
    fi
    
    if [ $i -eq $max_attempts ]; then
      echo "  ⚠️  Studio health check timeout after ${max_attempts} attempts"
      return 1
    fi
    sleep 2
  done
}

