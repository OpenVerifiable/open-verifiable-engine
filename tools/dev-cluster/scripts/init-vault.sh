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

# Create encryption key for metadata (only if it doesn't exist)
echo "  → Creating encryption key (ove-metadata-encryption)..."
if ! vault kv get kv/ove/keys/ove-metadata-encryption >/dev/null 2>&1; then
  # Generate a random 32-byte key (base64 encoded)
  # Use a simple approach that works in the container
  ENCRYPTION_KEY=$(head -c 32 /dev/urandom | base64 | tr -d '\n')
  vault kv put kv/ove/keys/ove-metadata-encryption value="$ENCRYPTION_KEY" || true
  echo "    ✅ Encryption key created"
else
  echo "    ℹ️  Encryption key already exists"
fi

# NOTE: S3 credentials are managed by garage-init, not vault-init
# This ensures the credentials in Vault match the actual Garage keys
echo "  ℹ️  S3 credentials will be created by garage-init"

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
  echo "    [DEBUG] Processing .env file variables..."
  
  VARIABLES_STORED=0
  VARIABLES_SKIPPED=0
  VARIABLES_FAILED=0
  IMPORTANT_VARS=""
  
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
      echo "      🔒 Storing secret: $KEY -> $VAULT_PATH"
    else
      VAULT_PATH="kv/ove/config/public/$KEY"
      echo "      📝 Storing config: $KEY -> $VAULT_PATH"
    fi
    
    # Track important variables for summary
    case "$KEY" in
      TEST_ISSUER_DID|ISSUER_DID_KEY|ISSUER_PRIVATE_KEY_HEX|ISSUER_PUBLIC_KEY_HEX)
        if [ -z "$IMPORTANT_VARS" ]; then
          IMPORTANT_VARS="$KEY"
        else
          IMPORTANT_VARS="$IMPORTANT_VARS, $KEY"
        fi
        ;;
    esac
    
    # Critical variables that should always be updated from .env if present
    # This ensures .env file is the source of truth for these values
    FORCE_UPDATE=false
    case "$KEY" in
      NGROK_AUTHTOKEN|ENCRYPTION_KEY|OVE_KMS_SECRET_KEY|LOGTO_WEBHOOK_SECRET)
        FORCE_UPDATE=true
        ;;
    esac
    
    # Write to Vault
    # For critical variables, always update if value is non-empty
    # For others, only write if it doesn't exist (idempotent)
    if [ "$FORCE_UPDATE" = true ] && [ -n "$VALUE" ]; then
      # Force update critical variables from .env
      if vault kv put "$VAULT_PATH" value="$VALUE" 2>/dev/null; then
        echo "        ✅ Updated $KEY from .env (force update)"
        VARIABLES_STORED=$((VARIABLES_STORED + 1))
      else
        # Try with escaped value
        if vault kv put "$VAULT_PATH" value="$(printf '%s' "$VALUE")" 2>/dev/null; then
          echo "        ✅ Updated $KEY from .env (force update, with escaping)"
          VARIABLES_STORED=$((VARIABLES_STORED + 1))
        else
          echo "        ⚠️  Failed to update $KEY"
          VARIABLES_FAILED=$((VARIABLES_FAILED + 1))
        fi
      fi
    elif ! vault kv get "$VAULT_PATH" >/dev/null 2>&1; then
      # Variable doesn't exist, create it
      if vault kv put "$VAULT_PATH" value="$VALUE" 2>/dev/null; then
        echo "        ✅ Successfully stored $KEY"
        VARIABLES_STORED=$((VARIABLES_STORED + 1))
      else
        # Try with escaped value
        if vault kv put "$VAULT_PATH" value="$(printf '%s' "$VALUE")" 2>/dev/null; then
          echo "        ✅ Successfully stored $KEY (with escaping)"
          VARIABLES_STORED=$((VARIABLES_STORED + 1))
        else
          echo "        ⚠️  Failed to store $KEY"
          VARIABLES_FAILED=$((VARIABLES_FAILED + 1))
        fi
      fi
    else
      echo "      ℹ️  $KEY already exists in Vault, skipping"
      VARIABLES_SKIPPED=$((VARIABLES_SKIPPED + 1))
    fi
  done < "$ENV_FILE"
  
  echo "    [DEBUG] Summary from .env file:"
  echo "      - Stored: $VARIABLES_STORED variables"
  echo "      - Skipped (already exist): $VARIABLES_SKIPPED variables"
  echo "      - Failed: $VARIABLES_FAILED variables"
  if [ -n "$IMPORTANT_VARS" ]; then
    echo "      - Important DID variables found: $IMPORTANT_VARS"
  fi
}

# Try to find and load .env file from common locations
# Add multiple potential paths including engine root and parent directories
ENV_PATHS="/workspace/.env /app/.env /workspace/../../.env $(pwd)/.env $(pwd)/../../.env /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/.env"

echo "    [DEBUG] Searching for .env file in the following locations:"
for ENV_PATH in $ENV_PATHS; do
  if [ -f "$ENV_PATH" ]; then
    echo "      ✅ Found: $ENV_PATH"
  else
    echo "      ❌ Not found: $ENV_PATH"
  fi
done

FOUND_ENV=false
ENV_FILE_FOUND=""
for ENV_PATH in $ENV_PATHS; do
  if [ -f "$ENV_PATH" ]; then
    echo ""
    echo "    ✅ Using .env file: $ENV_PATH"
    load_env_to_vault "$ENV_PATH"
    FOUND_ENV=true
    ENV_FILE_FOUND="$ENV_PATH"
    break
  fi
