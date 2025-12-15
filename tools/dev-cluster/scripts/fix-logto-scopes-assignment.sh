#!/bin/bash
set -e

# Configuration
DB_USER="postgres"
DB_NAME="logto"

echo "🔧 Fixing Logto Scopes Assignment..."

# 1. Get Scope IDs
SCOPE_ID=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT id FROM scopes WHERE name = 'issue:credential:testnet' LIMIT 1;")
if [ -z "$SCOPE_ID" ]; then echo "❌ Scope not found"; exit 1; fi

# 2. Get Role IDs
TESTNET_ROLE_ID=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT id FROM roles WHERE name = 'Testnet' LIMIT 1;")
MAINNET_ROLE_ID=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT id FROM roles WHERE name = 'Mainnet' LIMIT 1;")

if [ -z "$TESTNET_ROLE_ID" ]; then echo "❌ Testnet role not found"; exit 1; fi

# 3. Assign scope to Testnet Role
EXISTS=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT 1 FROM roles_scopes WHERE role_id = '$TESTNET_ROLE_ID' AND scope_id = '$SCOPE_ID';")

if [ -z "$EXISTS" ]; then
  REL_ID=$(cat /dev/urandom | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1)
  echo "   Assigning 'issue:credential:testnet' to Testnet role..."
  docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$TESTNET_ROLE_ID', '$SCOPE_ID');"
else
  echo "   ✅ Scope already assigned to Testnet role."
fi

# Assign to Portal role too, just in case admin uses that
PORTAL_ROLE_ID=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT id FROM roles WHERE name = 'Portal' LIMIT 1;")
if [ -n "$PORTAL_ROLE_ID" ]; then
  EXISTS=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT 1 FROM roles_scopes WHERE role_id = '$PORTAL_ROLE_ID' AND scope_id = '$SCOPE_ID';")
  if [ -z "$EXISTS" ]; then
    REL_ID=$(cat /dev/urandom | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1)
    echo "   Assigning 'issue:credential:testnet' to Portal role..."
    docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -c "INSERT INTO roles_scopes (tenant_id, id, role_id, scope_id) VALUES ('default', '$REL_ID', '$PORTAL_ROLE_ID', '$SCOPE_ID');"
  else
    echo "   ✅ Scope already assigned to Portal role."
  fi
fi

echo "✅ Scopes fixed."












