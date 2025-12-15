#!/bin/bash
set -e

echo "🔑 Importing Test Issuer DID directly into Veramo database..."

# Configuration
DB_USER="postgres"
DB_NAME="originvault"

# Read values from Vault
TEST_ISSUER_DID=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/public/TEST_ISSUER_DID 2>/dev/null || echo "")
ISSUER_PRIVATE_KEY_HEX=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/ISSUER_PRIVATE_KEY_HEX 2>/dev/null || echo "")
ISSUER_PUBLIC_KEY_HEX=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/ISSUER_PUBLIC_KEY_HEX 2>/dev/null || echo "")

if [ -z "$TEST_ISSUER_DID" ]; then
  echo "❌ TEST_ISSUER_DID not found in Vault"
  echo "   Set it with: vault kv put kv/ove/config/public/TEST_ISSUER_DID value=<your-did>"
  exit 1
fi

if [ -z "$ISSUER_PRIVATE_KEY_HEX" ] || [ -z "$ISSUER_PUBLIC_KEY_HEX" ]; then
  echo "❌ ISSUER keys not found in Vault"
  echo "   Set with:"
  echo "   vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value=<private-key-hex>"
  echo "   vault kv put kv/ove/config/ISSUER_PUBLIC_KEY_HEX value=<public-key-hex>"
  exit 1
fi

echo "   DID: $TEST_ISSUER_DID"
echo "   Public Key: ${ISSUER_PUBLIC_KEY_HEX:0:20}..."

# Check if DID already exists
EXISTS=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT 1 FROM identifier WHERE did = '$TEST_ISSUER_DID';" 2>/dev/null)

if [ -n "$EXISTS" ]; then
  echo "✅ DID already exists in Veramo database"
  exit 0
fi

# Extract network from DID (testnet or mainnet)
if echo "$TEST_ISSUER_DID" | grep -q ":testnet:"; then
  PROVIDER="did:cheqd:testnet"
else
  PROVIDER="did:cheqd:mainnet"
fi

echo "   Provider: $PROVIDER"

# Insert into identifier table
echo "   Inserting into identifier table..."
SQL_IDENTIFIER="INSERT INTO identifier (did, provider, alias, \"saveDate\", \"updateDate\", \"controllerKeyId\") VALUES ('$TEST_ISSUER_DID', '$PROVIDER', 'test-issuer', NOW(), NOW(), '$ISSUER_PUBLIC_KEY_HEX') ON CONFLICT (did) DO NOTHING;"

docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -c "$SQL_IDENTIFIER"

# Insert into key table
# kid is typically the public key hex
# kms is the key management system (e.g., 'local' or 'mem')
echo "   Inserting into key table..."
SQL_KEY="INSERT INTO key (kid, kms, type, \"publicKeyHex\", meta, \"identifierDid\", \"privateKeyHex\") VALUES ('$ISSUER_PUBLIC_KEY_HEX', 'local', 'Ed25519', '$ISSUER_PUBLIC_KEY_HEX', NULL, '$TEST_ISSUER_DID', '$ISSUER_PRIVATE_KEY_HEX') ON CONFLICT (kid) DO NOTHING;"

docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -c "$SQL_KEY"

if [ $? -eq 0 ]; then
  echo "✅ Test issuer DID imported into Veramo database"
  echo "   Studio can now use this DID to issue credentials"
else
  echo "❌ Failed to import DID"
  exit 1
fi












