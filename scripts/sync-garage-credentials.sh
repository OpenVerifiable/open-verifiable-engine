#!/bin/bash
# Sync Garage S3 credentials from Vault to .env file
# This should be run after 'ove init' or whenever the Garage cluster is reset

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENGINE_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$ENGINE_ROOT/.env"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo ""
echo "🔐 Syncing Garage S3 credentials from Vault to .env..."
echo ""

# Check if Vault is accessible
if ! docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault status > /dev/null 2>&1; then
  echo -e "${YELLOW}⚠️  Vault is not accessible. Please ensure the dev cluster is running.${NC}"
  exit 1
fi

# Fetch credentials from Vault
ACCESS_KEY=$(docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get -field=value kv/ove/config/public/OVE_S3_ACCESS_KEY 2>&1)
SECRET_KEY=$(docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get -field=value kv/ove/config/OVE_S3_SECRET_KEY 2>&1)

if [ -z "$ACCESS_KEY" ] || [ -z "$SECRET_KEY" ]; then
  echo -e "${YELLOW}⚠️  Failed to fetch credentials from Vault.${NC}"
  exit 1
fi

echo "  ✓ Fetched credentials from Vault"
echo "     Access Key: $ACCESS_KEY"
echo "     Secret Key: ${SECRET_KEY:0:10}..."
echo ""

# Update .env file
if [ ! -f "$ENV_FILE" ]; then
  echo -e "${YELLOW}⚠️  .env file not found at $ENV_FILE${NC}"
  exit 1
fi

# Backup .env
cp "$ENV_FILE" "$ENV_FILE.bak"

# Update credentials
sed -i "s/^OVE_S3_ACCESS_KEY=.*/OVE_S3_ACCESS_KEY=$ACCESS_KEY/" "$ENV_FILE"
sed -i "s/^OVE_S3_SECRET_KEY=.*/OVE_S3_SECRET_KEY=$SECRET_KEY/" "$ENV_FILE"
sed -i 's|^OVE_S3_ENDPOINT=.*|OVE_S3_ENDPOINT="http://localhost:3900"|' "$ENV_FILE"

echo -e "${GREEN}✅ Credentials synced to .env file${NC}"
echo ""
echo "Updated variables:"
echo "  OVE_S3_ACCESS_KEY = $ACCESS_KEY"
echo "  OVE_S3_SECRET_KEY = ${SECRET_KEY:0:10}..."
echo "  OVE_S3_ENDPOINT = http://localhost:3900"
echo ""
echo "Backup saved to: $ENV_FILE.bak"
echo ""

