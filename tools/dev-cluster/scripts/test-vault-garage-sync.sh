#!/bin/bash
set -e

GREEN='\033[0;32m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "\n${BLUE}╔════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║     Test: Vault Credentials Match Garage Credentials          ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════════════════════╝${NC}\n"

FAILED=0

# 1. Get credentials from Vault
echo "1. Fetching credentials from Vault..."
VAULT_ACCESS_KEY=$(docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get -field=value kv/ove/config/public/OVE_S3_ACCESS_KEY 2>/dev/null || echo "")
VAULT_SECRET_KEY=$(docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get -field=value kv/ove/config/OVE_S3_SECRET_KEY 2>/dev/null || echo "")

if [ -z "$VAULT_ACCESS_KEY" ] || [ -z "$VAULT_SECRET_KEY" ]; then
  echo -e "${RED}✗ Credentials not found in Vault${NC}"
  exit 1
fi

echo -e "${GREEN}✓${NC} Vault Access Key: $VAULT_ACCESS_KEY"
echo -e "${GREEN}✓${NC} Vault Secret Key: ${VAULT_SECRET_KEY:0:10}..."

# 2. Check if key exists in Garage
echo ""
echo "2. Checking if key exists in Garage..."
if docker exec dev-cluster-garage-1 /garage key list 2>/dev/null | grep -q "^  $VAULT_ACCESS_KEY"; then
  echo -e "${GREEN}✓${NC} Key $VAULT_ACCESS_KEY exists in Garage"
else
  echo -e "${RED}✗ Key $VAULT_ACCESS_KEY NOT FOUND in Garage${NC}"
  echo "   Available keys:"
  docker exec dev-cluster-garage-1 /garage key list 2>/dev/null | grep "^  GK"
  FAILED=1
fi

# 3. Test credentials against Garage S3 API
echo ""
echo "3. Testing credentials against Garage S3 API..."
TEST_RESULT=$(docker run --rm --network dev-cluster_default \
  -e AWS_ACCESS_KEY_ID="$VAULT_ACCESS_KEY" \
  -e AWS_SECRET_ACCESS_KEY="$VAULT_SECRET_KEY" \
  amazon/aws-cli --endpoint-url http://garage:3900 s3 ls s3://uploads/ 2>&1 || echo "FAILED")

if echo "$TEST_RESULT" | grep -q "FAILED\|InvalidAccessKeyId\|SignatureDoesNotMatch\|403"; then
  echo -e "${RED}✗ Credentials FAILED to authenticate${NC}"
  echo "   Error: $TEST_RESULT"
  FAILED=1
else
  echo -e "${GREEN}✓${NC} Credentials successfully authenticated"
  echo "   Bucket contents:"
  echo "$TEST_RESULT" | head -5
fi

# 4. Summary
echo ""
if [ $FAILED -eq 0 ]; then
  echo -e "${GREEN}╔════════════════════════════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}║          ✅ ALL TESTS PASSED ✅                                ║${NC}"
  echo -e "${GREEN}╚════════════════════════════════════════════════════════════════╝${NC}\n"
  exit 0
else
  echo -e "${RED}╔════════════════════════════════════════════════════════════════╗${NC}"
  echo -e "${RED}║          ❌ TESTS FAILED ❌                                    ║${NC}"
  echo -e "${RED}╚════════════════════════════════════════════════════════════════╝${NC}\n"
  echo -e "${BLUE}DIAGNOSIS:${NC}"
  echo "  Vault has credentials that don't match Garage's actual key."
  echo "  This usually happens when:"
  echo "    1. garage-init created a new key"
  echo "    2. But stored the WRONG secret in Vault"
  echo ""
  echo -e "${BLUE}FIX:${NC}"
  echo "  Run: ./scripts/reset-and-provision.sh"
  echo "  This will recreate credentials properly."
  exit 1
fi
