#!/bin/bash
# Quick fix script to manually add missing Vault configuration
# This script adds SYSTEM_ADMIN_CUSTOMER_ID, LOGTO_ENDPOINT, and LOGTO_M2M_TOKEN to Vault

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$COMPOSE_DIR"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🔧 Fixing Vault Configuration...${NC}"

# Get customer ID from database
echo -e "${BLUE}  → Getting customer ID from Studio database...${NC}"
CUSTOMER_ID=$(docker compose exec -T postgres psql -U postgres -d originvault -t -c "SELECT \"customerId\" FROM customer WHERE email = 'admin@originvault.io' LIMIT 1;" 2>/dev/null | tr -d ' \n' || echo "")

if [ -z "$CUSTOMER_ID" ] || [ "$CUSTOMER_ID" = "" ]; then
    echo -e "${YELLOW}  ⚠️  Could not find customer ID in database${NC}"
    echo -e "${BLUE}  → Trying alternative query...${NC}"
    CUSTOMER_ID=$(docker compose exec -T postgres psql -U postgres -d originvault -t -c "SELECT \"customerId\" FROM customer ORDER BY \"createdAt\" ASC LIMIT 1;" 2>/dev/null | tr -d ' \n' || echo "")
fi

if [ -n "$CUSTOMER_ID" ] && [ "$CUSTOMER_ID" != "" ]; then
    echo -e "${GREEN}  ✓ Found customer ID: ${CUSTOMER_ID}${NC}"
    
    # Store in Vault
    echo -e "${BLUE}  → Storing SYSTEM_ADMIN_CUSTOMER_ID in Vault...${NC}"
    PATCH_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
        SYSTEM_ADMIN_CUSTOMER_ID="$CUSTOMER_ID" 2>&1)
    PATCH_EXIT=$?
    
    if [ $PATCH_EXIT -eq 0 ]; then
        echo -e "${GREEN}  ✓ SYSTEM_ADMIN_CUSTOMER_ID stored in Vault${NC}"
    else
        # Patch failed, try put
        PUT_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config \
            SYSTEM_ADMIN_CUSTOMER_ID="$CUSTOMER_ID" 2>&1)
        PUT_EXIT=$?
        
        if [ $PUT_EXIT -eq 0 ]; then
            echo -e "${GREEN}  ✓ SYSTEM_ADMIN_CUSTOMER_ID stored in Vault (using put)${NC}"
        else
            echo -e "${RED}  ❌ Failed to store SYSTEM_ADMIN_CUSTOMER_ID${NC}"
            echo -e "${BLUE}  → Patch error: ${PATCH_OUTPUT}${NC}"
            echo -e "${BLUE}  → Put error: ${PUT_OUTPUT}${NC}"
        fi
    fi
    
    # Verify
    VERIFY=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=SYSTEM_ADMIN_CUSTOMER_ID kv/ove/config 2>/dev/null || echo "")
    if [ "$VERIFY" = "$CUSTOMER_ID" ]; then
        echo -e "${GREEN}  ✓ Verified SYSTEM_ADMIN_CUSTOMER_ID in Vault${NC}"
    else
        echo -e "${YELLOW}  ⚠️  Verification failed (stored: ${VERIFY:-empty}, expected: ${CUSTOMER_ID})${NC}"
    fi
else
    echo -e "${RED}  ❌ Could not find customer ID in database${NC}"
fi

# Store LOGTO_ENDPOINT
echo -e "${BLUE}  → Storing LOGTO_ENDPOINT in Vault...${NC}"
ENDPOINT_PATCH_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
    LOGTO_ENDPOINT="http://logto:3001" 2>&1)
ENDPOINT_PATCH_EXIT=$?

if [ $ENDPOINT_PATCH_EXIT -eq 0 ]; then
    echo -e "${GREEN}  ✓ LOGTO_ENDPOINT stored in Vault${NC}"
else
    ENDPOINT_PUT_OUTPUT=$(docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config \
        LOGTO_ENDPOINT="http://logto:3001" 2>&1)
    ENDPOINT_PUT_EXIT=$?
    
    if [ $ENDPOINT_PUT_EXIT -eq 0 ]; then
        echo -e "${GREEN}  ✓ LOGTO_ENDPOINT stored in Vault (using put)${NC}"
    else
        echo -e "${YELLOW}  ⚠️  Failed to store LOGTO_ENDPOINT${NC}"
        echo -e "${BLUE}  → Patch error: ${ENDPOINT_PATCH_OUTPUT}${NC}"
        echo -e "${BLUE}  → Put error: ${ENDPOINT_PUT_OUTPUT}${NC}"
    fi
