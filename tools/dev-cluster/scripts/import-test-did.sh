#!/bin/bash
set -e

echo "🔑 Importing Test Issuer DID into Studio..."

# Read values from Vault
TEST_ISSUER_DID=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/public/TEST_ISSUER_DID 2>/dev/null || echo "")
ISSUER_PRIVATE_KEY_HEX=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/ISSUER_PRIVATE_KEY_HEX 2>/dev/null || echo "")
ISSUER_PUBLIC_KEY_HEX=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/ISSUER_PUBLIC_KEY_HEX 2>/dev/null || echo "")
SYSTEM_ADMIN_API_KEY=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=SYSTEM_ADMIN_API_KEY kv/ove/config 2>/dev/null || echo "")
CUSTOMER_ID=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=SYSTEM_ADMIN_CUSTOMER_ID kv/ove/config 2>/dev/null || echo "")

if [ -z "$TEST_ISSUER_DID" ]; then
  echo "❌ TEST_ISSUER_DID not found in Vault"
  echo "   Run: vault kv put kv/ove/config/public/TEST_ISSUER_DID value=<your-did>"
  exit 1
fi

if [ -z "$ISSUER_PRIVATE_KEY_HEX" ] || [ -z "$ISSUER_PUBLIC_KEY_HEX" ]; then
  echo "❌ ISSUER keys not found in Vault"
  echo "   Run: vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value=<hex>"
  echo "   Run: vault kv put kv/ove/config/ISSUER_PUBLIC_KEY_HEX value=<hex>"
  exit 1
fi

if [ -z "$SYSTEM_ADMIN_API_KEY" ]; then
  echo "❌ SYSTEM_ADMIN_API_KEY not found in Vault"
  echo "   Run: ./scripts/fix-api-key.sh"
  exit 1
fi

if [ -z "$CUSTOMER_ID" ]; then
  echo "⚠️  SYSTEM_ADMIN_CUSTOMER_ID not found, querying DB..."
  CUSTOMER_ID=$(docker compose exec -T postgres psql -U postgres -d originvault -t -A -c "SELECT \"customerId\" FROM customer WHERE email = 'admin@originvault.io' LIMIT 1;")
fi

if [ -z "$CUSTOMER_ID" ]; then
  echo "❌ Could not find customer ID"
  exit 1
fi

echo "   DID: $TEST_ISSUER_DID"
echo "   Customer ID: ${CUSTOMER_ID:0:8}..."
echo "   Calling Studio /did/import endpoint..."

IMPORT_RESPONSE=$(curl -s -X POST http://localhost:3000/did/import \
  -H "Content-Type: application/json" \
  -H "x-api-key: $SYSTEM_ADMIN_API_KEY" \
  -H "customer-id: $CUSTOMER_ID" \
  -d "{
    \"did\": \"$TEST_ISSUER_DID\",
    \"controllerKeyId\": \"$ISSUER_PUBLIC_KEY_HEX\",
    \"keys\": [{
      \"type\": \"Ed25519\",
      \"privateKeyHex\": \"$ISSUER_PRIVATE_KEY_HEX\",
      \"encrypted\": false
    }]
  }")

echo "   Response: $IMPORT_RESPONSE"

if echo "$IMPORT_RESPONSE" | jq -e '.did' > /dev/null 2>&1; then
  echo "✅ Test issuer DID imported successfully!"
else
  echo "⚠️  Import may have failed or DID already exists"
  # Check if DID already exists in Studio
  if echo "$IMPORT_RESPONSE" | grep -qi "already\|exists\|duplicate"; then
    echo "✅ DID already exists in Studio (that's fine)"
  fi
fi












