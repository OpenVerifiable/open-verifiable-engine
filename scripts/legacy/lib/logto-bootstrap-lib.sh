#!/bin/sh
# Logto Bootstrapper App and Access Token Functions
# Handles bootstrapper application creation and access token retrieval

# Inject a bootstrapper application into the default tenant to ensure we have access
ensure_bootstrapper_app() {
  echo "Ensuring bootstrapper application exists..." >&2
  echo "  [DEBUG] Checking for Management API role..." >&2
  PGPASSWORD=password psql -h postgres -U postgres -d logto <<'SQL'
DO $$
DECLARE
  role_id text;
BEGIN
  -- Get the management API role ID for default tenant
  SELECT id INTO role_id FROM roles WHERE name = 'Logto Management API access' AND tenant_id = 'default';
  
  IF role_id IS NOT NULL THEN
    -- Create bootstrapper app if it doesn't exist
    -- Use jsonb_build_object to properly construct JSON with empty arrays
    INSERT INTO applications (tenant_id, id, name, secret, type, oidc_client_metadata, custom_client_metadata, custom_data, is_third_party)
    VALUES (
      'default', 
      'bootstrapper', 
      'Bootstrapper', 
      'bootstrapper_secret', 
      'MachineToMachine', 
      jsonb_build_object(
        'redirectUris', '[]'::jsonb,
        'postLogoutRedirectUris', '[]'::jsonb
      ),
      '{}'::jsonb, 
      '{}'::jsonb, 
      false
    )
    ON CONFLICT (id) DO NOTHING;
    
    -- Assign role if not assigned
    INSERT INTO applications_roles (tenant_id, id, application_id, role_id)
    VALUES ('default', 'boot_role_rel', 'bootstrapper', role_id)
    ON CONFLICT DO NOTHING;
    
    RAISE NOTICE 'Bootstrapper app ensured';
  ELSE
    RAISE NOTICE 'Could not find Management API role';
  END IF;
END $$;
SQL

  if [ $? -eq 0 ]; then
    echo "  ✅ Bootstrapper app creation completed" >&2
  else
    echo "  ⚠️  Bootstrapper app creation had errors (may already exist)" >&2
  fi
}

# Get admin access token using bootstrapper
get_access_token() {
  local app_id="${1:-bootstrapper}"
  local app_secret="${2:-bootstrapper_secret}"
  local access_token=""
  
  echo "Getting admin access token using bootstrapper..." >&2
  TOKEN_RESPONSE=$(curl -s -X POST http://logto:3001/oidc/token \
    -H "Content-Type: application/x-www-form-urlencoded" \
    -d "grant_type=client_credentials&client_id=${app_id}&client_secret=${app_secret}&resource=https://default.logto.app/api&scope=all")

  access_token=$(echo "$TOKEN_RESPONSE" | jq -r '.access_token // empty')

  if [ -z "$access_token" ]; then
    echo "⚠️  Could not get access token from bootstrapper" >&2
    echo "  [DEBUG] Token response: $TOKEN_RESPONSE" >&2
    echo "  [DEBUG] Attempted with APP_ID=$app_id, APP_SECRET=$app_secret" >&2
    return 1
  fi

  echo "✅ Access token obtained" >&2
  echo "  [DEBUG] Access token length: ${#access_token} characters" >&2
  
  # Return only the access token (to stdout)
  echo "$access_token"
}

