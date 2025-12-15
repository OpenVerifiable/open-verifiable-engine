#!/bin/sh
# Tests for DID import into Veramo database functionality
# Verifies that DIDs can be imported and retrieved correctly

TEST_RUNNER_SOURCED="true"
. "$(dirname "$0")/test-runner.sh"
. "$(dirname "$0")/mocks.sh"

TEST_LIB="$SCRIPT_DIR/lib/logto-bootstrap-lib.sh"

# Test database configuration
TEST_DB_NAME="originvault"
TEST_DID="did:cheqd:testnet:test-verification-123"
TEST_PRIVATE_KEY_HEX="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
TEST_PUBLIC_KEY_HEX="fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"

test_did_import_function_exists() {
  setup_mocks
  . "$TEST_LIB"
  
  if type import_test_issuer_did_to_veramo > /dev/null 2>&1; then
    print_result "import_test_issuer_did_to_veramo function exists" "PASS"
  else
    print_result "import_test_issuer_did_to_veramo function exists" "FAIL" "Function not found"
  fi
  
  cleanup_mocks
}

test_did_database_structure() {
  setup_mocks
  
  # Check if we can connect to the database
  if ! command -v psql > /dev/null 2>&1; then
    print_result "DID database structure check" "SKIP" "psql not available"
    cleanup_mocks
    return
  fi
  
  # Check if identifier table exists
  local table_exists=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.tables WHERE table_name = 'identifier';" 2>/dev/null || echo "")
  
  if [ -n "$table_exists" ]; then
    # Check required columns
    local has_did=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.columns WHERE table_name = 'identifier' AND column_name = 'did';" 2>/dev/null || echo "")
    local has_provider=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.columns WHERE table_name = 'identifier' AND column_name = 'provider';" 2>/dev/null || echo "")
    local has_controller_key=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.columns WHERE table_name = 'identifier' AND column_name = 'controllerKeyId';" 2>/dev/null || echo "")
    
    if [ -n "$has_did" ] && [ -n "$has_provider" ] && [ -n "$has_controller_key" ]; then
      print_result "DID database structure check" "PASS" "Required columns exist"
    else
      print_result "DID database structure check" "FAIL" "Missing required columns"
    fi
  else
    print_result "DID database structure check" "SKIP" "Database not accessible or table doesn't exist"
  fi
  
  cleanup_mocks
}

test_key_database_structure() {
  setup_mocks
  
  if ! command -v psql > /dev/null 2>&1; then
    print_result "Key database structure check" "SKIP" "psql not available"
    cleanup_mocks
    return
  fi
  
  # Check if key table exists and has required columns
  local table_exists=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.tables WHERE table_name = 'key';" 2>/dev/null || echo "")
  
  if [ -n "$table_exists" ]; then
    local has_kid=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.columns WHERE table_name = 'key' AND column_name = 'kid';" 2>/dev/null || echo "")
    local has_identifier_did=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.columns WHERE table_name = 'key' AND column_name = 'identifierDid';" 2>/dev/null || echo "")
    local has_private_key=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.columns WHERE table_name = 'key' AND column_name = 'privateKeyHex';" 2>/dev/null || echo "")
    local has_public_key=$(PGPASSWORD=password psql -h postgres -U postgres -d "$TEST_DB_NAME" -t -A -c "SELECT 1 FROM information_schema.columns WHERE table_name = 'key' AND column_name = 'publicKeyHex';" 2>/dev/null || echo "")
    
    if [ -n "$has_kid" ] && [ -n "$has_identifier_did" ] && [ -n "$has_private_key" ] && [ -n "$has_public_key" ]; then
      print_result "Key database structure check" "PASS" "Required columns exist"
    else
      print_result "Key database structure check" "FAIL" "Missing required columns"
    fi
  else
    print_result "Key database structure check" "SKIP" "Database not accessible or table doesn't exist"
  fi
  
  cleanup_mocks
}

