#!/bin/bash
set -e

echo "🔑 Importing Issuer DID from mnemonic phrase..."

# Configuration
STUDIO_URL="${STUDIO_URL:-http://localhost:3000}"
VAULT_ADDR="${VAULT_ADDR:-http://vault:8200}"
VAULT_TOKEN="${VAULT_TOKEN:-dev-root-token}"

# Helper function to get value from Vault
get_vault() {
  local var_name="$1"
  local path="$2"
  
  if [ -z "$path" ]; then
    path="kv/ove/config"
  fi
  
  response=$(wget -qO- --header="X-Vault-Token: $VAULT_TOKEN" "$VAULT_ADDR/v1/$path" 2>/dev/null || echo "")
  
  if command -v jq >/dev/null 2>&1; then
    result=$(echo "$response" | jq -r ".data.data.\"$var_name\" // empty" 2>/dev/null)
  else
    result=$(echo "$response" | grep -o "\"$var_name\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" | sed 's/.*"\([^"]*\)".*/\1/' || echo "")
  fi
  
  echo "$result"
}

# Get values from Vault
echo "  → Reading configuration from Vault..."
TEST_ISSUER_DID=$(get_vault "TEST_ISSUER_DID" "kv/ove/config/public")
ISSUER_DID_KEY=$(get_vault "ISSUER_DID_KEY" "kv/ove/config")
ISSUER_PRIVATE_KEY_HEX=$(get_vault "ISSUER_PRIVATE_KEY_HEX" "kv/ove/config")
ISSUER_PUBLIC_KEY_HEX=$(get_vault "ISSUER_PUBLIC_KEY_HEX" "kv/ove/config/public")

if [ -z "$TEST_ISSUER_DID" ]; then
  echo "❌ TEST_ISSUER_DID not found in Vault"
  echo "   Set it with: vault kv put kv/ove/config/public/TEST_ISSUER_DID value=<your-did>"
  exit 1
fi

