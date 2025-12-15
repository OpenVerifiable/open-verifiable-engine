#!/bin/bash
# Quick verification that the Garage fix is complete

set -e

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo ""
echo "╔════════════════════════════════════════════════════════════════╗"
echo "║           Garage S3 Fix Verification                           ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

PASSED=0
FAILED=0

check() {
  local name="$1"
  local command="$2"
  echo -n "  $name... "
  if eval "$command" > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC}"
    PASSED=$((PASSED + 1))
    return 0
  else
    echo -e "${RED}✗${NC}"
    FAILED=$((FAILED + 1))
    return 1
  fi
}

echo "1. Vault Credentials:"
VAULT_KEY=$(docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get -field=value kv/ove/config/public/OVE_S3_ACCESS_KEY 2>&1)
check "  Access key in Vault" "test -n '$VAULT_KEY'"
echo "     → $VAULT_KEY"
echo ""

echo "2. .env File:"
ENV_KEY=$(grep "^OVE_S3_ACCESS_KEY=" .env 2>/dev/null | cut -d= -f2)
check "  Access key in .env" "test -n '$ENV_KEY'"
echo "     → $ENV_KEY"
echo ""

echo "3. Garage:"
check "  Garage container running" "docker compose -f tools/dev-cluster/docker-compose.yml ps garage | grep -q 'Up'"
check "  Key exists in Garage" "docker exec dev-cluster-garage-1 /garage key list 2>&1 | grep -q '$VAULT_KEY'"
check "  Key has bucket permissions" "docker exec dev-cluster-garage-1 /garage bucket info uploads 2>&1 | grep -q '$VAULT_KEY'"
echo ""

echo "4. Credentials Match:"
if [ "$VAULT_KEY" = "$ENV_KEY" ]; then
  echo -e "  ${GREEN}✓${NC} Vault and .env credentials match"
  PASSED=$((PASSED + 1))
else
  echo -e "  ${RED}✗${NC} Vault and .env credentials DO NOT match"
  echo "     Vault: $VAULT_KEY"
  echo "     .env:  $ENV_KEY"
  FAILED=$((FAILED + 1))
fi
echo ""

echo "5. Endpoint Configuration:"
ENV_ENDPOINT=$(grep "^OVE_S3_ENDPOINT=" .env 2>/dev/null | cut -d= -f2 | tr -d '"')
check "  .env has localhost endpoint" "echo '$ENV_ENDPOINT' | grep -q 'localhost:3900'"
echo "     → $ENV_ENDPOINT"
echo ""

echo "══════════════════════════════════════════════════════════════════"
if [ $FAILED -eq 0 ]; then
  echo -e "  ${GREEN}✅ All checks passed! ($PASSED/$((PASSED+FAILED)))${NC}"
  echo ""
  echo "  Ready to restart backend!"
  echo "══════════════════════════════════════════════════════════════════"
  exit 0
else
  echo -e "  ${RED}❌ Some checks failed ($FAILED failed, $PASSED passed)${NC}"
  echo "══════════════════════════════════════════════════════════════════"
  exit 1
fi