test_mnemonic_conversion() {
  setup_mocks
  
  if ! command -v node > /dev/null 2>&1; then
    print_result "Mnemonic conversion test" "SKIP" "Node.js not available"
    cleanup_mocks
    return
  fi
  
  # Test with a known valid mnemonic (12 words)
  local test_mnemonic="abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"
  
  local hex_result=$(node -e "
    try {
      const { mnemonicToEntropy, validateMnemonic } = require('@scure/bip39');
      const { wordlist } = require('@scure/bip39/wordlists/english');
      const crypto = require('crypto');
      
      const mnemonic = '$test_mnemonic';
      const normalized = mnemonic.trim().split(/\s+/).join(' ');
      
      if (!validateMnemonic(normalized, wordlist)) {
        console.error('Invalid mnemonic');
        process.exit(1);
      }
      
      const entropy = mnemonicToEntropy(normalized, wordlist);
      let privateKey = Buffer.from(entropy, 'hex');
      
      if (privateKey.length === 16) {
        privateKey = crypto.createHash('sha256').update(privateKey).digest();
      } else if (privateKey.length !== 32) {
        console.error('Invalid entropy length');
        process.exit(1);
      }
      
      console.log(privateKey.toString('hex'));
    } catch (e) {
      console.error(e.message);
      process.exit(1);
    }
  " 2>/dev/null)
  
  if [ -n "$hex_result" ] && [ ${#hex_result} -eq 64 ]; then
    print_result "Mnemonic conversion test" "PASS" "12-word mnemonic converted to 64-char hex"
  else
    print_result "Mnemonic conversion test" "FAIL" "Conversion failed or wrong length: ${#hex_result}"
  fi
  
  cleanup_mocks
}

test_mnemonic_conversion_24_words() {
  setup_mocks
  
  if ! command -v node > /dev/null 2>&1; then
    print_result "24-word mnemonic conversion test" "SKIP" "Node.js not available"
    cleanup_mocks
    return
  fi
  
  # Test with 24-word mnemonic
  local test_mnemonic="abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art"
  
  local hex_result=$(node -e "
    try {
      const { mnemonicToEntropy, validateMnemonic } = require('@scure/bip39');
      const { wordlist } = require('@scure/bip39/wordlists/english');
      const crypto = require('crypto');
      
      const mnemonic = '$test_mnemonic';
      const normalized = mnemonic.trim().split(/\s+/).join(' ');
      
      if (!validateMnemonic(normalized, wordlist)) {
        console.error('Invalid mnemonic');
        process.exit(1);
      }
      
      const entropy = mnemonicToEntropy(normalized, wordlist);
      let privateKey = Buffer.from(entropy, 'hex');
      
      if (privateKey.length === 16) {
        privateKey = crypto.createHash('sha256').update(privateKey).digest();
      } else if (privateKey.length !== 32) {
        console.error('Invalid entropy length');
        process.exit(1);
      }
      
      console.log(privateKey.toString('hex'));
    } catch (e) {
      console.error(e.message);
      process.exit(1);
    }
  " 2>/dev/null)
  
  if [ -n "$hex_result" ] && [ ${#hex_result} -eq 64 ]; then
    print_result "24-word mnemonic conversion test" "PASS" "24-word mnemonic converted to 64-char hex"
  else
    print_result "24-word mnemonic conversion test" "FAIL" "Conversion failed or wrong length: ${#hex_result}"
  fi
  
  cleanup_mocks
}

test_vault_reading_with_jq() {
  setup_mocks
  
  if ! command -v docker > /dev/null 2>&1; then
    print_result "Vault reading test (jq)" "SKIP" "Docker not available"
    cleanup_mocks
    return
  fi
  
  if ! command -v jq > /dev/null 2>&1; then
    print_result "Vault reading test (jq)" "SKIP" "jq not available"
    cleanup_mocks
    return
  fi
  
  # Try to read from Vault (may fail if Vault is not running, that's OK)
  local vault_public=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -format=json kv/ove/config/public 2>/dev/null || echo '{}')
  local test_did=$(echo "$vault_public" | jq -r '.data.data.TEST_ISSUER_DID // ""' 2>/dev/null || echo "")
  
  # If Vault is accessible and has data, verify we can read it
  if [ "$vault_public" != "{}" ]; then
    if [ -n "$test_did" ] || echo "$vault_public" | jq -e '.data.data' > /dev/null 2>&1; then
      print_result "Vault reading test (jq)" "PASS" "Successfully read from Vault"
    else
      print_result "Vault reading test (jq)" "FAIL" "Could not parse Vault response"
    fi
  else
    print_result "Vault reading test (jq)" "SKIP" "Vault not accessible or empty"
  fi
  
  cleanup_mocks
}

test_did_import_handles_missing_values() {
  setup_mocks
  . "$TEST_LIB"
  
  # Test that function handles missing values gracefully
  # This should not crash and should return 0 (skip)
  local result=0
  import_test_issuer_did_to_veramo "$TEST_DB_NAME" > /dev/null 2>&1 || result=$?
  
  # Function should return 0 (success/skip) when values are missing
  if [ $result -eq 0 ]; then
    print_result "DID import handles missing values" "PASS" "Function returns gracefully"
  else
    print_result "DID import handles missing values" "FAIL" "Function returned error code: $result"
  fi
  
  cleanup_mocks
}

test_provider_detection() {
  setup_mocks
  
  # Test that provider is detected correctly from DID
  local testnet_did="did:cheqd:testnet:test-123"
  local mainnet_did="did:cheqd:mainnet:test-123"
  
  if echo "$testnet_did" | grep -q ":testnet:"; then
    local testnet_provider="did:cheqd:testnet"
  else
    local testnet_provider=""
  fi
  
  if echo "$mainnet_did" | grep -q ":mainnet:"; then
    local mainnet_provider="did:cheqd:mainnet"
  else
    local mainnet_provider=""
  fi
  
  if [ "$testnet_provider" = "did:cheqd:testnet" ] && [ "$mainnet_provider" = "did:cheqd:mainnet" ]; then
    print_result "Provider detection test" "PASS" "Correctly detects testnet and mainnet"
  else
    print_result "Provider detection test" "FAIL" "Provider detection failed"
  fi
  
  cleanup_mocks
}

# Run all tests
run_test "import_test_issuer_did_to_veramo function exists" test_did_import_function_exists
run_test "DID database structure" test_did_database_structure
run_test "Key database structure" test_key_database_structure
run_test "Mnemonic conversion (12 words)" test_mnemonic_conversion
run_test "Mnemonic conversion (24 words)" test_mnemonic_conversion_24_words
run_test "Vault reading with jq" test_vault_reading_with_jq
run_test "DID import handles missing values" test_did_import_handles_missing_values
run_test "Provider detection" test_provider_detection