# Determine private key source
PRIVATE_KEY_HEX=""
if [ -n "$ISSUER_DID_KEY" ]; then
  echo "  → Found ISSUER_DID_KEY (mnemonic), converting to hex..."
  
  # Check if Node.js is available
  if ! command -v node >/dev/null 2>&1; then
    echo "❌ Node.js is required to convert mnemonic to hex"
    echo "   Please install Node.js or provide ISSUER_PRIVATE_KEY_HEX directly"
    exit 1
  fi
  
  # Use Node.js to convert mnemonic to hex
  PRIVATE_KEY_HEX=$(node -e "
    const { mnemonicToEntropy } = require('@scure/bip39');
    const { wordlist } = require('@scure/bip39/wordlists/english');
    const crypto = require('crypto');
    
    const mnemonic = process.argv[1];
    const normalized = mnemonic.trim().split(/\s+/).join(' ');
    
    // Validate mnemonic
    const { validateMnemonic } = require('@scure/bip39');
    if (!validateMnemonic(normalized, wordlist)) {
      console.error('Invalid mnemonic phrase');
      process.exit(1);
    }
    
    // Convert mnemonic to entropy
    const entropy = mnemonicToEntropy(normalized, wordlist);
    let privateKey = Buffer.from(entropy, 'hex');
    
    // Handle both 12-word (16 bytes) and 24-word (32 bytes) mnemonics
    if (privateKey.length === 16) {
      // Expand 16-byte entropy to 32 bytes using SHA-256
      privateKey = crypto.createHash('sha256').update(privateKey).digest();
    } else if (privateKey.length !== 32) {
      console.error('Invalid entropy length:', privateKey.length);
      process.exit(1);
    }
    
    console.log(privateKey.toString('hex'));
  " "$ISSUER_DID_KEY" 2>/dev/null)
  
  if [ -z "$PRIVATE_KEY_HEX" ]; then
    echo "❌ Failed to convert mnemonic to hex"
    exit 1
  fi
  
  echo "  ✅ Mnemonic converted to hex (${#PRIVATE_KEY_HEX} chars)"
elif [ -n "$ISSUER_PRIVATE_KEY_HEX" ]; then
  PRIVATE_KEY_HEX="$ISSUER_PRIVATE_KEY_HEX"
  echo "  → Using ISSUER_PRIVATE_KEY_HEX directly"
else
  echo "❌ Neither ISSUER_DID_KEY (mnemonic) nor ISSUER_PRIVATE_KEY_HEX found in Vault"
  echo "   Set one of them with:"
  echo "   vault kv put kv/ove/config/ISSUER_DID_KEY value=\"<mnemonic phrase>\""
  echo "   OR"
  echo "   vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value=<hex-key>"
  exit 1
fi

# Get public key if not provided (we'll need it for the import)
if [ -z "$ISSUER_PUBLIC_KEY_HEX" ]; then
  echo "  ⚠️  ISSUER_PUBLIC_KEY_HEX not found, will derive from private key or use from DID document"
fi

echo "  → DID: $TEST_ISSUER_DID"
echo "  → Private Key: ${PRIVATE_KEY_HEX:0:20}... (${#PRIVATE_KEY_HEX} chars)"

# Check if DID already exists in database
DB_USER="postgres"
DB_NAME="originvault"
EXISTS=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT 1 FROM identifier WHERE did = '$TEST_ISSUER_DID';" 2>/dev/null || echo "")

if [ -n "$EXISTS" ]; then
  echo "  ✅ DID already exists in database"
  
  # Check if private key exists
  KEY_EXISTS=$(docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -t -A -c "SELECT 1 FROM \"private-key\" WHERE alias = (SELECT kid FROM key WHERE \"identifierDid\" = '$TEST_ISSUER_DID' LIMIT 1);" 2>/dev/null || echo "")
  
  if [ -z "$KEY_EXISTS" ]; then
    echo "  ⚠️  DID exists but private key is missing, importing via Studio API..."
  else
    echo "  ✅ Private key already exists"
    exit 0
  fi
fi

# Import via Studio API
echo "  → Importing DID via Studio API..."

# Get system admin API key for authentication
SYSTEM_ADMIN_API_KEY=$(get_vault "SYSTEM_ADMIN_API_KEY" "kv/ove/config")
if [ -z "$SYSTEM_ADMIN_API_KEY" ]; then
  echo "  ⚠️  SYSTEM_ADMIN_API_KEY not found, trying without authentication..."
  AUTH_HEADER=""
else
  AUTH_HEADER="x-api-key: $SYSTEM_ADMIN_API_KEY"
  echo "  → Using API key authentication"
fi

# Get system admin customer ID
SYSTEM_ADMIN_CUSTOMER_ID=$(get_vault "SYSTEM_ADMIN_CUSTOMER_ID" "kv/ove/config")
if [ -z "$SYSTEM_ADMIN_CUSTOMER_ID" ]; then
  echo "  ⚠️  SYSTEM_ADMIN_CUSTOMER_ID not found"
  CUSTOMER_HEADER=""
else
  CUSTOMER_HEADER="customer-id: $SYSTEM_ADMIN_CUSTOMER_ID"
  echo "  → Using customer ID: ${SYSTEM_ADMIN_CUSTOMER_ID:0:8}..."
fi

# Prepare import request
# The Studio API expects keys in a specific format with encryption
# For now, we'll use the direct database approach since we have the encryption key
echo "  → Importing directly into database (requires encryption key)..."

# Get encryption key
EXTERNAL_DB_ENCRYPTION_KEY=$(get_vault "EXTERNAL_DB_ENCRYPTION_KEY" "kv/ove/config")
if [ -z "$EXTERNAL_DB_ENCRYPTION_KEY" ]; then
  echo "  ⚠️  EXTERNAL_DB_ENCRYPTION_KEY not found, trying Studio API import instead..."
  
  # Fallback: Use Studio API (but it requires the key to be encrypted)
  # This is more complex, so let's use a Node.js script for this
  echo "  → Using Node.js script to import via Studio API..."
  
  # Create a temporary Node.js script
  cat > /tmp/import-did.js << 'EOF'
const https = require('https');
const http = require('http');

const studioUrl = process.env.STUDIO_URL || 'http://localhost:3000';
const did = process.env.DID;
const privateKeyHex = process.env.PRIVATE_KEY_HEX;
const apiKey = process.env.API_KEY || '';
const customerId = process.env.CUSTOMER_ID || '';

const url = new URL(`${studioUrl}/did/import`);
const isHttps = url.protocol === 'https:';
const client = isHttps ? https : http;

const postData = JSON.stringify({
  did: did,
  keys: [{
    type: 'Ed25519',
    privateKeyHex: privateKeyHex,
    encrypted: false
  }]
});

const options = {
  hostname: url.hostname,
  port: url.port || (isHttps ? 443 : 80),
  path: url.pathname,
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData),
    ...(apiKey ? { 'x-api-key': apiKey } : {}),
    ...(customerId ? { 'customer-id': customerId } : {})
  }
};

