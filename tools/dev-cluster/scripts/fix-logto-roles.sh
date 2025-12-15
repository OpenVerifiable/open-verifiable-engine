#!/bin/bash
set -e

# Configuration
DB_USER="postgres"
DB_NAME="logto"

echo "🔧 Fixing Admin User Roles in Logto..."

# 1. Find User ID
USER_ID=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT id FROM users WHERE primary_email = 'admin@originvault.io' LIMIT 1;")

if [ -z "$USER_ID" ]; then
  echo "❌ Error: Admin user 'admin@originvault.io' not found in Logto DB."
  exit 1
fi
echo "   User ID: $USER_ID"

# 2. Find Role IDs
ROLE_IDS=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT id FROM roles WHERE name IN ('Portal', 'Testnet', 'Mainnet');")

if [ -z "$ROLE_IDS" ]; then
  echo "❌ Error: Roles (Portal, Testnet, Mainnet) not found in Logto DB."
  exit 1
fi

echo "   Found Roles:"
echo "$ROLE_IDS"

# 3. Assign Roles
for ROLE_ID in $ROLE_IDS; do
  # Check if already assigned
  EXISTS=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT 1 FROM users_roles WHERE user_id = '$USER_ID' AND role_id = '$ROLE_ID';")
  
  if [ -z "$EXISTS" ]; then
    # Generate ID (21 chars alphanumeric)
    REL_ID=$(cat /dev/urandom | tr -dc 'a-zA-Z0-9' | fold -w 21 | head -n 1)
    
    echo "   Assigning role $ROLE_ID to user..."
    docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -c "INSERT INTO users_roles (tenant_id, id, user_id, role_id) VALUES ('default', '$REL_ID', '$USER_ID', '$ROLE_ID');"
  else
    echo "   Role $ROLE_ID already assigned."
  fi
done

echo "✅ Admin user roles fixed."












