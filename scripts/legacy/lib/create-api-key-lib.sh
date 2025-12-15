#!/bin/sh
# Shared library for creating System Admin API Key
# This consolidates API key creation logic from multiple scripts
#
# Usage:
#   . /path/to/create-api-key-lib.sh
#   create_system_admin_api_key [admin_email] [db_name] [update_shared_config]
#
# Returns: 0 on success, 1 on failure
# Outputs: Plaintext API key to stdout (for Vault storage)

# Vault configuration (can be overridden by caller)
export VAULT_ADDR="${VAULT_ADDR:-http://vault:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"

# Helper function to upsert a key-value pair into a Vault secret
vault_upsert() {
  local path="$1"   # e.g. "ove/config"
  local key="$2"    # e.g. "SYSTEM_ADMIN_API_KEY"
  local value="$3"  # e.g. "sys_admin_..."
  
  # Try to read existing (if missing, default to {})
  local existing
  local curl_error=""
  existing=$(curl -s -w "\n%{http_code}" -H "X-Vault-Token: $VAULT_TOKEN" \
    "$VAULT_ADDR/v1/kv/data/$path" 2>&1)
  local curl_exit=$?
  local http_code=$(echo "$existing" | tail -n 1)
  existing=$(echo "$existing" | sed '$d')
  
  if [ $curl_exit -ne 0 ]; then
    echo "  ⚠️  [Vault Storage] curl failed to connect to Vault at $VAULT_ADDR" >&2
    echo "     Error: $existing" >&2
    return 1
  fi
  
  # If 404, secret doesn't exist yet, start with empty object
  if [ "$http_code" = "404" ]; then
    existing="{}"
  else
    # Extract data.data from response
    if command -v jq > /dev/null 2>&1; then
      existing=$(echo "$existing" | jq -r '.data.data // {}' 2>/dev/null || echo "{}")
    else
      echo "  ⚠️  [Vault Storage] jq not available, cannot parse Vault response" >&2
      return 1
    fi
  fi
  
  [ -z "$existing" ] && existing="{}"
  
  # Merge new key
  local merged
  if command -v jq > /dev/null 2>&1; then
    merged=$(echo "$existing" | jq -c --arg k "$key" --arg v "$value" '. + {($k): $v}' 2>/dev/null)
    if [ -z "$merged" ]; then
      echo "  ⚠️  [Vault Storage] jq failed to merge key-value pair" >&2
      return 1
    fi
  else
    echo "  ⚠️  [Vault Storage] jq not available, cannot merge key-value pair" >&2
    return 1
  fi
  
  # Write back
  local write_response
  write_response=$(curl -s -w "\n%{http_code}" -X PUT "$VAULT_ADDR/v1/kv/data/$path" \
    -H "X-Vault-Token: $VAULT_TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"data\": $merged}" 2>&1)
  local write_exit=$?
  local write_http_code=$(echo "$write_response" | tail -n 1)
  
  if [ $write_exit -ne 0 ]; then
    echo "  ⚠️  [Vault Storage] curl failed to write to Vault" >&2
    echo "     Error: $write_response" >&2
    return 1
  fi
  
  if [ "$write_http_code" != "200" ] && [ "$write_http_code" != "204" ]; then
    echo "  ⚠️  [Vault Storage] Vault returned HTTP $write_http_code" >&2
    echo "     Response: $(echo "$write_response" | sed '$d')" >&2
    return 1
  fi
  
  return 0
}

