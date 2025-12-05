#!/bin/sh

# Initialize HashiCorp Vault for OVE
# This script sets up Transit and KV engines, creates initial keys,
# and migrates configuration from .env files to Vault

set -e

# Use environment variables or defaults
export VAULT_ADDR="${VAULT_ADDR:-http://vault:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"

echo "🔐 Initializing HashiCorp Vault for OVE..."
echo "  Vault Address: $VAULT_ADDR"
echo "  Using token: ${VAULT_TOKEN:0:10}..."

# Wait for Vault to be ready
echo "  → Waiting for Vault to be ready..."
for i in 1 2 3 4 5; do
  if vault status > /dev/null 2>&1; then
    break
  fi
  echo "    Attempt $i/5..."
  sleep 2
done

if ! vault status > /dev/null 2>&1; then
  echo "❌ Vault is not ready. Exiting."
  exit 1
fi

# Enable Transit engine (for signing keys)
echo "  → Enabling Transit engine..."
if ! vault secrets list | grep -q "^transit/"; then
  vault secrets enable -path=transit transit || vault secrets enable transit || true
else
  echo "    ℹ️  Transit engine already enabled"
fi

# Enable KV v2 engine (for configuration and keys)
echo "  → Enabling KV v2 engine..."
if ! vault secrets list | grep -q "^kv/"; then
  vault secrets enable -path=kv -version=2 kv || vault secrets enable -version=2 -path=kv kv || true
else
  echo "    ℹ️  KV v2 engine already enabled"
fi

# Create signing key for credentials
echo "  → Creating Ed25519 signing key (ove-content-signing)..."
vault write -f transit/keys/ove-content-signing type=ed25519 || true

# Create encryption key for metadata
echo "  → Creating encryption key (ove-metadata-encryption)..."
# Generate a random 32-byte key (base64 encoded)
# Use a simple approach that works in the container
ENCRYPTION_KEY=$(head -c 32 /dev/urandom | base64 | tr -d '\n')
vault kv put kv/ove/keys/ove-metadata-encryption value="$ENCRYPTION_KEY" || true

# Generate S3 credentials for SeaweedFS
echo "  → Generating S3 credentials for SeaweedFS..."
S3_ACCESS_KEY=$(head -c 16 /dev/urandom | base64 | tr -d '\n' | tr -d '/' | tr -d '+' | cut -c1-20)
S3_SECRET_KEY=$(head -c 32 /dev/urandom | base64 | tr -d '\n')
# Store access key in public path (non-secret)
vault kv put kv/ove/config/public/OVE_S3_ACCESS_KEY value="$S3_ACCESS_KEY" || true
# Store secret key in secret path
vault kv put kv/ove/config/OVE_S3_SECRET_KEY value="$S3_SECRET_KEY" || true
echo "    ✅ S3 credentials stored in Vault"

# Migrate .env configuration to Vault
echo ""
echo "  → Migrating configuration from .env to Vault..."

# Function to read .env file and store in Vault
load_env_to_vault() {
  ENV_FILE="$1"
  if [ ! -f "$ENV_FILE" ]; then
    echo "    ⚠️  .env file not found at $ENV_FILE, skipping..."
    return
  fi

  echo "    📄 Reading from $ENV_FILE..."
  
  # Read .env file line by line
  while IFS= read -r line || [ -n "$line" ]; do
    # Skip empty lines and comments
    case "$line" in
      ""|\#*)
        continue
        ;;
    esac
    
    # Parse KEY=VALUE
    KEY=$(echo "$line" | cut -d'=' -f1 | xargs)
    VALUE=$(echo "$line" | cut -d'=' -f2- | xargs)
    
    # Skip if key or value is empty
    if [ -z "$KEY" ] || [ -z "$VALUE" ]; then
      continue
    fi
    
    # Determine if this is a secret (contains sensitive keywords)
    IS_SECRET=false
    case "$KEY" in
      *PASSWORD*|*SECRET*|*KEY*|*TOKEN*|*MNEMONIC*|*PRIVATE*|*ENCRYPTION*)
        IS_SECRET=true
        ;;
    esac
    
    # Store in appropriate path
    if [ "$IS_SECRET" = true ]; then
      VAULT_PATH="kv/ove/config/$KEY"
      echo "      🔒 Storing secret: $KEY"
    else
      VAULT_PATH="kv/ove/config/public/$KEY"
      echo "      📝 Storing config: $KEY"
    fi
    
    # Write to Vault (handle special characters in value)
    vault kv put "$VAULT_PATH" value="$VALUE" 2>/dev/null || {
      # Try with escaped value
      vault kv put "$VAULT_PATH" value="$(printf '%s' "$VALUE")" 2>/dev/null || {
        echo "        ⚠️  Failed to store $KEY"
      }
    }
  done < "$ENV_FILE"
}

