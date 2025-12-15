#!/bin/bash
# Test: Complete end-to-end test of ove init DID import
# This test simulates the full ove init flow and verifies the DID is correctly imported
# with all required fields (publicKeyHex, privateKeyHex, customerId, correct KMS)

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

echo "🧪 Complete ove init DID Import Test"
echo ""
echo "This test verifies that after running the import function (as ove init does),"
echo "the DID and key are correctly stored with all required fields."
echo ""

# Test 1: Verify import function can derive public key
test_import_derives_public_key() {
  echo "Test 1: Verify import function derives public key when missing..."
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Import derives public key" "SKIP" "Docker not available"
    return
  fi
  
  cd "$COMPOSE_DIR"
  
  # Check if Node.js is available in logto-init container
  local node_available=$(docker compose run --rm --entrypoint sh logto-init -c "command -v node > /dev/null 2>&1 && echo yes || echo no" 2>&1 | grep -E "yes|no" | head -1 || echo "no")
  
  if [ "$node_available" != "yes" ]; then
    print_result "Import derives public key" "FAIL" "Node.js not available in logto-init container"
    echo "   ${YELLOW}💡 The import function cannot derive public keys without Node.js${NC}"
    echo "   ${YELLOW}💡 Fix: Add 'nodejs npm' to apk add in init-logto.sh${NC}"
    return
  fi
  
  # Check if @noble/curves can be installed/used
  local noble_test=$(docker compose run --rm --entrypoint sh logto-init -c "
    npm init -y > /dev/null 2>&1 && \
    npm install @noble/curves > /dev/null 2>&1 && \
    node -e \"const { ed25519 } = require('@noble/curves/ed25519'); console.log('ok');\" 2>&1
  " 2>&1 | grep "ok" || echo "fail")
  
  if [ "$noble_test" = "ok" ]; then
    print_result "Import derives public key" "PASS" "@noble/curves can be installed and used"
  else
    print_result "Import derives public key" "FAIL" "@noble/curves installation/usage failed"
    echo "   ${YELLOW}💡 Check npm registry access in container${NC}"
  fi
}

# Test 2: Verify key has all required fields after import
test_key_has_required_fields() {
  echo ""
  echo "Test 2: Verify imported key has all required fields..."
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Key has required fields" "SKIP" "Docker not available"
    return
  fi
  
  cd "$COMPOSE_DIR"
  
  # Get test DID from .env
  local test_did=""
  if [ -f "$ENGINE_ROOT/.env" ]; then
    test_did=$(grep "^TEST_ISSUER_DID=" "$ENGINE_ROOT/.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  elif [ -f "$COMPOSE_DIR/../../.env" ]; then
    test_did=$(grep "^TEST_ISSUER_DID=" "$COMPOSE_DIR/../../.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  fi
  
  if [ -z "$test_did" ]; then
    print_result "Key has required fields" "SKIP" "TEST_ISSUER_DID not in .env"
    return
  fi
  
  local kid="${test_did}#key-1"
  
  # Check all required fields
  local key_check=$(docker compose exec -T postgres psql -U postgres -d originvault -c "
    SELECT 
      CASE 
        WHEN kid IS NULL THEN 'missing_kid'
        WHEN kms != 'postgres' THEN 'wrong_kms'
        WHEN type != 'Ed25519' THEN 'wrong_type'
        WHEN \"publicKeyHex\" IS NULL OR \"publicKeyHex\" = '' THEN 'missing_public'
        WHEN LENGTH(\"publicKeyHex\") < 64 THEN 'invalid_public'
        WHEN \"privateKeyHex\" IS NULL OR \"privateKeyHex\" = '' THEN 'missing_private'
        WHEN LENGTH(\"privateKeyHex\") < 64 THEN 'invalid_private'
        WHEN \"customerId\" IS NULL THEN 'missing_customer'
        ELSE 'ok'
      END as status
    FROM key 
    WHERE kid = '$kid';
  " 2>&1 | grep -E "missing_|wrong_|invalid_|ok" | head -1 || echo "not_found")
  
  if [ "$key_check" = "ok" ]; then
    print_result "Key has required fields" "PASS" "All required fields present and valid"
  elif [ "$key_check" = "not_found" ]; then
    print_result "Key has required fields" "FAIL" "Key not found in database"
    echo "   ${YELLOW}💡 Run: cd tools/dev-cluster/scripts && source lib/logto-bootstrap-lib.sh && import_test_issuer_did_to_veramo originvault${NC}"
  else
    print_result "Key has required fields" "FAIL" "Key has issue: $key_check"
    case "$key_check" in
      missing_public|invalid_public)
        echo "   ${YELLOW}💡 Public key derivation failed or was not performed${NC}"
        ;;
      missing_customer)
        echo "   ${YELLOW}💡 Key not associated with customer${NC}"
        ;;
      wrong_kms)
        echo "   ${YELLOW}💡 Wrong KMS name (should be 'postgres')${NC}"
        ;;
    esac
  fi
}

# Test 3: Verify identifier has customer association
test_identifier_has_customer() {
  echo ""
  echo "Test 3: Verify identifier is associated with customer..."
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Identifier has customer" "SKIP" "Docker not available"
    return
  fi
  
  cd "$COMPOSE_DIR"
  
  local test_did=""
  if [ -f "$ENGINE_ROOT/.env" ]; then
    test_did=$(grep "^TEST_ISSUER_DID=" "$ENGINE_ROOT/.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  elif [ -f "$COMPOSE_DIR/../../.env" ]; then
    test_did=$(grep "^TEST_ISSUER_DID=" "$COMPOSE_DIR/../../.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  fi
  
  if [ -z "$test_did" ]; then
    print_result "Identifier has customer" "SKIP" "TEST_ISSUER_DID not in .env"
    return
  fi
  
  local has_customer=$(docker compose exec -T postgres psql -U postgres -d originvault -t -A -c "
    SELECT CASE WHEN \"customerId\" IS NOT NULL THEN 'yes' ELSE 'no' END
    FROM identifier 
    WHERE did = '$test_did';
  " 2>&1 | tr -d ' ' || echo "not_found")
  
  if [ "$has_customer" = "yes" ]; then
    print_result "Identifier has customer" "PASS" "Identifier associated with customer"
  elif [ "$has_customer" = "not_found" ]; then
    print_result "Identifier has customer" "FAIL" "Identifier not found"
  else
    print_result "Identifier has customer" "FAIL" "Identifier not associated with customer"
  fi
}

# Test 4: Verify Veramo can retrieve the key
test_veramo_can_retrieve_key() {
  echo ""
  echo "Test 4: Verify Veramo KeyStore.getKey() can find the key..."
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Veramo can retrieve key" "SKIP" "Docker not available"
    return
  fi
  
  cd "$COMPOSE_DIR"
  
  local test_did=""
  if [ -f "$ENGINE_ROOT/.env" ]; then
    test_did=$(grep "^TEST_ISSUER_DID=" "$ENGINE_ROOT/.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  elif [ -f "$COMPOSE_DIR/../../.env" ]; then
    test_did=$(grep "^TEST_ISSUER_DID=" "$COMPOSE_DIR/../../.env" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  fi
  
  if [ -z "$test_did" ]; then
    print_result "Veramo can retrieve key" "SKIP" "TEST_ISSUER_DID not in .env"
    return
  fi
  
  local kid="${test_did}#key-1"
  
  # Simulate Veramo's KeyStore.getKey() - it requires non-empty publicKeyHex
  local key_found=$(docker compose exec -T postgres psql -U postgres -d originvault -t -A -c "
    SELECT kid 
    FROM key 
    WHERE kid = '$kid' 
      AND \"publicKeyHex\" IS NOT NULL 
      AND \"publicKeyHex\" != ''
      AND LENGTH(\"publicKeyHex\") >= 64;
  " 2>&1 | tr -d ' ' || echo "")
  
  if [ "$key_found" = "$kid" ]; then
    print_result "Veramo can retrieve key" "PASS" "Key can be found by Veramo"
  else
    print_result "Veramo can retrieve key" "FAIL" "Key not found or publicKeyHex is empty/invalid"
    echo "   ${YELLOW}💡 Veramo requires non-empty publicKeyHex (64+ chars)${NC}"
  fi
}

# Run all tests
test_import_derives_public_key
test_key_has_required_fields
test_identifier_has_customer
test_veramo_can_retrieve_key

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Summary"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "This test verifies the complete ove init DID import flow:"
echo "  1. Import function can derive public key (requires Node.js + @noble/curves)"
echo "  2. Key has all required fields (publicKeyHex, privateKeyHex, customerId, KMS)"
echo "  3. Identifier is associated with customer"
echo "  4. Veramo can retrieve the key (requires non-empty publicKeyHex)"
echo ""
echo "If all tests pass, credential signing should work."
echo "If any test fails, fix the issue and re-run ove init."







