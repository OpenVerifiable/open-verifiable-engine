#!/bin/sh
# Generate SeaweedFS S3 config from Vault credentials
set -e

export VAULT_ADDR="${VAULT_ADDR:-http://vault:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"

echo "🔐 Fetching S3 credentials from Vault..."

# Wait for Vault
for i in 1 2 3 4 5; do
  if vault status > /dev/null 2>&1; then
    break
  fi
  sleep 2
done

# Fetch credentials
ACCESS_KEY=$(vault kv get -field=value kv/ove/config/public/OVE_S3_ACCESS_KEY)
SECRET_KEY=$(vault kv get -field=value kv/ove/config/OVE_S3_SECRET_KEY)

# Generate s3.json with CORS configuration
cat > /etc/seaweedfs/s3.json <<EOF
{
  "identities": [
    {
      "name": "seaweedfs_admin",
      "credentials": [
        {
          "accessKey": "${ACCESS_KEY}",
          "secretKey": "${SECRET_KEY}"
        }
      ],
      "actions": ["Read", "Write", "List", "Tagging", "Admin"]
    }
  ]
}
EOF

echo "✅ SeaweedFS S3 config generated"