# Try to find and load .env file from common locations
ENV_PATHS="/workspace/.env /app/.env /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/.env $(pwd)/.env"

FOUND_ENV=false
for ENV_PATH in $ENV_PATHS; do
  if [ -f "$ENV_PATH" ]; then
    load_env_to_vault "$ENV_PATH"
    FOUND_ENV=true
    break
  fi
done

if [ "$FOUND_ENV" = false ]; then
  echo "    ℹ️  No .env file found. You can manually add config later using:"
  echo "       vault kv put kv/ove/config/{KEY} value=\"{VALUE}\""
fi

# Also load from environment variables (for docker-compose overrides)
echo ""
echo "  → Loading configuration from environment variables..."
ENV_VARS="
OVE_PUBLIC_ENDPOINT
OVE_DB_URL
OVE_S3_ENDPOINT
OVE_S3_ACCESS_KEY
OVE_S3_SECRET_KEY
OVE_S3_BUCKET
ENCRYPTION_KEY
OVE_KMS_SECRET_KEY
CHEQD_STUDIO_URL
CHEQD_STUDIO_API_KEY
CHEQD_STUDIO_CUSTOMER_ID
CHEQD_STUDIO_ACCESS_TOKEN
CHEQD_STUDIO_TOKEN_ENDPOINT
CHEQD_STUDIO_CLIENT_ID
CHEQD_STUDIO_CLIENT_SECRET
NGROK_AUTHTOKEN
NGROK_DOMAIN
NGROK_FRONTEND_DOMAIN
DEFAULT_FEE_PAYER_MNEMONIC
TEST_ISSUER_DID
ISSUER_PUBLIC_KEY_HEX
ISSUER_PRIVATE_KEY_HEX
API_KEY_CRED_DEF_ID
POU_CRED_DEF_ID
OVE_ENGINE_NAME
OVE_SERVICE_DID
CHEQD_DID
"

for VAR in $ENV_VARS; do
  VALUE=$(eval echo "\$$VAR")
  if [ -n "$VALUE" ]; then
    IS_SECRET=false
    case "$VAR" in
      *PASSWORD*|*SECRET*|*KEY*|*TOKEN*|*MNEMONIC*|*PRIVATE*|*ENCRYPTION*)
        IS_SECRET=true
        ;;
    esac
    
    if [ "$IS_SECRET" = true ]; then
      VAULT_PATH="kv/ove/config/$VAR"
    else
      VAULT_PATH="kv/ove/config/public/$VAR"
    fi
    
    vault kv put "$VAULT_PATH" value="$VALUE" 2>/dev/null && {
      echo "      ✅ Stored $VAR from environment"
    } || true
  fi
done

echo ""
echo "✅ Vault initialized successfully!"
echo ""
echo "Vault Configuration:"
echo "  Address: http://localhost:8200"
echo "  Token: dev-root-token (development only!)"
echo ""
echo "Keys Created:"
echo "  - transit/keys/ove-content-signing (Ed25519 for credential signing)"
echo "  - kv/data/ove/keys/ove-metadata-encryption (AES-256 for metadata encryption)"
echo ""
echo "Configuration Storage:"
echo "  - Secrets: kv/data/ove/config/{KEY}"
echo "  - Public config: kv/data/ove/config/public/{KEY}"
echo ""
echo "⚠️  WARNING: This uses a dev token. For production, use proper Vault setup with:"
echo "   - Secure token management"
echo "   - TLS/HTTPS"
echo "   - Proper access policies"
echo "   - Key rotation policies"

