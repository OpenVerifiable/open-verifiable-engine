#!/bin/sh
# Initialize Garage cluster, create keys, buckets, and configure CORS
set -e

export VAULT_ADDR="${VAULT_ADDR:-http://vault:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"
export GARAGE_HOST="${GARAGE_HOST:-garage}"

echo "🚗 Initializing Garage cluster..."

# Install docker CLI and vault CLI
echo "  → Installing docker CLI and vault CLI..."
apk add --no-cache docker-cli curl unzip > /dev/null 2>&1
# Install Vault CLI
VAULT_VERSION="1.18.0"
curl -fsSL "https://releases.hashicorp.com/vault/${VAULT_VERSION}/vault_${VAULT_VERSION}_linux_amd64.zip" -o /tmp/vault.zip 2>/dev/null || {
  echo "  ⚠️  Could not download Vault CLI, trying alternative method..."
  apk add --no-cache vault > /dev/null 2>&1 || echo "  ⚠️  Vault CLI not available via apk"
}
if [ -f /tmp/vault.zip ]; then
  unzip -q /tmp/vault.zip -d /usr/local/bin/ 2>/dev/null || true
  chmod +x /usr/local/bin/vault 2>/dev/null || true
  rm -f /tmp/vault.zip
fi

# Wait for Garage to be ready using docker exec
echo "  → Waiting for Garage to be ready..."
GARAGE_CONTAINER="${GARAGE_HOST:-dev-cluster-garage-1}"
for i in 1 2 3 4 5 6 7 8 9 10; do
  if docker exec "${GARAGE_CONTAINER}" /garage status > /dev/null 2>&1; then
    break
  fi
  echo "    Attempt $i/10..."
  sleep 2
done

if ! docker exec "${GARAGE_CONTAINER}" /garage status > /dev/null 2>&1; then
  echo "❌ Garage is not ready. Exiting."
  exit 1
fi

echo "  ✅ Garage is ready"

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

# Check if cluster is already initialized
GARAGE_CONTAINER="${GARAGE_HOST:-dev-cluster-garage-1}"

# Get node ID from status - improved parsing
echo "  → Getting node ID..."
STATUS_OUTPUT=$(docker exec "${GARAGE_CONTAINER}" /garage status 2>&1 | grep -v "INFO\|netapp")
echo "$STATUS_OUTPUT" | head -5

# Extract node ID (16-char hex string in first column after header)
NODE_ID=$(echo "$STATUS_OUTPUT" | awk 'NR>2 && NF>0 && $1 ~ /^[a-f0-9]{16}$/ {print $1; exit}')

if [ -z "$NODE_ID" ]; then
  echo "  ❌ Could not determine node ID. Status output:"
  echo "$STATUS_OUTPUT"
  exit 1
fi

echo "  ℹ️  Node ID: $NODE_ID"

# Check if node has a role assigned
if docker exec "${GARAGE_CONTAINER}" /garage status 2>/dev/null | grep "$NODE_ID" | grep -q "NO ROLE ASSIGNED"; then
  echo "  → Assigning node role to cluster..."
  docker exec "${GARAGE_CONTAINER}" /garage layout assign --zone dc1 --capacity 100G "$NODE_ID"
  echo "  ✅ Node role assigned"
  
  echo "  → Applying cluster layout..."
  docker exec "${GARAGE_CONTAINER}" /garage layout apply --version 1
  echo "  ✅ Cluster layout applied"
  
  # Wait for layout to be applied
  echo "  → Waiting for layout to stabilize..."
  sleep 5
else
  echo "  ℹ️  Node already has a role assigned"
fi

# Check if we already have valid credentials in Vault (idempotency check)
echo "  → Checking for existing credentials in Vault..."
VAULT_ACCESS_KEY=$(vault kv get -field=value kv/ove/config/public/OVE_S3_ACCESS_KEY 2>/dev/null || echo "")
VAULT_SECRET_KEY=$(vault kv get -field=value kv/ove/config/OVE_S3_SECRET_KEY 2>/dev/null || echo "")

# Check if those credentials are valid in Garage BEFORE cleanup
KEY_EXISTS_IN_GARAGE=false
if [ -n "$VAULT_ACCESS_KEY" ] && [ -n "$VAULT_SECRET_KEY" ]; then
  # Check if the EXACT key ID from Vault exists in Garage
  # Use grep -v to filter out header lines before checking
  if docker exec "${GARAGE_CONTAINER}" /garage key list 2>/dev/null | grep -v "List of keys:" | awk '{print $1}' | grep -q "^${VAULT_ACCESS_KEY}$"; then
    echo "  ✅ Valid credentials already exist in Vault and Garage"
    echo "     Access Key: $VAULT_ACCESS_KEY"
    ACCESS_KEY="$VAULT_ACCESS_KEY"
    SECRET_KEY="$VAULT_SECRET_KEY"
    KEY_EXISTS_IN_GARAGE=true
    
    # Verify bucket permissions exist for this key
    if docker exec "${GARAGE_CONTAINER}" /garage bucket info uploads 2>/dev/null | grep -q "$VAULT_ACCESS_KEY"; then
      echo "  ✅ Key already has bucket permissions"
      SKIP_PERMISSION_GRANT=true
    else
      echo "  ⚠️  Key exists but needs bucket permissions"
      SKIP_PERMISSION_GRANT=false
    fi
  else
    echo "  ⚠️  Vault credentials exist but key not found in Garage"
    KEY_EXISTS_IN_GARAGE=false
  fi
else
  echo "  ℹ️  No existing credentials in Vault"
  KEY_EXISTS_IN_GARAGE=false
fi

