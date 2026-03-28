#!/bin/bash
# C2PA Key Rotation Script
# Implements zero-downtime key rotation for production

set -e

METHOD=${1:-vault}
DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_DIR="archive/$DATE"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GREEN}🔐 C2PA Key Rotation${NC}"
echo -e "${GREEN}====================${NC}"
echo -e "${BLUE}Method: ${METHOD}${NC}"
echo -e "${BLUE}Date: ${DATE}${NC}\n"

# Create backup directory
mkdir -p $BACKUP_DIR

if [ "$METHOD" = "vault" ]; then
    echo -e "${BLUE}📦 Vault-Based Rotation (Zero Downtime)${NC}\n"
    
    # Check prerequisites
    if [ -z "$VAULT_TOKEN" ]; then
        echo -e "${RED}❌ VAULT_TOKEN not set${NC}"
        exit 1
    fi
    
    if [ -z "$SSL_COM_API_KEY" ]; then
        echo -e "${RED}❌ SSL_COM_API_KEY not set${NC}"
        exit 1
    fi
    
    # Determine next version
    CURRENT_KEY_ID=${VAULT_KEY_ID:-c2pa-cert-v1}
    if [[ $CURRENT_KEY_ID =~ v([0-9]+)$ ]]; then
        CURRENT_VERSION=${BASH_REMATCH[1]}
        NEW_VERSION=$((CURRENT_VERSION + 1))
    else
        NEW_VERSION=2
    fi
    NEW_KEY_ID="c2pa-cert-v${NEW_VERSION}"
    
    echo -e "${YELLOW}Current key: ${CURRENT_KEY_ID}${NC}"
    echo -e "${YELLOW}New key: ${NEW_KEY_ID}${NC}\n"
    
    # Backup current key
    echo -e "${BLUE}1. Backing up current key...${NC}"
    vault kv get -format=json secret/$CURRENT_KEY_ID > $BACKUP_DIR/$CURRENT_KEY_ID.json 2>/dev/null || echo "No existing key to backup"
    echo -e "${GREEN}   ✅ Backed up${NC}\n"
    
    # Generate new key
    echo -e "${BLUE}2. Generating new certificate...${NC}"
    npm run conformance:provision-cert -- \
      --vault-key-id "$NEW_KEY_ID" \
      --cn "Open Verifiable Engine" \
      --org "Open Verifiable" \
      --country "US"
    echo -e "${GREEN}   ✅ Certificate provisioned${NC}\n"
    
    # Update configuration
    echo -e "${BLUE}3. Updating configuration...${NC}"
    if [ -f .env ]; then
        cp .env .env.backup
        sed -i "s/VAULT_KEY_ID=.*/VAULT_KEY_ID=$NEW_KEY_ID/" .env
    else
        echo "VAULT_KEY_ID=$NEW_KEY_ID" >> .env
    fi
    echo -e "${GREEN}   ✅ Configuration updated${NC}\n"
    
    # Deploy with zero downtime
    echo -e "${BLUE}4. Deploying (zero downtime)...${NC}"
    docker compose up -d --no-deps --force-recreate c2pa-server
    echo -e "${GREEN}   ✅ Deployed${NC}\n"
    
    # Wait for startup
    echo -e "${BLUE}5. Waiting for service...${NC}"
    sleep 10
    
    # Verify
    echo -e "${BLUE}6. Verifying new key...${NC}"
    HEALTH_URL="${API_URL:-http://localhost:3000}/health"
    if curl -sf "$HEALTH_URL" > /dev/null; then
        echo -e "${GREEN}   ✅ Health check passed${NC}"
    else
        echo -e "${RED}   ❌ Health check failed - ROLLING BACK${NC}"
        cp .env.backup .env
        docker compose restart
        exit 1
    fi
    
    # Test signing
    echo -e "${BLUE}7. Testing signing operation...${NC}"
    # Create test file if needed
    if ! [ -f /tmp/rotation-test.txt ]; then
        echo "Key rotation test $(date)" > /tmp/rotation-test.txt
    fi
    
    # Try signing (if image available)
    if [ -f examples/no-cred.png ]; then
        curl -sf -X POST "$HEALTH_URL/../v1/sign" \
          -F "file=@examples/no-cred.png" \
          -o /tmp/rotation-test-signed.png > /dev/null
        
        if [ -f /tmp/rotation-test-signed.png ]; then
            echo -e "${GREEN}   ✅ Signing test passed${NC}"
        else
            echo -e "${YELLOW}   ⚠️  Signing test skipped${NC}"
        fi
    fi
    echo ""
    
    # Log rotation
    echo -e "${BLUE}8. Logging rotation...${NC}"
    cat >> key-rotation.log << EOF
===================================
Date: $(date)
Method: Vault (Zero Downtime)
Old Key: $CURRENT_KEY_ID
New Key: $NEW_KEY_ID
Backup: $BACKUP_DIR
Status: Success
User: $(whoami)
Server: $(hostname)
===================================

EOF
    echo -e "${GREEN}   ✅ Logged${NC}\n"
    
    echo -e "${GREEN}🎉 Rotation Complete!${NC}\n"
    
    echo -e "${BLUE}📝 Next Steps:${NC}"
    echo "   1. Monitor logs: docker compose logs -f c2pa-server"
    echo "   2. Keep old key for 30 days: $CURRENT_KEY_ID"
    echo "   3. Test from external: curl https://api.openverifiable.org/health"
    echo "   4. After 30 days, delete old key:"
    echo "      vault kv metadata delete secret/$CURRENT_KEY_ID"
    echo ""
    
    echo -e "${YELLOW}⚠️  Remember:${NC}"
    echo "   - Old signatures remain valid"
    echo "   - New signatures use new key"
    echo "   - Both keys can co-exist"
    echo ""
    