done

if [ "$FOUND_ENV" = false ]; then
  echo ""
  echo "    ⚠️  No .env file found in any of the searched locations."
  echo "    [DEBUG] Current working directory: $(pwd)"
  echo "    [DEBUG] Searched paths:"
  for ENV_PATH in $ENV_PATHS; do
    echo "      - $ENV_PATH"
  done
  echo ""
  echo "    💡 You can manually add config later using:"
  echo "       vault kv put kv/ove/config/{KEY} value=\"{VALUE}\""
  echo "       vault kv put kv/ove/config/public/{KEY} value=\"{VALUE}\""
else
  echo ""
  echo "    ✅ Successfully processed .env file: $ENV_FILE_FOUND"
fi

# Also load from environment variables (for docker-compose overrides)
echo ""
echo "  → Loading configuration from environment variables..."
echo "    [DEBUG] Checking environment variables..."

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
ISSUER_DID_KEY
ISSUER_PUBLIC_KEY_HEX
ISSUER_PRIVATE_KEY_HEX
API_KEY_CRED_DEF_ID
POU_CRED_DEF_ID
OVE_ENGINE_NAME
OVE_SERVICE_DID
CHEQD_DID
STRIPE_BUILD_PLAN_ID
STRIPE_TEST_PLAN_ID
STRIPE_ENABLED
ENABLE_AUTHENTICATION
ENABLE_EXTERNAL_DB
APPLICATION_BASE_URL
CORS_ALLOWED_ORIGINS
CHEQD_ISSUER_DID
"

ENV_VARS_STORED=0
ENV_VARS_SKIPPED=0
ENV_VARS_FOUND=0
IMPORTANT_ENV_VARS=""

for VAR in $ENV_VARS; do
  VALUE=$(eval echo "\$$VAR")
  
  # Special handling for OVE_ISSUER_PRIVATE_KEY_HEX -> ISSUER_PRIVATE_KEY_HEX mapping
  if [ "$VAR" = "ISSUER_PRIVATE_KEY_HEX" ] && [ -z "$VALUE" ] && [ -n "$OVE_ISSUER_PRIVATE_KEY_HEX" ]; then
    VALUE="$OVE_ISSUER_PRIVATE_KEY_HEX"
    echo "      ℹ️  Using OVE_ISSUER_PRIVATE_KEY_HEX for ISSUER_PRIVATE_KEY_HEX"
  fi
  
  if [ -n "$VALUE" ]; then
    ENV_VARS_FOUND=$((ENV_VARS_FOUND + 1))
    
    # Track important variables
    case "$VAR" in
      TEST_ISSUER_DID|ISSUER_DID_KEY|ISSUER_PRIVATE_KEY_HEX|ISSUER_PUBLIC_KEY_HEX)
        if [ -z "$IMPORTANT_ENV_VARS" ]; then
          IMPORTANT_ENV_VARS="$VAR"
        else
          IMPORTANT_ENV_VARS="$IMPORTANT_ENV_VARS, $VAR"
        fi
        echo "      [DEBUG] Found important variable: $VAR (value length: ${#VALUE} chars)"
        ;;
    esac
    
    IS_SECRET=false
    case "$VAR" in
      *PASSWORD*|*SECRET*|*KEY*|*TOKEN*|*MNEMONIC*|*PRIVATE*|*ENCRYPTION*)
        IS_SECRET=true
        ;;
    esac
    
    if [ "$IS_SECRET" = true ]; then
      VAULT_PATH="kv/ove/config/$VAR"
      echo "      🔒 Processing secret env var: $VAR -> $VAULT_PATH"
    else
      VAULT_PATH="kv/ove/config/public/$VAR"
      echo "      📝 Processing config env var: $VAR -> $VAULT_PATH"
    fi
    
    # Only write if it doesn't exist (idempotent)
    if ! vault kv get "$VAULT_PATH" >/dev/null 2>&1; then
      if vault kv put "$VAULT_PATH" value="$VALUE" 2>/dev/null; then
        echo "        ✅ Stored $VAR from environment"
        ENV_VARS_STORED=$((ENV_VARS_STORED + 1))
      else
        echo "        ⚠️  Failed to store $VAR from environment"
      fi
    else
      echo "      ℹ️  $VAR already exists in Vault, skipping"
      ENV_VARS_SKIPPED=$((ENV_VARS_SKIPPED + 1))
    fi
  fi
done

echo ""
echo "    [DEBUG] Environment variables summary:"
echo "      - Found in environment: $ENV_VARS_FOUND variables"
echo "      - Stored: $ENV_VARS_STORED variables"
echo "      - Skipped (already exist): $ENV_VARS_SKIPPED variables"
if [ -n "$IMPORTANT_ENV_VARS" ]; then
  echo "      - Important DID variables from env: $IMPORTANT_ENV_VARS"
fi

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
echo "📋 Verification Commands:"
echo "  To check if TEST_ISSUER_DID is stored:"
echo "    vault kv get kv/ove/config/public/TEST_ISSUER_DID"
echo "  To check if ISSUER_DID_KEY is stored:"
echo "    vault kv get kv/ove/config/ISSUER_DID_KEY"
echo "  To list all public config keys:"
echo "    vault kv list kv/ove/config/public"
echo "  To list all secret keys:"
echo "    vault kv list kv/ove/config"
echo ""
echo "⚠️  WARNING: This uses a dev token. For production, use proper Vault setup with:"
echo "   - Secure token management"
echo "   - TLS/HTTPS"
echo "   - Proper access policies"
echo "   - Key rotation policies"

