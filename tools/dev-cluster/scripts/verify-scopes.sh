#!/bin/bash
set -e

# Configuration
DB_USER="postgres"
DB_NAME="logto"

echo "🔍 Verifying Logto Scopes..."

# 1. Get Role IDs
echo "   Fetching Role IDs..."
ROLE_IDS=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT id, name FROM roles WHERE name IN ('Portal', 'Testnet', 'Mainnet');")

# 2. Get Scope IDs for issue:credential:testnet
echo "   Fetching Scope ID for 'issue:credential:testnet'..."
SCOPE_ID=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT id FROM scopes WHERE name = 'issue:credential:testnet' LIMIT 1;")

if [ -z "$SCOPE_ID" ]; then
  echo "❌ Error: Scope 'issue:credential:testnet' not found in Logto DB."
  exit 1
fi
echo "   Scope ID: $SCOPE_ID"

# 3. Check assignments
echo "   Checking assignments..."
while IFS='|' read -r ROLE_ID ROLE_NAME; do
  echo "   Checking Role: $ROLE_NAME ($ROLE_ID)"
  ASSIGNED=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT 1 FROM roles_scopes WHERE role_id = '$ROLE_ID' AND scope_id = '$SCOPE_ID';")
  if [ -n "$ASSIGNED" ]; then
    echo "   ✅ Scope 'issue:credential:testnet' IS assigned to $ROLE_NAME"
  else
    echo "   ❌ Scope 'issue:credential:testnet' is NOT assigned to $ROLE_NAME"
  fi
done <<< "$ROLE_IDS"