const req = client.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    if (res.statusCode === 200 || res.statusCode === 201) {
      console.log('✅ DID imported successfully');
      process.exit(0);
    } else {
      console.error(`❌ Import failed: ${res.statusCode}`);
      console.error(data);
      process.exit(1);
    }
  });
});

req.on('error', (e) => {
  console.error(`❌ Request error: ${e.message}`);
  process.exit(1);
});

req.write(postData);
req.end();
EOF

  # Run the import script
  DID="$TEST_ISSUER_DID" PRIVATE_KEY_HEX="$PRIVATE_KEY_HEX" API_KEY="$SYSTEM_ADMIN_API_KEY" CUSTOMER_ID="$SYSTEM_ADMIN_CUSTOMER_ID" STUDIO_URL="$STUDIO_URL" node /tmp/import-did.js
  
  if [ $? -eq 0 ]; then
    echo "✅ DID imported successfully via Studio API"
    rm -f /tmp/import-did.js
    exit 0
  else
    echo "❌ Failed to import via Studio API"
    rm -f /tmp/import-did.js
    exit 1
  fi
else
  echo "  → Using direct database import with encryption..."
  
  # We need to encrypt the private key using the SecretBox
  # This requires Node.js with the @veramo/kms-local package
  echo "  → Encrypting private key..."
  
  ENCRYPTED_KEY=$(node -e "
    const { SecretBox } = require('@veramo/kms-local');
    const secretBox = new SecretBox('$EXTERNAL_DB_ENCRYPTION_KEY');
    const privateKeyHex = '$PRIVATE_KEY_HEX';
    secretBox.encrypt(privateKeyHex).then(encrypted => {
      console.log(encrypted);
    }).catch(err => {
      console.error('Encryption failed:', err.message);
      process.exit(1);
    });
  " 2>/dev/null)
  
  if [ -z "$ENCRYPTED_KEY" ]; then
    echo "❌ Failed to encrypt private key"
    exit 1
  fi
  
  # Get the kid (key ID) - it's typically the public key hex
  # We need to get it from the DID document or use the public key if available
  if [ -n "$ISSUER_PUBLIC_KEY_HEX" ]; then
    KID="$ISSUER_PUBLIC_KEY_HEX"
  else
    # Extract from DID document - for now, we'll need to resolve it
    # For cheqd DIDs, the kid is usually derived from the verification method
    echo "  ⚠️  Public key not provided, will need to resolve DID document"
    # This is complex, so let's use the Studio API approach instead
    echo "  → Falling back to Studio API import..."
    exit 1
  fi
  
  # Insert into private-key table
  echo "  → Inserting private key into database..."
  SQL_PRIVATE_KEY="INSERT INTO \"private-key\" (alias, \"privateKeyHex\", type) VALUES ('$KID', '$ENCRYPTED_KEY', 'Ed25519') ON CONFLICT (alias) DO UPDATE SET \"privateKeyHex\" = EXCLUDED.\"privateKeyHex\";"
  
  docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -c "$SQL_PRIVATE_KEY"
  
  if [ $? -eq 0 ]; then
    echo "✅ Private key imported successfully"
  else
    echo "❌ Failed to import private key"
    exit 1
  fi
fi

echo "✅ DID import process completed"











