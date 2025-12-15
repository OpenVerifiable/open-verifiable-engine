#!/bin/bash
# Test S3 API directly to configure CORS and verify it works
# This bypasses docker-compose service issues

set -e

echo "Testing S3 API CORS configuration..."

# Use credentials from environment or defaults
ACCESS_KEY="${OVE_S3_ACCESS_KEY:-sf7tygngvzuq2jnwixfo6}"
SECRET_KEY="${OVE_S3_SECRET_KEY:-secretkey}"
ENDPOINT="${OVE_S3_ENDPOINT:-http://localhost:8333}"
BUCKET="uploads"

# Install aws-cli if not available
if ! command -v aws &> /dev/null; then
    echo "Installing aws-cli..."
    pip3 install --quiet awscli-local 2>/dev/null || pip3 install --quiet awscli 2>/dev/null || {
        echo "❌ Could not install aws-cli. Install manually: pip3 install awscli"
        exit 1
    }
fi

echo "✅ AWS CLI available"
echo ""

# Configure AWS CLI
export AWS_ACCESS_KEY_ID="$ACCESS_KEY"
export AWS_SECRET_ACCESS_KEY="$SECRET_KEY"
export AWS_DEFAULT_REGION="us-east-1"

# Create CORS configuration file
cat > /tmp/cors-config.json <<EOF
{
  "CORSRules": [
    {
      "AllowedOrigins": ["*"],
      "AllowedMethods": ["GET", "PUT", "POST", "DELETE", "HEAD"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag", "x-amz-server-side-encryption", "x-amz-request-id", "x-amz-id-2"],
      "MaxAgeSeconds": 3600
    }
  ]
}
EOF

echo "📄 CORS configuration:"
cat /tmp/cors-config.json
echo ""

# Try to put CORS configuration
echo "🔧 Applying CORS configuration to bucket '${BUCKET}'..."
aws --endpoint-url="${ENDPOINT}" \
    s3api put-bucket-cors \
    --bucket "${BUCKET}" \
    --cors-configuration file:///tmp/cors-config.json 2>&1 || {
    echo "❌ Failed to apply CORS via S3 API"
    echo ""
    echo "This might mean:"
    echo "1. Bucket doesn't exist yet"
    echo "2. SeaweedFS S3 API doesn't support PutBucketCors"
    echo "3. Credentials are incorrect"
    exit 1
}

echo "✅ CORS configuration applied successfully"
echo ""

# Verify CORS configuration
echo "🔍 Verifying CORS configuration..."
aws --endpoint-url="${ENDPOINT}" \
    s3api get-bucket-cors \
    --bucket "${BUCKET}" 2>&1 || {
    echo "❌ Could not retrieve CORS configuration"
}

echo ""
echo "🧪 Testing OPTIONS request..."
curl -i -X OPTIONS \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type" \
  "${ENDPOINT}/${BUCKET}/test.txt"

# Cleanup
rm -f /tmp/cors-config.json


