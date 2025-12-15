#!/bin/bash
# Standalone script to ensure System Admin API Key exists
# Can be called from anywhere during or after initialization
#
# Usage: ./ensure-system-admin-api-key.sh [admin_email]
#
# Exit codes:
#   0 = success (key created or already exists)
#   1 = error (failed to create key)
#   2 = skipped (key already exists in Vault)

set -e

# Get script directory to find lib
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LIB_DIR="$SCRIPT_DIR/lib"

# Source the shared library
if [ -f "$LIB_DIR/create-api-key-lib.sh" ]; then
  . "$LIB_DIR/create-api-key-lib.sh"
else
  echo "❌ Error: Shared library not found at $LIB_DIR/create-api-key-lib.sh"
  exit 1
fi

# Configuration
ADMIN_EMAIL="${1:-admin@originvault.io}"
DB_NAME="${2:-}"  # Auto-detect if not provided
UPDATE_SHARED_CONFIG="${3:-true}"

# Vault configuration
export VAULT_ADDR="${VAULT_ADDR:-http://vault:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"

echo "🔍 Ensuring System Admin API Key exists..."

# Check if API key already exists in Vault
check_vault_key() {
  local key_name="$1"
  local value
  value=$(curl -s -H "X-Vault-Token: $VAULT_TOKEN" \
    "$VAULT_ADDR/v1/kv/data/ove/config" | jq -r ".data.data.$key_name // empty" 2>/dev/null)
  [ -n "$value" ] && [ "$value" != "null" ] && [ "$value" != "" ]
}

if check_vault_key "SYSTEM_ADMIN_API_KEY" && check_vault_key "SYSTEM_ADMIN_CUSTOMER_ID"; then
  echo "  ✅ System Admin API Key already exists in Vault"
  echo "  ℹ️  Skipping creation (idempotent)"
  exit 2
fi

# Wait for Studio to be ready (health check)
echo "  → Waiting for Studio to be ready..."
STUDIO_READY=false
for i in $(seq 1 60); do
  # Use /swagger endpoint which is in pathSkip (no auth required)
  if curl -s -f "http://studio:3000/swagger" > /dev/null 2>&1 || \
     curl -s -f "http://localhost:3000/swagger" > /dev/null 2>&1; then
    echo "  ✅ Studio is ready"
    STUDIO_READY=true
    break
  fi
  if [ $i -eq 60 ]; then
    echo "  ⚠️  Studio may not be fully ready, continuing anyway..."
    STUDIO_READY=true
    break
  fi
  sleep 2
done

# Wait for bootstrap to complete (check for customer record)
echo "  → Waiting for bootstrap to complete..."
BOOTSTRAP_COMPLETE=false
COMPOSE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
for i in $(seq 1 30); do
  # Try to detect database name first
  detected_db=""
  if command -v psql > /dev/null 2>&1; then
    for host in postgres localhost; do
      for dbname in originvault app postgres; do
        if PGPASSWORD=password psql -h "$host" -U postgres -d "$dbname" -c '\dt' 2>/dev/null | grep -q "customer"; then
          detected_db="$dbname"
          break 2
        fi
      done
    done
  elif command -v docker > /dev/null 2>&1 && docker ps | grep -q postgres; then
    for dbname in originvault app postgres; do
      if (cd "$COMPOSE_DIR" && docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d $dbname -c '\dt'" 2>/dev/null | grep -q "customer"); then
        detected_db="$dbname"
        break
      fi
    done
  fi
  
  if [ -n "$detected_db" ]; then
    # Check if customer exists
    customer_exists=""
    if command -v psql > /dev/null 2>&1; then
      for host in postgres localhost; do
        customer_exists=$(PGPASSWORD=password psql -h "$host" -U postgres -d "$detected_db" -t -A -c "SELECT 1 FROM customer WHERE email = '$ADMIN_EMAIL' LIMIT 1;" 2>/dev/null)
        if [ -n "$customer_exists" ]; then
          break
        fi
      done
    elif command -v docker > /dev/null 2>&1 && docker ps | grep -q postgres; then
      customer_exists=$(cd "$COMPOSE_DIR" && docker compose exec -T postgres bash -c "PGPASSWORD=password psql -U postgres -d $detected_db -t -A -c \"SELECT 1 FROM customer WHERE email = '$ADMIN_EMAIL' LIMIT 1;\"" 2>/dev/null)
    fi
    
    if [ -n "$customer_exists" ]; then
      echo "  ✅ Bootstrap completed (customer record found)"
      BOOTSTRAP_COMPLETE=true
      break
    fi
  fi
  
  if [ $i -eq 30 ]; then
    echo "  ⚠️  Bootstrap may not have completed yet, continuing anyway..."
    BOOTSTRAP_COMPLETE=true
    break
  fi
  sleep 2
done

# Export COMPOSE_DIR for use by the library function
export COMPOSE_DIR

# Create API Key using shared library
echo "  → Creating System Admin API Key..."
echo "  → Admin Email: $ADMIN_EMAIL"
echo "  → Database: ${DB_NAME:-auto-detect}"
echo "  → Vault Address: $VAULT_ADDR"
echo ""

# Temporarily disable set -e to capture error output
set +e
API_KEY=$(create_system_admin_api_key "$ADMIN_EMAIL" "$DB_NAME" "$UPDATE_SHARED_CONFIG" 2>&1)
EXIT_CODE=$?
set -e

if [ $EXIT_CODE -eq 0 ]; then
  echo ""
  echo "✅ System Admin API Key created and stored successfully"
  echo "  API Key: ${API_KEY:0:20}..."
  echo "  Stored in Vault at: kv/data/ove/config"
  if [ "$UPDATE_SHARED_CONFIG" = "true" ]; then
    echo "  Also saved to: /shared/.env.logto"
  fi
  echo ""
  echo "  ℹ️  studio-node will use this key for authentication"
  echo "  ℹ️  Restart studio-node to pick up the credentials:"
  echo "     docker compose restart studio-node"
  exit 0
else
  echo ""
  echo "❌ Failed to create System Admin API Key (exit code: $EXIT_CODE)"
  echo ""
  echo "  📋 Error output from API key creation:"
  echo "  ─────────────────────────────────────────────────────────────"
  echo "$API_KEY" | sed 's/^/  │ /'
  echo "  ─────────────────────────────────────────────────────────────"
  echo ""
  echo "  💡 This may be non-fatal if key already exists"
  echo "  💡 Run manually: cd tools/dev-cluster && ./scripts/fix-api-key.sh"
  exit 1
fi

