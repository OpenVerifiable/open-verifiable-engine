#!/bin/bash
# Comprehensive Garage setup validation script
set -e

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║        Garage S3 Setup Validation                              ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

FAILED=0
PASSED=0

check_test() {
  local test_name=$1
  local test_cmd=$2
  
  echo -n "  Testing $test_name... "
  
  if eval "$test_cmd" > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC}"
    ((PASSED++))
    return 0
  else
    echo -e "${RED}✗${NC}"
    ((FAILED++))
    return 1
  fi
}

cd "$(dirname "$0")/.." || exit 1

echo -e "${BLUE}1. Garage Service Status${NC}"
check_test "Garage container running" "docker compose ps garage | grep -q 'healthy'"
check_test "Garage S3 API (port 3900)" "curl -s -f -m 2 http://localhost:3900 || curl -s -m 2 http://localhost:3900 | grep -q ''"
check_test "Garage Admin API (port 3902)" "curl -s -f -m 2 http://localhost:3902/health || curl -s -m 2 http://localhost:3902 | grep -q ''"
echo ""

echo -e "${BLUE}2. Garage Cluster Status${NC}"
check_test "Cluster initialized" "docker compose exec -T garage /garage status | grep -q 'HEALTHY'"
check_test "Node has role assigned" "! docker compose exec -T garage /garage status | grep -q 'NO ROLE ASSIGNED'"
echo ""

echo -e "${BLUE}3. Bucket Configuration${NC}"
check_test "Bucket 'uploads' exists" "docker compose exec -T garage /garage bucket list | grep -q 'uploads'"
echo ""

echo -e "${BLUE}4. Access Key Configuration${NC}"
# Get access key from Vault
ACCESS_KEY=$(docker compose exec -T -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/public/OVE_S3_ACCESS_KEY 2>/dev/null || echo "")

if [ -z "$ACCESS_KEY" ]; then
  echo -e "  ${RED}✗${NC} Access key not found in Vault"
  ((FAILED++))
else
  echo -e "  ${GREEN}✓${NC} Access key in Vault: $ACCESS_KEY"
  ((PASSED++))
  
  # Check key exists in Garage
  check_test "Key exists in Garage" "docker compose exec -T garage /garage key list | grep -q '$ACCESS_KEY'"
  
  # Check key has permissions
  check_test "Key has bucket permissions" "docker compose exec -T garage /garage key info '$ACCESS_KEY' | grep -q 'RWO.*uploads'"
fi
echo ""

echo -e "${BLUE}5. Vault Configuration${NC}"
check_test "S3 Access Key in Vault" "docker compose exec -T -e VAULT_TOKEN=dev-root-token vault vault kv get kv/ove/config/public/OVE_S3_ACCESS_KEY"
check_test "S3 Secret Key in Vault" "docker compose exec -T -e VAULT_TOKEN=dev-root-token vault vault kv get kv/ove/config/OVE_S3_SECRET_KEY"
check_test "S3 Endpoint in Vault" "docker compose exec -T -e VAULT_TOKEN=dev-root-token vault vault kv get kv/ove/config/public/OVE_S3_ENDPOINT"

# Verify endpoint is localhost (not 'garage')
ENDPOINT=$(docker compose exec -T -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/public/OVE_S3_ENDPOINT 2>/dev/null || echo "")
if [[ "$ENDPOINT" == *"localhost"* ]]; then
  echo -e "  ${GREEN}✓${NC} Endpoint uses localhost: $ENDPOINT"
  ((PASSED++))
else
  echo -e "  ${RED}✗${NC} Endpoint should use localhost, not: $ENDPOINT"
  ((FAILED++))
fi
echo ""

echo -e "${BLUE}6. S3 Connectivity Test${NC}"
if [ -n "$ACCESS_KEY" ]; then
  SECRET_KEY=$(docker compose exec -T -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/OVE_S3_SECRET_KEY 2>/dev/null || echo "")
  
  if [ -n "$SECRET_KEY" ]; then
    # Create test script
    cat > /tmp/test-garage-conn.mjs << 'EOF'
import { S3Client, ListBucketsCommand } from '@aws-sdk/client-s3';

const accessKey = process.argv[2];
const secretKey = process.argv[3];

const client = new S3Client({
  endpoint: 'http://localhost:3900',
  region: 'us-east-1',
  credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
  forcePathStyle: true,
});

try {
  const response = await client.send(new ListBucketsCommand({}));
  console.log(`Connected! Found ${response.Buckets.length} bucket(s)`);
  process.exit(0);
} catch (error) {
  console.error('Connection failed:', error.message);
  process.exit(1);
}
EOF
    
    check_test "S3 API connectivity" "node /tmp/test-garage-conn.mjs '$ACCESS_KEY' '$SECRET_KEY'"
    rm -f /tmp/test-garage-conn.mjs
  else
    echo -e "  ${YELLOW}⚠${NC}  Secret key not available - skipping connectivity test"
  fi
else
  echo -e "  ${YELLOW}⚠${NC}  Access key not available - skipping connectivity test"
fi
echo ""

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║                        Summary                                 ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo -e "  ${GREEN}Passed: $PASSED${NC}"
if [ $FAILED -gt 0 ]; then
  echo -e "  ${RED}Failed: $FAILED${NC}"
  echo ""
  echo -e "${YELLOW}Recommendations:${NC}"
  echo "  1. Run: docker compose up garage-init"
  echo "  2. Check Garage logs: docker compose logs garage"
  echo "  3. Verify Vault: docker compose logs vault"
  exit 1
else
  echo -e "  ${GREEN}Failed: $FAILED${NC}"
  echo ""
  echo -e "  ${GREEN}✅ All checks passed! Garage is configured correctly.${NC}"
  exit 0
fi