fi

# Get M2M credentials from shared config
echo -e "${BLUE}  → Getting M2M credentials from shared config...${NC}"
VOLUME_NAME=$(docker volume ls | grep -E "dev-cluster.*shared" | awk '{print $2}' | head -1 || echo "")

if [ -n "$VOLUME_NAME" ]; then
    LOGTO_M2M_APP_ID=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_M2M_APP_ID=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")
    LOGTO_M2M_APP_SECRET=$(docker run --rm -v "$VOLUME_NAME:/shared" alpine sh -c "grep '^LOGTO_M2M_APP_SECRET=' /shared/.env.logto 2>/dev/null | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")
    
    if [ -n "$LOGTO_M2M_APP_ID" ] && [ -n "$LOGTO_M2M_APP_SECRET" ]; then
        echo -e "${GREEN}  ✓ Found M2M credentials${NC}"
        
        # Store in Vault
        echo -e "${BLUE}  → Storing M2M credentials in Vault...${NC}"
        if docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
            LOGTO_M2M_APP_ID="$LOGTO_M2M_APP_ID" \
            LOGTO_M2M_APP_SECRET="$LOGTO_M2M_APP_SECRET" 2>&1 | grep -q "Success\|Data written" || \
           docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config \
            LOGTO_M2M_APP_ID="$LOGTO_M2M_APP_ID" \
            LOGTO_M2M_APP_SECRET="$LOGTO_M2M_APP_SECRET" 2>&1 | grep -q "Success\|Data written"; then
            echo -e "${GREEN}  ✓ M2M credentials stored in Vault${NC}"
            
            # Fetch and store M2M token
            echo -e "${BLUE}  → Fetching M2M token from Logto...${NC}"
            M2M_AUTH=$(echo -n "$LOGTO_M2M_APP_ID:$LOGTO_M2M_APP_SECRET" | base64 -w 0 2>/dev/null || echo -n "$LOGTO_M2M_APP_ID:$LOGTO_M2M_APP_SECRET" | base64 | tr -d '\n')
            M2M_TOKEN_RESPONSE=$(docker compose exec -T logto sh -c "curl -s -X POST 'http://logto:3001/oidc/token' \
                -H 'Content-Type: application/x-www-form-urlencoded' \
                -H 'Authorization: Basic $M2M_AUTH' \
                -d 'grant_type=client_credentials&resource=https://default.logto.app/api&scope=all'" 2>/dev/null || echo "")
            
            LOGTO_M2M_TOKEN=$(echo "$M2M_TOKEN_RESPONSE" | grep -o '"access_token":"[^"]*"' | cut -d'"' -f4 || echo "")
            
            if [ -n "$LOGTO_M2M_TOKEN" ] && [ "$LOGTO_M2M_TOKEN" != "" ]; then
                echo -e "${GREEN}  ✓ M2M token fetched${NC}"
                
                # Store token
                if docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv patch kv/ove/config \
                    LOGTO_M2M_TOKEN="$LOGTO_M2M_TOKEN" 2>&1 | grep -q "Success\|Data written" || \
                   docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv put kv/ove/config \
                    LOGTO_M2M_TOKEN="$LOGTO_M2M_TOKEN" 2>&1 | grep -q "Success\|Data written"; then
                    echo -e "${GREEN}  ✓ LOGTO_M2M_TOKEN stored in Vault${NC}"
                else
                    echo -e "${YELLOW}  ⚠️  Failed to store LOGTO_M2M_TOKEN${NC}"
                fi
            else
                echo -e "${YELLOW}  ⚠️  Failed to fetch M2M token${NC}"
            fi
        else
            echo -e "${YELLOW}  ⚠️  Failed to store M2M credentials${NC}"
        fi
    else
        echo -e "${YELLOW}  ⚠️  M2M credentials not found in shared config${NC}"
    fi
else
    echo -e "${YELLOW}  ⚠️  Shared volume not found${NC}"
fi

echo -e "${GREEN}✅ Vault configuration fix complete!${NC}"
echo -e "${BLUE}  → Restart server-cloud to pick up new values${NC}"

