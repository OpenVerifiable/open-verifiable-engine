#!/bin/bash
# Update S3 endpoint in Vault to use CORS proxy (port 8334 instead of 8333)

set -e

export VAULT_ADDR="${VAULT_ADDR:-http://localhost:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"

echo "🔐 Updating S3 endpoint in Vault to use CORS proxy..."
echo ""

# Wait for Vault to be ready
for i in 1 2 3 4 5; do
  if vault status > /dev/null 2>&1; then
    break
  fi
  echo "Waiting for Vault... ($i/5)"
  sleep 2
done

# Get current endpoint
CURRENT_ENDPOINT=$(vault kv get -field=value kv/ove/config/public/OVE_S3_ENDPOINT 2>/dev/null || echo "not set")
echo "Current S3 endpoint: ${CURRENT_ENDPOINT}"
echo ""

# Update to use CORS proxy port
NEW_ENDPOINT="http://localhost:8334"
echo "Updating to: ${NEW_ENDPOINT}"

vault kv put kv/ove/config/public/OVE_S3_ENDPOINT value="${NEW_ENDPOINT}"

echo "✅ S3 endpoint updated successfully"
echo ""
echo "📝 Verification:"
vault kv get kv/ove/config/public/OVE_S3_ENDPOINT
echo ""

echo "🔄 Next steps:"
echo "   1. Restart the backend server to pick up the new endpoint"
echo "   2. Test CORS with: curl -i -X OPTIONS -H 'Origin: http://localhost:5173' -H 'Access-Control-Request-Method: PUT' http://localhost:8334/uploads/test.txt"
echo "   3. Upload a file via the frontend - CORS errors should be gone"
echo ""


