#!/bin/bash
# Comprehensive infrastructure health check
# Tests all services in the dev cluster

set -e

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║        Infrastructure Health Check                             ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

cd "$(dirname "$0")/.." || exit 1

check_service() {
  local service_name=$1
  local health_command=$2
  echo -n "  Checking $service_name... "
  if eval "$health_command" > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC}"
    return 0
  else
    echo -e "${RED}✗${NC}"
    return 1
  fi
}

echo -e "${BLUE}Docker Services:${NC}"
check_service "PostgreSQL" "docker compose exec -T postgres pg_isready -U postgres"
check_service "Vault" "docker compose exec -T vault vault status"
check_service "Garage" "docker compose exec -T garage /garage status"
check_service "Logto" "curl -sf http://localhost:3001/api/health"
check_service "Studio" "curl -sf http://localhost:3003/health"
echo ""

echo -e "${BLUE}S3 Connectivity:${NC}"
check_service "Garage S3 API (port 3900)" "nc -z localhost 3900"
echo ""

echo -e "${BLUE}Vault Configuration:${NC}"
check_service "S3 Access Key in Vault" "docker compose exec -T vault vault kv get -field=value kv/ove/config/public/OVE_S3_ACCESS_KEY"
check_service "S3 Secret Key in Vault" "docker compose exec -T vault vault kv get -field=value kv/ove/config/OVE_S3_SECRET_KEY"
check_service "S3 Endpoint in Vault" "docker compose exec -T vault vault kv get -field=value kv/ove/config/public/OVE_S3_ENDPOINT"
echo ""

echo -e "${BLUE}Garage Cluster:${NC}"
check_service "Garage Cluster Healthy" "docker compose exec -T garage /garage status | grep -q 'HEALTHY'"
check_service "Garage Bucket 'uploads'" "docker compose exec -T garage /garage bucket list | grep -q 'uploads'"
check_service "Garage Access Key 'ov'" "docker compose exec -T garage /garage key list | grep -q 'ov'"
echo ""

echo "Health check complete."