# Helper function to verify a key-value pair in Vault
verify_vault_key() {
  local key_name="$1"    # e.g. "SYSTEM_ADMIN_API_KEY"
  local expected_value="$2"  # e.g. "sys_admin_..."
  local actual_value=""
  local verification_method=""
  
  # Try to read from Vault using same method as storage
  if command -v docker > /dev/null 2>&1 && docker ps | grep -q vault; then
    # Try docker compose exec first (most common in dev-cluster)
    actual_value=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field="$key_name" kv/ove/config 2>/dev/null || echo "")
    if [ -n "$actual_value" ]; then
      verification_method="docker compose exec"
    fi
  fi
  
  if [ -z "$actual_value" ] && command -v vault > /dev/null 2>&1; then
    # Fallback to vault CLI
    actual_value=$(vault kv get -field="$key_name" kv/ove/config 2>/dev/null || echo "")
    if [ -n "$actual_value" ]; then
      verification_method="vault CLI"
    fi
  fi
  
  if [ -z "$actual_value" ]; then
    # Try curl as last resort
    actual_value=$(curl -s -H "X-Vault-Token: $VAULT_TOKEN" \
      "$VAULT_ADDR/v1/kv/data/ove/config" | jq -r ".data.data.$key_name // empty" 2>/dev/null || echo "")
    if [ -n "$actual_value" ]; then
      verification_method="curl (REST API)"
    fi
  fi
  
  if [ -n "$actual_value" ] && [ "$actual_value" = "$expected_value" ]; then
    echo "  ✅ [Vault Verification] $key_name verified in Vault (method: $verification_method)" >&2
    return 0
  elif [ -n "$actual_value" ]; then
    echo "  ⚠️  [Vault Verification] $key_name found but value mismatch" >&2
    echo "     Expected: ${expected_value:0:20}..." >&2
    echo "     Actual: ${actual_value:0:20}..." >&2
    return 1
  else
    echo "  ❌ [Vault Verification] $key_name not found in Vault" >&2
    echo "     Expected: ${expected_value:0:20}..." >&2
    return 1
  fi
}

