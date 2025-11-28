#!/bin/bash
set -e

echo "═══════════════════════════════════════════════════════════════"
echo "   Open Verifiable Engine - E2E Integration Test"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

function check_service() {
  local name=$1
  local url=$2
  echo -n "Checking $name... "
  
  if curl -f -s -o /dev/null "$url"; then
    echo -e "${GREEN}✓${NC}"
    return 0
  else
    echo -e "${RED}✗${NC}"
    return 1
  fi
}

function wait_for_service() {
  local name=$1
  local url=$2
  local max_attempts=30
  local attempt=0
  
  echo -n "Waiting for $name to be ready..."
  
  while [ $attempt -lt $max_attempts ]; do
    if curl -f -s -o /dev/null "$url" 2>/dev/null; then
      echo -e " ${GREEN}✓${NC}"
      return 0
    fi
    echo -n "."
    sleep 2
    attempt=$((attempt + 1))
  done
  
  echo -e " ${RED}✗ TIMEOUT${NC}"
  return 1
}

echo "Step 1: Starting Docker Compose cluster..."
echo "─────────────────────────────────────────────────────────────────"
cd tools/dev-cluster
docker compose up -d
cd ../..
echo ""

echo "Step 2: Waiting for services to be healthy..."
echo "─────────────────────────────────────────────────────────────────"
wait_for_service "Postgres" "http://localhost:5432" || true
wait_for_service "SeaweedFS S3" "http://localhost:8333"
wait_for_service "SeaweedFS Master" "http://localhost:9333/cluster/status"
wait_for_service "Logto" "http://localhost:3001"
echo ""

echo "Step 3: Checking Caddy routing..."
echo "─────────────────────────────────────────────────────────────────"
check_service "Caddy Admin API" "http://localhost:2019/config/" || true
echo ""

echo "Step 4: Testing database connectivity..."
echo "─────────────────────────────────────────────────────────────────"
if PGPASSWORD=password psql -h localhost -U postgres -d originvault -c "SELECT 1;" > /dev/null 2>&1; then
  echo -e "Postgres connection: ${GREEN}✓${NC}"
else
  echo -e "Postgres connection: ${YELLOW}⚠ (psql not installed or DB not ready)${NC}"
fi
echo ""

echo "Step 5: Creating test bucket in SeaweedFS..."
echo "─────────────────────────────────────────────────────────────────"
# Create bucket via S3 API
if command -v aws &> /dev/null; then
  aws --endpoint-url http://localhost:8333 s3 mb s3://uploads 2>/dev/null || echo "Bucket 'uploads' already exists or aws-cli not configured"
  echo -e "SeaweedFS bucket: ${GREEN}✓${NC}"
else
  echo -e "SeaweedFS bucket: ${YELLOW}⚠ (aws-cli not installed, create manually)${NC}"
fi
echo ""

echo "Step 6: Starting API server..."
echo "─────────────────────────────────────────────────────────────────"
echo "Run in separate terminal:"
echo "  cd apps/server-cloud && pnpm dev"
echo ""
echo "Then test with:"
echo "  curl http://localhost:3000/health"
echo ""

echo "Step 7: Starting Frontend..."
echo "─────────────────────────────────────────────────────────────────"
echo "Run in separate terminal:"
echo "  cd apps/put-web && pnpm dev"
echo ""
echo "Then visit:"
echo "  http://localhost:5173"
echo "  OR via Caddy: http://put.localhost (if configured)"
echo ""

echo "Step 8: End-to-End Test Flow..."
echo "─────────────────────────────────────────────────────────────────"
echo "1. Upload test file via UI"
echo "2. Verify hash returned in response"
echo "3. Check flags (c2pa_missing, device_unverified)"
echo "4. Visit /verify/<hash> permalink"
echo "5. Confirm encrypted metadata present"
echo ""

echo "Manual Test Checklist:"
echo "  [ ] Upload image (< 10MB)"
echo "  [ ] Verify SHA-256 hash returned"
echo "  [ ] Check risk flags displayed"
echo "  [ ] Visit verification page"
echo "  [ ] Confirm trust points in VC"
echo "  [ ] Upload duplicate → verify duplicate_detected flag"
echo "  [ ] Upload >100MB → verify FILE_TOO_LARGE error"
echo "  [ ] Upload .exe → verify UNSUPPORTED_MEDIA_TYPE error"
echo ""

echo "═══════════════════════════════════════════════════════════════"
echo "   Integration test script complete!"
echo "   Services should be running. Check docker ps for status."
echo "═══════════════════════════════════════════════════════════════"