# Clean up orphaned keys (only if we're NOT reusing the existing key)
if [ "$KEY_EXISTS_IN_GARAGE" = "false" ]; then
  echo "  → Cleaning up orphaned 'ov' keys from Garage..."
  GARAGE_KEYS=$(docker exec "${GARAGE_CONTAINER}" /garage key list 2>/dev/null | grep -v "List of keys:" | grep "ov" | awk '{print $1}' || echo "")
  if [ -n "$GARAGE_KEYS" ]; then
    for old_key in $GARAGE_KEYS; do
      echo "     Deleting orphaned key: $old_key"
      docker exec "${GARAGE_CONTAINER}" /garage key delete --yes "$old_key" > /dev/null 2>&1 || true
    done
    echo "  ✅ Orphaned keys cleaned up"
  else
    echo "     No orphaned keys to clean up"
  fi
  SKIP_PERMISSION_GRANT=false
fi

# Create new key if the key doesn't exist in Garage (even if it exists in Vault)
if [ "$KEY_EXISTS_IN_GARAGE" = "false" ]; then
  echo "  → Creating new access key 'ov'..."
  KEY_CREATE_OUTPUT=$(docker exec "${GARAGE_CONTAINER}" /garage key create ov 2>&1)
  
  # Extract credentials from create output (secret is only shown at creation)
  ACCESS_KEY=$(echo "$KEY_CREATE_OUTPUT" | grep "Key ID:" | awk '{print $3}' || echo "")
  SECRET_KEY=$(echo "$KEY_CREATE_OUTPUT" | grep "Secret key:" | awk '{print $3}' || echo "")
  
  echo "  ✅ Access key created"
  echo "     Access Key ID: $ACCESS_KEY"
  echo "     Secret Key: ${SECRET_KEY:0:10}..."
  
  if [ -z "$ACCESS_KEY" ] || [ -z "$SECRET_KEY" ]; then
    echo "  ❌ Failed to get access key credentials. Exiting."
    exit 1
  fi
  
  echo "  → Storing credentials in Vault..."
  vault kv put kv/ove/config/public/OVE_S3_ACCESS_KEY value="$ACCESS_KEY" || {
    echo "  ⚠️  Failed to store access key in Vault"
  }
  vault kv put kv/ove/config/OVE_S3_SECRET_KEY value="$SECRET_KEY" || {
    echo "  ⚠️  Failed to store secret key in Vault"
  }
  vault kv put kv/ove/config/public/OVE_S3_ENDPOINT value="http://localhost:3900" || {
    echo "  ⚠️  Failed to store endpoint in Vault"
  }
  echo "  ✅ Credentials stored in Vault"
fi

# Check if bucket already exists
if docker exec "${GARAGE_HOST}" /garage bucket info uploads > /dev/null 2>&1; then
  echo "  ℹ️  Bucket 'uploads' already exists"
else
  echo "  → Creating bucket 'uploads'..."
  docker exec "${GARAGE_CONTAINER}" /garage bucket create uploads || {
    echo "  ⚠️  Bucket creation failed, may already exist"
  }
  echo "  ✅ Bucket 'uploads' created"
fi

# Grant permissions on bucket - use the ACCESS_KEY ID, not the name (skip if already granted)
if [ "$SKIP_PERMISSION_GRANT" != "true" ]; then
  echo "  → Granting permissions on bucket 'uploads' to key $ACCESS_KEY..."
  docker exec "${GARAGE_CONTAINER}" /garage bucket allow uploads --key "$ACCESS_KEY" --read --write --owner || {
    echo "  ⚠️  Permission grant failed, may already be granted"
  }
  echo "  ✅ Permissions granted to $ACCESS_KEY"
else
  echo "  ℹ️  Permissions already granted, skipping"
fi

# Configure CORS using AWS CLI (Garage supports S3 CORS API natively)
# Note: CORS will also be configured by S3Adapter.init() when the backend starts
echo "  → Configuring CORS for bucket 'uploads'..."

# Try to configure CORS using AWS CLI if available
# If not available, S3Adapter.init() will handle it when the backend starts
if command -v aws > /dev/null 2>&1; then
  cat > /tmp/cors.json <<EOF
{
  "CORSRules": [
    {
      "AllowedOrigins": ["*"],
      "AllowedMethods": ["GET", "PUT", "POST", "DELETE", "HEAD", "OPTIONS"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag", "x-amz-server-side-encryption", "x-amz-request-id", "x-amz-id-2"],
      "MaxAgeSeconds": 3600
    }
  ]
}
EOF
  
  aws s3api put-bucket-cors \
    --bucket uploads \
    --cors-configuration file:///tmp/cors.json \
    --endpoint-url "http://garage:3900" \
    --access-key-id "$ACCESS_KEY" \
    --secret-access-key "$SECRET_KEY" \
    --region us-east-1 2>/dev/null && {
    echo "  ✅ CORS configured via AWS CLI"
    rm -f /tmp/cors.json
  } || {
    echo "  ℹ️  CORS configuration via AWS CLI skipped (not available or failed)"
    echo "     CORS will be configured by S3Adapter.init() when backend starts"
    rm -f /tmp/cors.json
  }
else
  echo "  ℹ️  AWS CLI not available, CORS will be configured via S3Adapter.init()"
fi

echo ""
echo "✅ Garage initialized successfully!"
echo ""
echo "Garage Configuration:"
echo "  S3 API: http://${GARAGE_HOST}:3900"
echo "  Admin API: http://${GARAGE_HOST}:3902"
echo "  Bucket: uploads"
echo "  Access Key: $ACCESS_KEY"
echo ""
echo "Credentials stored in Vault:"
echo "  - kv/data/ove/config/public/OVE_S3_ACCESS_KEY"
echo "  - kv/data/ove/config/OVE_S3_SECRET_KEY"
echo "  - kv/data/ove/config/public/OVE_S3_ENDPOINT"