# Main function to create System Admin API Key
create_system_admin_api_key() {
  local admin_email="${1:-admin@originvault.io}"
  local db_name="${2:-}"  # Auto-detect if empty
  local update_shared_config="${3:-true}"
  local compose_dir="${COMPOSE_DIR:-$(pwd)}"
  
  # Ensure we're in the right directory for docker compose commands
  if [ -n "$COMPOSE_DIR" ] && [ -d "$COMPOSE_DIR" ]; then
    cd "$COMPOSE_DIR" || {
      echo "  ❌ [API Key Creation] Failed to change to COMPOSE_DIR: $COMPOSE_DIR" >&2
      return 1
    }
  fi
  
  echo "  🔑 [API Key Creation] Starting API key generation..." >&2
  echo "  → Admin Email: $admin_email" >&2
  echo "  → Database: ${db_name:-auto-detect}" >&2
  echo "  → Update Shared Config: $update_shared_config" >&2
  echo "  → Compose Dir: $compose_dir" >&2
  
  # Generate API Key
  # Use /dev/urandom for better randomness, fallback to openssl if available
  local generation_method=""
  if command -v openssl > /dev/null 2>&1; then
    local api_key="sys_admin_$(openssl rand -hex 16)"
    generation_method="openssl"
  else
    local api_key="sys_admin_$(cat /dev/urandom 2>/dev/null | tr -dc 'a-zA-Z0-9' | fold -w 32 | head -n 1 || echo "$(date +%s)$(head -c 16 /dev/urandom 2>/dev/null | base64 | tr -d '=')")"
    generation_method="urandom"
  fi
  
  echo "  ✅ [API Key Creation] Generated API key: ${api_key:0:8}... (length: ${#api_key}, method: $generation_method)" >&2
  
  # Calculate Hash (bcrypt with cost 12)
  # Try multiple methods for bcrypt generation
  echo "  🔐 [API Key Creation] Calculating bcrypt hash (cost 12)..." >&2
  local api_key_hash=""
  local hash_method=""
  if command -v python3 > /dev/null 2>&1; then
    # Try using local python3
    api_key_hash=$(python3 -c "import bcrypt; print(bcrypt.hashpw('$api_key'.encode(), bcrypt.gensalt(12)).decode())" 2>/dev/null)
    if [ -n "$api_key_hash" ]; then
      hash_method="python3"
    fi
  fi
  
  if [ -z "$api_key_hash" ] && command -v docker > /dev/null 2>&1; then
    # Fallback to docker container
    echo "  → Trying docker container for bcrypt..." >&2
    api_key_hash=$(docker run --rm python:3.9-alpine sh -c "pip install bcrypt > /dev/null 2>&1 && python3 -c \"import bcrypt; print(bcrypt.hashpw('$api_key'.encode(), bcrypt.gensalt(12)).decode())\"" 2>/dev/null)
    if [ -n "$api_key_hash" ]; then
      hash_method="docker (python:3.9-alpine)"
    fi
  fi
  
  if [ -z "$api_key_hash" ]; then
    echo "  ❌ [API Key Creation] Failed to calculate bcrypt hash (python3 or docker required)" >&2
    return 1
  fi
  
  echo "  ✅ [API Key Creation] Calculated bcrypt hash (method: $hash_method, length: ${#api_key_hash})" >&2
  
  # Calculate Fingerprint (SHA256)
  echo "  🔐 [API Key Creation] Calculating SHA256 fingerprint..." >&2
  local fingerprint=""
  local fingerprint_method=""
  if command -v sha256sum > /dev/null 2>&1; then
    fingerprint=$(echo -n "$api_key" | sha256sum | awk '{print $1}')
    fingerprint_method="sha256sum"
  elif command -v openssl > /dev/null 2>&1; then
    fingerprint=$(echo -n "$api_key" | openssl dgst -sha256 | awk '{print $2}')
    fingerprint_method="openssl"
  else
    echo "  ❌ [API Key Creation] Failed to calculate fingerprint (sha256sum or openssl required)" >&2
    return 1
  fi
  
  echo "  ✅ [API Key Creation] Calculated fingerprint: ${fingerprint:0:16}... (method: $fingerprint_method, length: ${#fingerprint})" >&2
  
  # Auto-detect database name if not provided
  if [ -z "$db_name" ]; then
    for dbname in originvault app postgres; do
      if command -v psql > /dev/null 2>&1; then
        # Try direct psql connection
        for host in postgres localhost; do
          if PGPASSWORD=password psql -h "$host" -U postgres -d "$dbname" -c '\dt' 2>/dev/null | grep -q "customer"; then
            db_name="$dbname"
            echo "  → Found Studio database: $db_name (host: $host)"
            break 2
          fi
        done
      elif command -v docker > /dev/null 2>&1 && docker ps | grep -q postgres; then
        # Use docker compose exec
        if [ -f "$compose_dir/docker-compose.yml" ] || [ -f "$(dirname "$compose_dir")/docker-compose.yml" ]; then
          if (cd "$compose_dir" && docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d $dbname -c '\dt'" 2>/dev/null | grep -q "customer"); then
            db_name="$dbname"
            echo "  → Found Studio database: $db_name (via docker compose)"
            break
          fi
        fi
      fi
    done
  fi
  
  if [ -z "$db_name" ]; then
    echo "  ❌ Could not find Studio database (tables not created yet?)"
    return 1
  fi
  
  # Get User and Customer IDs from Studio DB
  local ids=""
  if command -v psql > /dev/null 2>&1; then
    for host in postgres localhost; do
      ids=$(PGPASSWORD=password psql -h "$host" -U postgres -d "$db_name" -t -A -c "SELECT u.\"logToId\", c.\"customerId\" FROM customer c JOIN \"user\" u ON c.\"customerId\" = u.\"customerId\" WHERE c.email = '$admin_email' LIMIT 1;" 2>/dev/null)
      if [ -n "$ids" ]; then
        break
      fi
    done
  elif command -v docker > /dev/null 2>&1 && docker ps | grep -q postgres; then
    if [ -f "$compose_dir/docker-compose.yml" ] || [ -f "$(dirname "$compose_dir")/docker-compose.yml" ]; then
      ids=$(cd "$compose_dir" && docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d $db_name -t -A -c \"SELECT u.\\\"logToId\\\", c.\\\"customerId\\\" FROM customer c JOIN \\\"user\\\" u ON c.\\\"customerId\\\" = u.\\\"customerId\\\" WHERE c.email = '$admin_email' LIMIT 1;\"" 2>/dev/null)
    fi
  fi
  
  if [ -z "$ids" ]; then
    echo "  ❌ Admin user '$admin_email' not found in Studio DB"
    echo "  ℹ️  Bootstrap may not have completed yet"
    return 1
  fi
  
  local user_id=$(echo "$ids" | cut -d'|' -f1)
  local customer_id=$(echo "$ids" | cut -d'|' -f2)
  
  echo "  ✅ [API Key Creation] Found user and customer IDs" >&2
  echo "  → User ID (logToId): $user_id"
  echo "  → Customer ID: ${customer_id:0:8}... (full: $customer_id)"
  
  # Insert API Key (ON CONFLICT to make idempotent)
  echo "  💾 [API Key Creation] Inserting API key into database..." >&2
  # Escape single quotes in values for SQL
  local api_key_hash_escaped=$(echo "$api_key_hash" | sed "s/'/''/g")
  local fingerprint_escaped=$(echo "$fingerprint" | sed "s/'/''/g")
  
  local insert_success=false
  if command -v psql > /dev/null 2>&1; then
    local sql="INSERT INTO \"apiKey\" (\"apiKeyHash\", \"apiKey\", \"name\", \"revoked\", \"expiresAt\", \"createdAt\", \"updatedAt\", \"customerId\", \"userId\", \"fingerprint\") VALUES ('$api_key_hash_escaped', 'placeholder_encrypted', 'System Admin API Key (Auto-Init)', false, NOW() + INTERVAL '10 years', NOW(), NOW(), '$customer_id', '$user_id', '$fingerprint_escaped') ON CONFLICT (\"apiKeyHash\") DO NOTHING;"
    for host in postgres localhost; do
      if PGPASSWORD=password psql -h "$host" -U postgres -d "$db_name" -c "$sql" > /dev/null 2>&1; then
        insert_success=true
        break
      fi
    done
  elif command -v docker > /dev/null 2>&1 && docker ps | grep -q postgres; then
    if [ -f "$compose_dir/docker-compose.yml" ] || [ -f "$(dirname "$compose_dir")/docker-compose.yml" ]; then
      # Use a here-doc to properly pass variables to docker exec
      if (cd "$compose_dir" && docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d $db_name" <<EOF
INSERT INTO "apiKey" ("apiKeyHash", "apiKey", "name", "revoked", "expiresAt", "createdAt", "updatedAt", "customerId", "userId", "fingerprint") 
VALUES ('$api_key_hash_escaped', 'placeholder_encrypted', 'System Admin API Key (Auto-Init)', false, NOW() + INTERVAL '10 years', NOW(), NOW(), '$customer_id', '$user_id', '$fingerprint_escaped') 
ON CONFLICT ("apiKeyHash") DO NOTHING;
EOF
) > /dev/null 2>&1; then
        insert_success=true
      fi
    fi
  fi
  
  if [ "$insert_success" != "true" ]; then
    echo "  ❌ [API Key Creation] Failed to insert API Key into database" >&2
    echo "  → Database: $db_name"
    echo "  → Customer ID: $customer_id"
    echo "  → User ID: $user_id"
    return 1
  fi
  
  echo "  ✅ [API Key Creation] API Key inserted into Studio database" >&2
  echo "  → Database: $db_name"
  echo "  → Table: apiKey"
  echo "  → Name: System Admin API Key (Auto-Init)"
  
  # Store in Vault
  echo "  💾 [Vault Storage] Storing API key and IDs in Vault..." >&2
  echo "  → Vault Address: ${VAULT_ADDR:-http://vault:8200}" >&2
  echo "  → Vault Path: kv/ove/config" >&2
  echo "  → Keys to store: SYSTEM_ADMIN_API_KEY, SYSTEM_ADMIN_CUSTOMER_ID, SYSTEM_ADMIN_USER_ID" >&2
  
  local storage_method=""
  local storage_success=false
  local storage_error=""
  
  # Try docker compose exec first (most reliable in dev-cluster environment)
  if [ "$storage_success" != "true" ] && command -v docker > /dev/null 2>&1 && docker ps | grep -q vault; then
    echo "  → Using storage method: docker compose exec" >&2
    storage_method="docker compose exec"
    STORAGE_OUTPUT=$(cd "$compose_dir" && docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
      SYSTEM_ADMIN_API_KEY="$api_key" \
      SYSTEM_ADMIN_CUSTOMER_ID="$customer_id" \
      SYSTEM_ADMIN_USER_ID="$user_id" 2>&1)
    STORAGE_EXIT=$?
    if [ $STORAGE_EXIT -eq 0 ]; then
      storage_success=true
    else
      storage_error="docker compose exec failed: $STORAGE_OUTPUT"
      echo "  ⚠️  [Vault Storage] docker compose exec failed, will try vault CLI fallback" >&2
    fi
  fi
  
  # If docker compose exec failed or wasn't available, try vault CLI
  if [ "$storage_success" != "true" ] && command -v vault > /dev/null 2>&1; then
    echo "  → Using storage method: vault CLI" >&2
    storage_method="vault CLI"
    VAULT_OUTPUT=$(vault kv patch kv/ove/config \
        SYSTEM_ADMIN_API_KEY="$api_key" \
        SYSTEM_ADMIN_CUSTOMER_ID="$customer_id" \
        SYSTEM_ADMIN_USER_ID="$user_id" 2>&1)
    VAULT_EXIT=$?
    if [ $VAULT_EXIT -eq 0 ]; then
      storage_success=true
    else
      storage_error="vault CLI failed: $VAULT_OUTPUT"
      echo "  ⚠️  [Vault Storage] vault CLI failed, will try vault_upsert fallback" >&2
    fi
  fi
  
  # If both failed, try vault_upsert (curl REST API) as last resort
  if [ "$storage_success" != "true" ] && (command -v vault_upsert > /dev/null 2>&1 || type vault_upsert > /dev/null 2>&1); then
    echo "  → Using storage method: vault_upsert (curl REST API)" >&2
    echo "  → Attempting to connect to Vault at: $VAULT_ADDR" >&2
    storage_method="vault_upsert"
    
    # Try vault_upsert for each key
    if vault_upsert "ove/config" "SYSTEM_ADMIN_API_KEY" "$api_key" 2>&1 && \
       vault_upsert "ove/config" "SYSTEM_ADMIN_CUSTOMER_ID" "$customer_id" 2>&1 && \
       vault_upsert "ove/config" "SYSTEM_ADMIN_USER_ID" "$user_id" 2>&1; then
      storage_success=true
    else
      storage_error="vault_upsert failed (Vault may not be accessible at $VAULT_ADDR from host)"
    fi
  fi
  
  if [ "$storage_success" = "true" ]; then
    echo "  ✅ [Vault Storage] API Key and IDs stored in Vault (method: $storage_method)" >&2
    
    # Verify storage
    echo "  🔍 [Vault Storage] Verifying stored values..." >&2
    verify_vault_key "SYSTEM_ADMIN_API_KEY" "$api_key"
    verify_vault_key "SYSTEM_ADMIN_CUSTOMER_ID" "$customer_id"
    verify_vault_key "SYSTEM_ADMIN_USER_ID" "$user_id"
  else
    echo "  ❌ [Vault Storage] Failed to store API key and IDs in Vault" >&2
    echo "  → Method attempted: $storage_method" >&2
    if [ -n "$storage_error" ]; then
      echo "  → Error: $storage_error" >&2
    fi
    echo "  → This is non-fatal, but studio-node may not be able to authenticate" >&2
    return 1
  fi
  
  # Store in shared config for file-based fallback (if requested and path exists)
  if [ "$update_shared_config" = "true" ] && [ -d "/shared" ]; then
    local shared_config="/shared/.env.logto"
    if [ -f "$shared_config" ]; then
      # Update or append SYSTEM_ADMIN_API_KEY
      if grep -q "^SYSTEM_ADMIN_API_KEY=" "$shared_config" 2>/dev/null; then
        # Update existing
        if command -v sed > /dev/null 2>&1; then
          sed -i "s/^SYSTEM_ADMIN_API_KEY=.*/SYSTEM_ADMIN_API_KEY=$api_key/" "$shared_config" 2>/dev/null || true
        fi
      else
        # Append new
        echo "SYSTEM_ADMIN_API_KEY=$api_key" >> "$shared_config" 2>/dev/null || true
      fi
      echo "  ✅ API Key saved to shared config"
    fi
  fi
  
  # Output plaintext API key to stdout (for caller to capture if needed)
  echo "$api_key"
  
  return 0
}

