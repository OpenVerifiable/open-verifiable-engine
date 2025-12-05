#!/bin/sh
# Configure CORS for SeaweedFS S3 buckets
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
ENDPOINT="${OVE_S3_ENDPOINT:-http://s3:8333}"

echo "✅ Configuring CORS for uploads bucket..."

# Wait for S3 service to be ready
for i in 1 2 3 4 5; do
  if curl -s -f "${ENDPOINT}" > /dev/null 2>&1; then
    break
  fi
  echo "  Waiting for S3 service... ($i/5)"
  sleep 2
done

# Create CORS configuration XML
CORS_CONFIG='<?xml version="1.0" encoding="UTF-8"?>
<CORSConfiguration>
  <CORSRule>
    <AllowedOrigin>*</AllowedOrigin>
    <AllowedMethod>GET</AllowedMethod>
    <AllowedMethod>PUT</AllowedMethod>
    <AllowedMethod>POST</AllowedMethod>
    <AllowedMethod>DELETE</AllowedMethod>
    <AllowedMethod>HEAD</AllowedMethod>
    <AllowedHeader>*</AllowedHeader>
    <ExposeHeader>ETag</ExposeHeader>
    <ExposeHeader>x-amz-server-side-encryption</ExposeHeader>
    <ExposeHeader>x-amz-request-id</ExposeHeader>
    <ExposeHeader>x-amz-id-2</ExposeHeader>
    <MaxAgeSeconds>3600</MaxAgeSeconds>
  </CORSRule>
</CORSConfiguration>'

# Use AWS CLI if available, otherwise use curl with AWS signature
if command -v aws > /dev/null 2>&1; then
  AWS_ACCESS_KEY_ID="${ACCESS_KEY}" \
  AWS_SECRET_ACCESS_KEY="${SECRET_KEY}" \
  aws --endpoint-url="${ENDPOINT}" \
    s3api put-bucket-cors \
    --bucket uploads \
    --cors-configuration "${CORS_CONFIG}"
  echo "✅ CORS configured via AWS CLI"
else
  echo "⚠️  AWS CLI not available, CORS will be configured via config file"
  echo "   Note: You may need to configure CORS programmatically via S3 API"
fi

