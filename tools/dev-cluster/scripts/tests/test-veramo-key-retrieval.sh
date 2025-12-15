#!/bin/bash
# Test: Verify Veramo can retrieve imported keys
# This test ensures that after importing a DID and key, Veramo's KeyStore
# can actually find and retrieve the key using keyManagerGet().

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_result() {
  local test_name="$1"
  local status="$2"
  local message="$3"
  if [ "$status" = "PASS" ]; then
    echo -e "  ${GREEN}✅${NC} $test_name: $message"
  elif [ "$status" = "FAIL" ]; then
    echo -e "  ${RED}❌${NC} $test_name: $message"
  else
    echo -e "  ${YELLOW}⚠️${NC} $test_name: $message"
  fi
}

# Find compose directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_DIR="$(cd "$SCRIPT_DIR/../../.." && pwd)"
ENGINE_ROOT="$(cd "$COMPOSE_DIR/../.." && pwd)"

echo "🧪 Testing Veramo Key Retrieval After Import"
echo ""

# Test 1: Verify key exists in database with all required fields
test_key_exists_in_database() {
  echo "Test 1: Verify key exists in database with required fields..."
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Key in database" "SKIP" "Docker not available"
    return
  fi
  
  cd "$COMPOSE_DIR"
  
  # Get test DID from .env (try multiple locations)
  local test_did=""
  if [ -f "$ENGINE_ROOT/.env" ]; then
    test_did=$(grep "^TEST_ISSUER_DID=" "$ENGINE_ROOT/.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  elif [ -f "$COMPOSE_DIR/../../.env" ]; then
    test_did=$(grep "^TEST_ISSUER_DID=" "$COMPOSE_DIR/../../.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  fi
  
  if [ -z "$test_did" ]; then
    print_result "Key in database" "SKIP" "TEST_ISSUER_DID not in .env"
    return
  fi
  
  local kid="${test_did}#key-1"
  
  # Check if key exists with all required fields
  local key_info=$(docker compose exec -T postgres psql -U postgres -d originvault -c "
    SELECT 
      kid,
      kms,
      type,
      LENGTH(\"publicKeyHex\") as public_key_len,
      LENGTH(\"privateKeyHex\") as private_key_len,
      \"publicKeyHex\" IS NOT NULL AND \"publicKeyHex\" != '' as has_public,
      \"privateKeyHex\" IS NOT NULL AND \"privateKeyHex\" != '' as has_private,
      \"customerId\" IS NOT NULL as has_customer
    FROM key 
    WHERE kid = '$kid';
  " 2>&1 | grep "$kid" || echo "")
  
  if [ -z "$key_info" ]; then
    print_result "Key in database" "FAIL" "Key not found in database"
    echo "   ${YELLOW}💡 Run: cd tools/dev-cluster/scripts && source lib/logto-bootstrap-lib.sh && import_test_issuer_did_to_veramo originvault${NC}"
    return
  fi
  
  # Parse the results
  local has_public=$(echo "$key_info" | awk '{print $6}' | tr -d ' ')
  local has_private=$(echo "$key_info" | awk '{print $7}' | tr -d ' ')
  local has_customer=$(echo "$key_info" | awk '{print $8}' | tr -d ' ')
  local public_key_len=$(echo "$key_info" | awk '{print $4}' | tr -d ' ')
  local kms=$(echo "$key_info" | awk '{print $2}' | tr -d ' ')
  
  local issues=()
  if [ "$has_public" != "t" ] || [ "$public_key_len" -lt 64 ]; then
    issues+=("missing or invalid publicKeyHex")
  fi
  if [ "$has_private" != "t" ]; then
    issues+=("missing privateKeyHex")
  fi
  if [ "$has_customer" != "t" ]; then
    issues+=("missing customerId")
  fi
  if [ "$kms" != "postgres" ]; then
    issues+=("wrong KMS (got: $kms, expected: postgres)")
  fi
  
  if [ ${#issues[@]} -eq 0 ]; then
    print_result "Key in database" "PASS" "Key exists with all required fields"
    echo "   ${BLUE}KMS: $kms, Public key: ${public_key_len} chars, Has private: $has_private, Has customer: $has_customer${NC}"
  else
    print_result "Key in database" "FAIL" "Key missing: $(IFS=', '; echo "${issues[*]}")"
  fi
}

# Test 2: Verify identifier exists and is associated with customer
test_identifier_exists() {
  echo ""
  echo "Test 2: Verify identifier exists and is associated with customer..."
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Identifier in database" "SKIP" "Docker not available"
    return
  fi
  
  cd "$COMPOSE_DIR"
  
  local test_did=$(grep "^TEST_ISSUER_DID=" "$ENGINE_ROOT/.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  
  if [ -z "$test_did" ]; then
    print_result "Identifier in database" "SKIP" "TEST_ISSUER_DID not in .env"
    return
  fi
  
  local identifier_info=$(docker compose exec -T postgres psql -U postgres -d originvault -c "
    SELECT 
      did,
      provider,
      \"controllerKeyId\",
      \"customerId\" IS NOT NULL as has_customer
    FROM identifier 
    WHERE did = '$test_did';
  " 2>&1 | grep "$test_did" || echo "")
  
  if [ -z "$identifier_info" ]; then
    print_result "Identifier in database" "FAIL" "Identifier not found"
    return
  fi
  
  local has_customer=$(echo "$identifier_info" | awk '{print $4}' | tr -d ' ')
  
  if [ "$has_customer" = "t" ]; then
    print_result "Identifier in database" "PASS" "Identifier exists with customer association"
  else
    print_result "Identifier in database" "FAIL" "Identifier exists but not associated with customer"
  fi
}

# Test 3: Simulate Veramo KeyStore.getKey() query
test_veramo_key_lookup() {
  echo ""
  echo "Test 3: Simulate Veramo KeyStore.getKey() lookup..."
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Veramo key lookup" "SKIP" "Docker not available"
    return
  fi
  
  cd "$COMPOSE_DIR"
  
  local test_did=$(grep "^TEST_ISSUER_DID=" "$ENGINE_ROOT/.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  
  if [ -z "$test_did" ]; then
    print_result "Veramo key lookup" "SKIP" "TEST_ISSUER_DID not in .env"
    return
  fi
  
  local kid="${test_did}#key-1"
  
  # This is what Veramo's KeyStore.getKey() does (simplified)
  # It uses TypeORM's findOneBy({ kid })
  local key_found=$(docker compose exec -T postgres psql -U postgres -d originvault -t -A -c "
    SELECT kid 
    FROM key 
    WHERE kid = '$kid' 
      AND \"publicKeyHex\" IS NOT NULL 
      AND \"publicKeyHex\" != '';
  " 2>&1 | tr -d ' ' || echo "")
  
  if [ "$key_found" = "$kid" ]; then
    print_result "Veramo key lookup" "PASS" "Key can be found by Veramo KeyStore"
  else
    print_result "Veramo key lookup" "FAIL" "Key not found or has empty publicKeyHex"
    echo "   ${YELLOW}💡 Veramo's KeyStore.getKey() requires non-empty publicKeyHex${NC}"
  fi
}

# Test 4: Verify Studio can find key via KeyService
test_studio_key_service_lookup() {
  echo ""
  echo "Test 4: Verify Studio KeyService can find key (with customer filter)..."
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Studio KeyService lookup" "SKIP" "Docker not available"
    return
  fi
  
  cd "$COMPOSE_DIR"
  
  local test_did=$(grep "^TEST_ISSUER_DID=" "$ENGINE_ROOT/.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  
  if [ -z "$test_did" ]; then
    print_result "Studio KeyService lookup" "SKIP" "TEST_ISSUER_DID not in .env"
    return
  fi
  
  local kid="${test_did}#key-1"
  
  # Get system admin customer ID
  local customer_id=$(docker compose exec -T postgres psql -U postgres -d originvault -t -A -c "
    SELECT \"customerId\" FROM customer WHERE email = 'admin@originvault.io' LIMIT 1;
  " 2>&1 | tr -d ' ' || echo "")
  
  if [ -z "$customer_id" ]; then
    print_result "Studio KeyService lookup" "SKIP" "System admin customer not found"
    return
  fi
  
  # Studio's KeyService.find({ kid, customer }) query
  local key_found=$(docker compose exec -T postgres psql -U postgres -d originvault -t -A -c "
    SELECT kid 
    FROM key 
    WHERE kid = '$kid' 
      AND \"customerId\" = '$customer_id';
  " 2>&1 | tr -d ' ' || echo "")
  
  if [ "$key_found" = "$kid" ]; then
    print_result "Studio KeyService lookup" "PASS" "Key found with customer filter"
  else
    print_result "Studio KeyService lookup" "FAIL" "Key not found for customer $customer_id"
    echo "   ${YELLOW}💡 Studio's KeyService requires customer association${NC}"
  fi
}

# Run all tests
test_key_exists_in_database
test_identifier_exists
test_veramo_key_lookup
test_studio_key_service_lookup

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Test Summary"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "These tests verify that:"
echo "  1. Key exists in database with publicKeyHex, privateKeyHex, customerId, and correct KMS"
echo "  2. Identifier exists and is associated with customer"
echo "  3. Veramo KeyStore.getKey() can find the key (requires non-empty publicKeyHex)"
echo "  4. Studio KeyService.find() can find the key (requires customer association)"
echo ""
echo "If any test fails, credential signing will fail with 'key_not_found' error."