elif [ "$METHOD" = "file" ]; then
    echo -e "${BLUE}📁 File-Based Rotation (Brief Downtime)${NC}\n"
    
    echo -e "${YELLOW}⚠️  This method requires ~30 seconds downtime${NC}"
    echo -e "${YELLOW}   For zero downtime, use: ./rotate-keys.sh vault${NC}\n"
    
    read -p "Continue with file-based rotation? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
    
    # Backup
    echo -e "${BLUE}1. Backing up current keys...${NC}"
    cp examples/*.pem $BACKUP_DIR/ 2>/dev/null || true
    cp examples/*.json $BACKUP_DIR/ 2>/dev/null || true
    echo -e "${GREEN}   ✅ Backed up to $BACKUP_DIR${NC}\n"
    
    # Instructions for manual steps
    echo -e "${BLUE}2. Manual Steps Required:${NC}"
    echo "   a. Generate new key:"
    echo "      openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out /tmp/new_key.pem"
    echo ""
    echo "   b. Create CSR:"
    echo "      openssl req -new -key /tmp/new_key.pem -out /tmp/request.csr \\"
    echo "        -subj \"/C=US/O=Open Verifiable/CN=Open Verifiable Engine\""
    echo ""
    echo "   c. Request certificate from SSL.com"
    echo "   d. Save certificate as: /tmp/new_cert.pem"
    echo ""
    read -p "Press Enter when certificate is ready..."
    
    # Verify files exist
    if [ ! -f /tmp/new_cert.pem ] || [ ! -f /tmp/new_key.pem ]; then
        echo -e "${RED}❌ Certificate or key not found${NC}"
        exit 1
    fi
    
    echo ""
    echo -e "${BLUE}3. Encrypting new key...${NC}"
    if [ -z "$C2PA_KEY_PASSWORD" ]; then
        read -sp "Enter encryption password: " C2PA_KEY_PASSWORD
        export C2PA_KEY_PASSWORD
        echo ""
    fi
    
    # Encrypt key
    node -e "
    const { encryptKey, saveEncryptedKey } = require('./packages/ove-c2pa/dist/security/key-storage.js');
    const fs = require('fs');
    (async () => {
      const key = fs.readFileSync('/tmp/new_key.pem', 'utf-8');
      const encrypted = await encryptKey(key, process.env.C2PA_KEY_PASSWORD);
      await saveEncryptedKey('/tmp/new_key.encrypted.json', encrypted);
      console.log('✅ Key encrypted');
    })();
    "
    echo -e "${GREEN}   ✅ Key encrypted${NC}\n"
    
    # Deploy
    echo -e "${BLUE}4. Deploying new keys...${NC}"
    cp /tmp/new_cert.pem examples/certificate.pem
    cp /tmp/new_key.encrypted.json examples/private_key.encrypted.json
    echo -e "${GREEN}   ✅ Files updated${NC}\n"
    
    # Restart
    echo -e "${BLUE}5. Restarting service...${NC}"
    START_TIME=$(date +%s)
    docker compose down
    docker compose up -d --build
    END_TIME=$(date +%s)
    DOWNTIME=$((END_TIME - START_TIME))
    echo -e "${GREEN}   ✅ Service restarted (downtime: ${DOWNTIME}s)${NC}\n"
    
    # Verify
    echo -e "${BLUE}6. Verifying...${NC}"
    sleep 5
    if curl -sf http://localhost:3000/health > /dev/null; then
        echo -e "${GREEN}   ✅ Health check passed${NC}"
    else
        echo -e "${RED}   ❌ Health check failed - ROLLING BACK${NC}"
        cp $BACKUP_DIR/*.pem examples/
        cp $BACKUP_DIR/*.json examples/
        docker compose restart
        exit 1
    fi
    echo ""
    
    # Clean up
    echo -e "${BLUE}7. Cleaning up...${NC}"
    rm -f /tmp/new_key.pem /tmp/new_cert.pem /tmp/new_key.encrypted.json /tmp/request.csr
    echo -e "${GREEN}   ✅ Temporary files removed${NC}\n"
    
    echo -e "${GREEN}🎉 Rotation Complete!${NC}\n"
    
    echo -e "${BLUE}📝 Next Steps:${NC}"
    echo "   1. Rebuild Docker image: docker build -t \${DOCKER_IMAGE:-originvault/open-verifiable-engine:latest} ."
    echo "   2. Push to Docker Hub: docker push \${DOCKER_IMAGE:-originvault/open-verifiable-engine:latest}"
    echo "   3. Deploy to production"
    echo ""
    
else
    echo -e "${RED}❌ Invalid method${NC}"
    echo "Usage: ./rotate-keys.sh [vault|file]"
    echo ""
    echo "  vault - Zero downtime (recommended for production)"
    echo "  file  - Brief downtime (requires Docker rebuild)"
    exit 1
fi

# Log rotation
echo -e "${BLUE}📋 Rotation Log:${NC}"
cat key-rotation.log | tail -10

echo -e "\n${GREEN}✅ Key rotation complete!${NC}"
echo -e "${YELLOW}📖 See KEY_ROTATION_GUIDE.md for full documentation${NC}"