# Function to import test issuer DID directly into Veramo database
# This allows Studio to use the DID for credential issuance immediately
import_test_issuer_did_to_veramo() {
  local db_name=${1:-"originvault"}
  local data_source=""
  
  # Helper function to run psql commands (works from both host and container)
  # Determine if we're in container or on host, and find compose directory
  local compose_dir=""
  local in_container=false
  if [ -f "/repo.env" ]; then
    # In container
    in_container=true
  else
    # On host, find compose dir relative to script location
    # Script is at: tools/dev-cluster/scripts/lib/logto-bootstrap-lib.sh
    # Compose dir is: tools/dev-cluster (go up 2 levels from lib)
    local lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    compose_dir="$(cd "$lib_dir/../.." && pwd)"
  fi
  
  run_psql() {
    local query="$1"
    if [ "$in_container" = true ]; then
      # In container - use direct psql
      PGPASSWORD=password psql -h postgres -U postgres -d "$db_name" -c "$query" 2>&1
    else
      # On host - use docker compose exec
      (cd "$compose_dir" && docker compose exec -T postgres psql -U postgres -d "$db_name" -c "$query" 2>&1)
    fi
  }
  
  run_psql_query() {
    local query="$1"
    if [ "$in_container" = true ]; then
      # In container - use direct psql
      PGPASSWORD=password psql -h postgres -U postgres -d "$db_name" -t -A -c "$query" 2>/dev/null | tr -d ' ' || echo ""
    else
      # On host - use docker compose exec
      (cd "$compose_dir" && docker compose exec -T postgres psql -U postgres -d "$db_name" -t -A -c "$query" 2>/dev/null | tr -d '\r\n ' || echo "")
    fi
  }
  
  echo "  🔑 Importing Test Issuer DID into Veramo..."
  
  # Try to read from Vault first (primary source)
  local test_issuer_did=""
  local issuer_private_key=""
  local issuer_public_key=""
  local issuer_did_key=""  # Can be mnemonic, hex, or base64
  
  # Helper function to read .env file line by line (handles unquoted multi-word values)
  read_env_file() {
    local env_file="$1"
    while IFS='=' read -r key value || [ -n "$key" ]; do
      # Skip comments and empty lines
      [ -z "$key" ] && continue
      [ "${key#\#}" != "$key" ] && continue
      
      # Trim whitespace
      key=$(echo "$key" | xargs)
      value=$(echo "$value" | sed 's/^["'\'']//; s/["'\'']$//' | xargs)
      
      case "$key" in
        TEST_ISSUER_DID)
          [ -z "$test_issuer_did" ] && test_issuer_did="$value"
          ;;
        ISSUER_DID_KEY)
          [ -z "$issuer_did_key" ] && issuer_did_key="$value"
          ;;
        ISSUER_PRIVATE_KEY_HEX)
          [ -z "$issuer_private_key" ] && issuer_private_key="$value"
          ;;
        OVE_ISSUER_PRIVATE_KEY_HEX)
          [ -z "$issuer_private_key" ] && issuer_private_key="$value"
          ;;
        ISSUER_PUBLIC_KEY_HEX)
          [ -z "$issuer_public_key" ] && issuer_public_key="$value"
          ;;
        OVE_ISSUER_PUBLIC_KEY_HEX)
          [ -z "$issuer_public_key" ] && issuer_public_key="$value"
          ;;
      esac
    done < "$env_file"
  }
  
  # First, try to read from mounted .env file (available in container)
  if [ -f "/repo.env" ]; then
    echo "  → Reading from /repo.env file..."
    read_env_file "/repo.env"
    if [ -n "$test_issuer_did" ] || [ -n "$issuer_private_key" ] || [ -n "$issuer_did_key" ]; then
      data_source=".env file"
    fi
  fi
  
  # Also try to read from engine root .env file (when running from host)
  if [ -z "$test_issuer_did" ] || ([ -z "$issuer_private_key" ] && [ -z "$issuer_did_key" ]); then
    # Try to find engine root .env file
    # Script is at: tools/dev-cluster/scripts/lib/logto-bootstrap-lib.sh
    # Engine root is: tools/dev-cluster/scripts/lib/../../../
    if [ ! -f "/repo.env" ]; then
      # We're on host, try to find .env relative to script location
      # Script is at: tools/dev-cluster/scripts/lib/logto-bootstrap-lib.sh
      # Engine root is: tools/dev-cluster/scripts/lib/../../../../
      local lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
      local engine_root="$(cd "$lib_dir/../../../.." && pwd)"
      
      if [ -f "$engine_root/.env" ]; then
        echo "  → Reading from $engine_root/.env file..."
        read_env_file "$engine_root/.env"
        if [ -n "$test_issuer_did" ] || [ -n "$issuer_private_key" ] || [ -n "$issuer_did_key" ]; then
          if [ -z "$data_source" ]; then
            data_source=".env file"
          fi
        fi
      fi
    fi
  fi
  
  # Also check environment variables (may be set by docker-compose)
  if [ -z "$test_issuer_did" ]; then
    test_issuer_did="${TEST_ISSUER_DID:-}"
  fi
  if [ -z "$issuer_private_key" ]; then
    issuer_private_key="${ISSUER_PRIVATE_KEY_HEX:-${OVE_ISSUER_PRIVATE_KEY_HEX:-}}"
  fi
  if [ -z "$issuer_public_key" ]; then
    issuer_public_key="${ISSUER_PUBLIC_KEY_HEX:-${OVE_ISSUER_PUBLIC_KEY_HEX:-}}"
  fi
  if [ -z "$issuer_did_key" ]; then
    issuer_did_key="${ISSUER_DID_KEY:-}"
  fi
  
  if [ -n "$test_issuer_did" ] || [ -n "$issuer_private_key" ] || [ -n "$issuer_did_key" ]; then
    if [ -z "$data_source" ]; then
      data_source="environment variables"
    fi
  fi
  
  # Try to read from Vault if docker is available and values not found yet
  if [ -z "$test_issuer_did" ] || ([ -z "$issuer_private_key" ] && [ -z "$issuer_did_key" ]); then
    if command -v docker > /dev/null 2>&1; then
      echo "  → Reading from Vault..."
      # Use JSON format to properly read multi-word values like mnemonics
      if command -v jq > /dev/null 2>&1; then
        local vault_public=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -format=json kv/ove/config/public 2>/dev/null || echo '{}')
        local vault_config=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -format=json kv/ove/config 2>/dev/null || echo '{}')
        
        test_issuer_did=$(echo "$vault_public" | jq -r '.data.data.TEST_ISSUER_DID // ""' 2>/dev/null || echo "")
        issuer_private_key=$(echo "$vault_config" | jq -r '.data.data.ISSUER_PRIVATE_KEY_HEX // ""' 2>/dev/null || echo "")
        issuer_public_key=$(echo "$vault_config" | jq -r '.data.data.ISSUER_PUBLIC_KEY_HEX // ""' 2>/dev/null || echo "")
        issuer_did_key=$(echo "$vault_config" | jq -r '.data.data.ISSUER_DID_KEY // ""' 2>/dev/null || echo "")
        
        if [ -n "$test_issuer_did" ] || [ -n "$issuer_private_key" ] || [ -n "$issuer_did_key" ]; then
          if [ -z "$data_source" ]; then
            data_source="Vault"
          fi
        fi
      else
        # Fallback to field=value if jq not available (may not work for multi-word mnemonics)
        test_issuer_did=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/public/TEST_ISSUER_DID 2>/dev/null || echo "")
        issuer_private_key=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/ISSUER_PRIVATE_KEY_HEX 2>/dev/null || echo "")
        issuer_public_key=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/ISSUER_PUBLIC_KEY_HEX 2>/dev/null || echo "")
        issuer_did_key=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=value kv/ove/config/ISSUER_DID_KEY 2>/dev/null || echo "")
        
        if [ -n "$test_issuer_did" ] || [ -n "$issuer_private_key" ] || [ -n "$issuer_did_key" ]; then
          if [ -z "$data_source" ]; then
            data_source="Vault"
          fi
        fi
      fi
    fi
  fi
  
  # Convert mnemonic/hex/base64 to hex if ISSUER_DID_KEY is provided
  if [ -z "$issuer_private_key" ] && [ -n "$issuer_did_key" ]; then
    echo "  → Found ISSUER_DID_KEY, converting to hex..."
    
    # Detect format: mnemonic (12 or 24 words), hex (64 hex chars), or base64
    local normalized=$(echo "$issuer_did_key" | tr -s ' ' | xargs)
    local word_count=$(echo "$normalized" | wc -w)
    
    if [ "$word_count" -eq 12 ] || [ "$word_count" -eq 24 ]; then
      # Mnemonic - convert using ove-cli's synchronous mnemonicToHex function
      if command -v node > /dev/null 2>&1; then
        # Find ove-cli package location
        local engine_root=""
        if [ -f "/repo.env" ] || [ -d "/app" ]; then
          # Running in container
          engine_root="/app"
        else
          # Running on host - find relative to script location
          local lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
          engine_root="$(cd "$lib_dir/../../.." && pwd)"
        fi
        
        # Convert mnemonic to hex using @scure/bip39 (same logic as ove-cli's mnemonicToHex)
        # Note: ove-cli uses ES modules, so we use the underlying library directly
        issuer_private_key=$(node -e "
          const path = require('path');
          const fs = require('fs');
          
          const engineRoot = '$engine_root';
          const mnemonic = process.argv[1];
          
          // Try to find ove-cli crypto-transformers (will fallback to @scure/bip39)
          const possiblePaths = [
            path.join(engineRoot, 'packages/ove-cli/src/utils/crypto-transformers.js'),
            path.join(engineRoot, 'packages/ove-cli/dist/utils/crypto-transformers.js'),
            path.join(engineRoot, 'node_modules/@openverifiable/ove-cli/src/utils/crypto-transformers.js'),
            path.join(engineRoot, 'node_modules/@openverifiable/ove-cli/dist/utils/crypto-transformers.js'),
            path.join(process.cwd(), 'packages/ove-cli/src/utils/crypto-transformers.js'),
            path.join(process.cwd(), 'packages/ove-cli/dist/utils/crypto-transformers.js')
          ];
          
          let mnemonicToHex;
          for (const cryptoPath of possiblePaths) {
            if (fs.existsSync(cryptoPath)) {
              try {
                const cryptoTransformers = require(cryptoPath);
                if (cryptoTransformers.mnemonicToHex) {
                  mnemonicToHex = cryptoTransformers.mnemonicToHex;
                  break;
                }
              } catch (e) {
                continue;
              }
            }
          }
          
          if (!mnemonicToHex) {
            // Fallback: use @scure/bip39 directly (same logic as ove-cli)
            try {
              const { mnemonicToEntropy } = require('@scure/bip39');
              const { wordlist } = require('@scure/bip39/wordlists/english');
              const crypto = require('crypto');
              
              const normalized = mnemonic.trim().split(/\s+/).join(' ');
              const entropy = mnemonicToEntropy(normalized, wordlist);
              let privateKey = Buffer.from(entropy, 'hex');
              
              if (privateKey.length === 16) {
                privateKey = crypto.createHash('sha256').update(privateKey).digest();
              } else if (privateKey.length !== 32) {
                throw new Error('Invalid entropy length');
              }
              
              console.log(privateKey.toString('hex'));
              process.exit(0);
            } catch (e) {
              process.exit(1);
            }
          } else {
            try {
              const hex = mnemonicToHex(mnemonic);
              console.log(hex);
              process.exit(0);
            } catch (e) {
              process.exit(1);
            }
          }
        " "$issuer_did_key" 2>/dev/null)
        
        if [ -n "$issuer_private_key" ] && [ ${#issuer_private_key} -eq 64 ]; then
          echo "  ✅ Mnemonic converted to hex (${#issuer_private_key} chars)"
        else
          echo "  ⚠️  Failed to convert mnemonic to hex"
          issuer_private_key=""
        fi
      else
        echo "  ⚠️  Node.js not available, cannot convert mnemonic"
      fi
    elif echo "$normalized" | grep -qE '^[0-9a-fA-F]{64}$'; then
      # Already hex format
      issuer_private_key="$normalized"
      echo "  → Using ISSUER_DID_KEY as hex directly"
    else
      # Try base64 or assume hex anyway
      issuer_private_key="$normalized"
      echo "  → Using ISSUER_DID_KEY (assuming hex/base64 format)"
    fi
  fi
  
  # Debug: Show what we found (without exposing sensitive data)
  if [ -n "$data_source" ]; then
    echo "  → Data source: $data_source"
  fi
  if [ -n "$test_issuer_did" ]; then
    echo "  → Found TEST_ISSUER_DID: ${test_issuer_did:0:30}..."
  else
    echo "  → TEST_ISSUER_DID: not found"
  fi
  if [ -n "$issuer_did_key" ]; then
    echo "  → Found ISSUER_DID_KEY (${#issuer_did_key} chars, $(echo "$issuer_did_key" | wc -w | tr -d ' ') words)"
  else
    echo "  → ISSUER_DID_KEY: not found"
  fi
  if [ -n "$issuer_private_key" ]; then
    echo "  → Found ISSUER_PRIVATE_KEY_HEX (${#issuer_private_key} chars)"
  else
    echo "  → ISSUER_PRIVATE_KEY_HEX: not found"
  fi
  
  if [ -z "$test_issuer_did" ] || [ -z "$issuer_private_key" ]; then
    echo "  ℹ️  Test issuer DID/keys not configured, skipping import"
    echo "  💡 To enable, set in Vault:"
    echo "     vault kv put kv/ove/config/public/TEST_ISSUER_DID value=<did>"
    echo "     vault kv put kv/ove/config/ISSUER_DID_KEY value=\"<mnemonic or hex>\""
    echo "     OR vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value=<hex>"
    echo "     vault kv put kv/ove/config/ISSUER_PUBLIC_KEY_HEX value=<hex> (optional)"
    echo "  💡 Or set in .env file or environment:"
    echo "     TEST_ISSUER_DID=<did>"
    echo "     ISSUER_DID_KEY=\"<mnemonic or hex>\""
    echo "     OR OVE_ISSUER_PRIVATE_KEY_HEX=<hex> (or ISSUER_PRIVATE_KEY_HEX)"
    echo "     OVE_ISSUER_PUBLIC_KEY_HEX=<hex> (or ISSUER_PUBLIC_KEY_HEX) - optional"
    return 0
  fi
  
  # Determine kid and controllerKeyId
  # kid should be the public key hex (for key lookup)
  # controllerKeyId should be DID-based identifier (did#key-1) for Veramo compatibility
  local kid=""
  local controller_key_id="${test_issuer_did}#key-1"  # Always use DID-based format for Veramo
  
  if [ -n "$issuer_public_key" ]; then
    kid="$issuer_public_key"  # Use public key hex as kid for key lookup
    echo "  → DID: $test_issuer_did"
    echo "  → Public Key: ${issuer_public_key:0:20}..."
    echo "  → Controller Key ID: $controller_key_id (DID-based format)"
  else
    # Use DID-based identifier if public key not available
    kid="${test_issuer_did}#key-1"
    echo "  → DID: $test_issuer_did"
    echo "  → Public Key: not provided (will use DID-based identifier: $kid)"
    echo "  → Controller Key ID: $controller_key_id"
    echo "  ℹ️  Note: Veramo/Studio might derive public key from private key"
  fi
  
  # Check if database tables exist (Studio migrations may not have run yet)
  local table_exists=$(run_psql_query "SELECT 1 FROM information_schema.tables WHERE table_name = 'identifier';")
  
  if [ -z "$table_exists" ] || [ "$table_exists" != "1" ]; then
    echo "  ⚠️  Database tables not found (Studio migrations may not have run yet)"
    echo "  ℹ️  Import will be retried later in reset-and-provision.sh"
    return 0  # Don't fail, just skip for now
  fi
  
  # Check if DID already exists
  local exists=$(run_psql_query "SELECT 1 FROM identifier WHERE did = '$test_issuer_did';")
  
  if [ -n "$exists" ] && [ "$exists" = "1" ]; then
    echo "  ✅ DID already exists in Veramo database"
    return 0
  fi
  
  # Extract network from DID (testnet or mainnet)
  local provider="did:cheqd:testnet"
  if echo "$test_issuer_did" | grep -q ":mainnet:"; then
    provider="did:cheqd:mainnet"
  fi
  
  echo "  → Provider: $provider"
  
  # Insert into identifier table
  echo "  → Inserting into identifier table..."
  # Get system admin customer ID (if customer table exists)
  local customer_id=""
  local customer_exists=$(run_psql_query "SELECT 1 FROM information_schema.tables WHERE table_name = 'customer';")
  if [ -n "$customer_exists" ] && [ "$customer_exists" = "1" ]; then
    customer_id=$(run_psql_query "SELECT \"customerId\" FROM customer WHERE email = 'admin@originvault.io' LIMIT 1;" | tr -d ' ' || echo "")
    if [ -n "$customer_id" ] && [ ${#customer_id} -eq 36 ]; then
      echo "  → Found system admin customer: $customer_id"
    else
      customer_id=""
    fi
  fi
  
  # Build SQL - include customerId if we found it
  local sql_identifier=""
  if [ -n "$customer_id" ]; then
    sql_identifier="INSERT INTO identifier (did, provider, alias, \"saveDate\", \"updateDate\", \"controllerKeyId\", \"customerId\") VALUES ('$test_issuer_did', '$provider', 'test-issuer-auto', NOW(), NOW(), '$controller_key_id', '$customer_id') ON CONFLICT (did) DO UPDATE SET \"customerId\" = EXCLUDED.\"customerId\";"
  else
    sql_identifier="INSERT INTO identifier (did, provider, alias, \"saveDate\", \"updateDate\", \"controllerKeyId\") VALUES ('$test_issuer_did', '$provider', 'test-issuer-auto', NOW(), NOW(), '$controller_key_id') ON CONFLICT (did) DO NOTHING;"
  fi
  
  local insert_error=""
  insert_error=$(run_psql "$sql_identifier")
  local insert_result=$?
  
  if [ $insert_result -ne 0 ]; then
    echo "  ❌ Failed to insert into identifier table"
    echo "  Error: $insert_error" | head -3 | sed 's/^/     /'
    return 1
  fi
  
  # Insert into key table
  echo "  → Inserting into key table..."
  # Derive public key from private key if not provided (required by Veramo)
  local public_key_hex_value="${issuer_public_key:-}"
  if [ -z "$public_key_hex_value" ] && [ -n "$issuer_private_key" ] && [ ${#issuer_private_key} -eq 64 ]; then
    echo "  → Deriving public key from private key..."
    if command -v node > /dev/null 2>&1; then
      # Try to install @noble/curves if not available (for Alpine containers)
      local noble_available=false
      node -e "require('@noble/curves/ed25519')" > /dev/null 2>&1 && noble_available=true || noble_available=false
      
      if [ "$noble_available" = "false" ]; then
        echo "  → Installing @noble/curves..."
        # Try to install in a temp directory
        local temp_dir=$(mktemp -d 2>/dev/null || echo "/tmp/noble-install-$$")
        mkdir -p "$temp_dir"
        cd "$temp_dir"
        npm init -y > /dev/null 2>&1
        npm install @noble/curves > /dev/null 2>&1 && noble_available=true || noble_available=false
        cd - > /dev/null 2>&1
      fi
      
      if [ "$noble_available" = "true" ]; then
        # Derive Ed25519 public key from private key using @noble/curves
        local lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
        # Calculate engine root: lib -> scripts -> dev-cluster -> tools -> open-verifiable-engine (root)
        # From host: lib_dir is at tools/dev-cluster/scripts/lib, so go up 4 levels
        # From container: same calculation should work
        local engine_root="$(cd "$lib_dir/../../../.." && pwd)"
        
        # Try to find @noble/curves in various locations
        # @noble/curves is ESM-only, so we need to use dynamic import or find it in engine's node_modules
        # First try engine's node_modules (most likely to work)
        public_key_hex_value=$(node -e "
          (async () => {
            try {
              const path = require('path');
              const fs = require('fs');
              const engineRoot = '$engine_root';
              
              // Try to find @noble/curves in engine's node_modules
              // Check multiple possible locations (pnpm, npm, etc.)
              let noblePath = null;
              const possiblePaths = [
                path.join(engineRoot, 'node_modules', '@noble', 'curves'),
                path.join(engineRoot, 'node_modules', '.pnpm', '@noble+curves@', 'node_modules', '@noble', 'curves'),
              ];
              
              // Also search in node_modules for any @noble/curves
              const nodeModulesDir = path.join(engineRoot, 'node_modules');
              if (fs.existsSync(nodeModulesDir)) {
                const nobleDirs = fs.readdirSync(nodeModulesDir).filter(dir => {
                  if (dir === '@noble') {
                    const noblePath = path.join(nodeModulesDir, dir);
                    if (fs.existsSync(path.join(noblePath, 'curves'))) {
                      return true;
                    }
                  }
                  return false;
                });
                if (nobleDirs.length > 0) {
                  noblePath = path.join(nodeModulesDir, '@noble', 'curves');
                }
              }
              
              // Try possible paths
              for (const testPath of possiblePaths) {
                if (fs.existsSync(testPath)) {
                  noblePath = testPath;
                  break;
                }
              }
              
              // Try in temp install location if still not found
              if (!noblePath && '$temp_dir') {
                const tempPath = path.join('$temp_dir', 'node_modules', '@noble', 'curves');
                if (fs.existsSync(tempPath)) {
                  noblePath = tempPath;
                }
              }
              
              if (!noblePath || !fs.existsSync(noblePath)) {
                throw new Error('@noble/curves not found in: ' + engineRoot);
              }
              
              // Use dynamic import for ESM module
              // Try different possible file names
              let ed25519File = path.join(noblePath, 'ed25519.js');
              if (!fs.existsSync(ed25519File)) {
                ed25519File = path.join(noblePath, 'src', 'ed25519.ts');
                if (!fs.existsSync(ed25519File)) {
                  ed25519File = path.join(noblePath, 'ed25519');
                }
              }
              
              const curves = await import('file://' + ed25519File);
              const ed25519 = curves.ed25519;
              
              const privateKeyHex = process.argv[1];
              if (!privateKeyHex || privateKeyHex.length !== 64) {
                process.exit(1);
              }
              const privateKey = Buffer.from(privateKeyHex, 'hex');
              const publicKey = ed25519.getPublicKey(privateKey);
              console.log(Buffer.from(publicKey).toString('hex'));
            } catch (e) {
              console.error('Error:', e.message);
              process.exit(1);
            }
          })();
        " "$issuer_private_key" 2>&1)
        
        if [ -n "$public_key_hex_value" ] && [ ${#public_key_hex_value} -eq 64 ]; then
          echo "  ✅ Public key derived (${#public_key_hex_value} chars)"
        else
          echo "  ⚠️  Failed to derive public key"
          echo "  💡 Falling back to using DID-based kid (Veramo may derive public key)"
          public_key_hex_value=""
        fi
      else
        echo "  ⚠️  @noble/curves not available and installation failed"
        echo "  💡 Falling back to using DID-based kid (Veramo may derive public key)"
        public_key_hex_value=""
      fi
    else
      echo "  ⚠️  Node.js not available, cannot derive public key"
      echo "  💡 Falling back to using DID-based kid (Veramo may derive public key)"
    fi
  fi
  
  # Studio-node uses 'postgres' as KMS name (not 'local')
  # Associate key with system admin customer so Studio can find it
  # Get system admin customer ID (if customer table exists)
  local customer_id=""
  local customer_exists=$(run_psql_query "SELECT 1 FROM information_schema.tables WHERE table_name = 'customer';")
  if [ -n "$customer_exists" ] && [ "$customer_exists" = "1" ]; then
    customer_id=$(run_psql_query "SELECT \"customerId\" FROM customer WHERE email = 'admin@originvault.io' LIMIT 1;" | tr -d ' ' || echo "")
    if [ -n "$customer_id" ] && [ ${#customer_id} -eq 36 ]; then
      echo "  → Found system admin customer: $customer_id"
    else
      customer_id=""
    fi
  fi
  
  # Build SQL - include customerId if we found it
  # Note: publicKeyHex is required by Veramo, so we must provide it (even if derived)
  local sql_key=""
  if [ -n "$customer_id" ]; then
    sql_key="INSERT INTO key (kid, kms, type, \"publicKeyHex\", meta, \"identifierDid\", \"privateKeyHex\", \"customerId\") VALUES ('$kid', 'postgres', 'Ed25519', '$public_key_hex_value', NULL, '$test_issuer_did', '$issuer_private_key', '$customer_id') ON CONFLICT (kid) DO UPDATE SET \"customerId\" = EXCLUDED.\"customerId\", \"privateKeyHex\" = EXCLUDED.\"privateKeyHex\", \"publicKeyHex\" = EXCLUDED.\"publicKeyHex\";"
  else
    sql_key="INSERT INTO key (kid, kms, type, \"publicKeyHex\", meta, \"identifierDid\", \"privateKeyHex\") VALUES ('$kid', 'postgres', 'Ed25519', '$public_key_hex_value', NULL, '$test_issuer_did', '$issuer_private_key') ON CONFLICT (kid) DO UPDATE SET \"privateKeyHex\" = EXCLUDED.\"privateKeyHex\", \"publicKeyHex\" = EXCLUDED.\"publicKeyHex\";"
  fi
  
  insert_error=$(run_psql "$sql_key")
  local key_result=$?
  
  if [ $key_result -ne 0 ]; then
    echo "  ❌ Failed to insert into key table"
    echo "  Error: $insert_error" | head -3 | sed 's/^/     /'
    return 1
  fi
  
  # Verify the import succeeded
  local verify_exists=$(run_psql_query "SELECT 1 FROM identifier WHERE did = '$test_issuer_did';")
  
  if [ -n "$verify_exists" ] && [ "$verify_exists" = "1" ]; then
    echo "  ✅ Test issuer DID imported into Veramo database"
    echo "  ℹ️  Studio can now use this DID: $test_issuer_did"
    return 0
  else
    echo "  ❌ DID import appeared to succeed but verification failed"
    return 1
  fi
}

# Bootstrap customer (wait for Studio, create API key)
bootstrap_customer() {
  local admin_user_id="$1"
  
  if [ -z "$admin_user_id" ] || [ "$admin_user_id" = "null" ]; then
    echo "  ⚠️  Admin user not created, bootstrap will be skipped"
    return 1
  fi
  
  echo "  ✅ Admin user created: $admin_user_id"
  echo "  ℹ️  Bootstrap will be triggered via PostRegister webhook"
  echo "  ℹ️  Waiting for Studio to be ready for API key creation..."
  
  # Wait for Studio to be ready and bootstrap to complete
  STUDIO_READY=false
  for i in $(seq 1 60); do
    # Use /swagger endpoint which is in pathSkip (no auth required)
    if wget -q -O- http://studio:3000/swagger > /dev/null 2>&1; then
      echo "  ✅ Studio is ready"
      STUDIO_READY=true
      break
    fi
    if [ $i -eq 60 ]; then
      echo "  ⚠️  Studio may not be fully ready, continuing anyway..."
    fi
    sleep 2
  done
  
  # Wait a bit more for bootstrap to complete
  if [ "$STUDIO_READY" = true ]; then
    echo "  ⏳ Waiting for bootstrap to complete (webhook processing)..."
    sleep 15
    
    # Create API Key automatically using shared library
    if command -v create_system_admin_api_key > /dev/null 2>&1 || type create_system_admin_api_key > /dev/null 2>&1; then
      API_KEY_RESULT=$(create_system_admin_api_key "admin@originvault.io" "" "true")
      if [ $? -eq 0 ]; then
        echo "  ✅ System Admin API Key created and stored"
        echo "  ℹ️  studio-node will use this key for authentication"
      else
        echo "  ⚠️  API Key creation failed (non-fatal)"
        echo "  ℹ️  Run tools/dev-cluster/scripts/fix-api-key.sh manually if needed"
      fi
    else
      echo "  ⚠️  create_system_admin_api_key function not available"
      echo "  ℹ️  API key library may not have loaded correctly"
      echo "  ℹ️  Run tools/dev-cluster/scripts/fix-api-key.sh manually if needed"
    fi
    
    # Import test issuer DID directly into Veramo database
    # This is more reliable than API calls and works immediately
    # Run unconditionally (not dependent on API key creation success)
    import_test_issuer_did_to_veramo "originvault"
  fi
}

