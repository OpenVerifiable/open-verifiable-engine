#!/bin/bash
# Configure System Admin Token Top-Off
# Run this script to set up automatic token top-offs for the system admin account

set -e

echo "🔧 Configuring System Admin Token Top-Off"
echo "=========================================="
echo ""

# Check if we're in the right directory
if [ ! -f "docker-compose.yml" ] && [ ! -f "../docker-compose.yml" ]; then
    echo "❌ Error: Must run from dev-cluster directory or parent"
    echo "   cd tools/dev-cluster && ../../scripts/configure-system-admin.sh"
    exit 1
fi

# Navigate to dev-cluster if needed
if [ -f "../docker-compose.yml" ]; then
    cd ..
fi

echo "1️⃣  Storing system admin customer ID in Vault..."
docker compose exec -T vault vault kv patch kv/ove/config \
    SYSTEM_ADMIN_CUSTOMER_ID="516fc342-2a86-48c4-8ff9-314eb4d0929d"

if [ $? -eq 0 ]; then
    echo "   ✅ Customer ID stored"
else
    echo "   ❌ Failed to store customer ID"
    exit 1
fi

echo ""
echo "2️⃣  Enabling automatic top-up..."
docker compose exec -T vault vault kv patch kv/ove/config \
    ENABLE_ACCOUNT_TOPUP="true" \
    TESTNET_MINIMUM_BALANCE="5000" \
    MAINNET_MINIMUM_BALANCE="5000" \
    FAUCET_URI="https://faucet-api.cheqd.network/credit"

if [ $? -eq 0 ]; then
    echo "   ✅ Top-up configuration stored"
else
    echo "   ❌ Failed to store top-up configuration"
    exit 1
fi

echo ""
echo "3️⃣  Configuring Logto access..."
docker compose exec -T vault vault kv patch kv/ove/config \
    LOGTO_ENDPOINT="http://logto:3001"

if [ $? -eq 0 ]; then
    echo "   ✅ Logto endpoint configured"
else
    echo "   ❌ Failed to configure Logto endpoint"
    exit 1
fi

echo ""
echo "4️⃣  Fetching and storing Logto M2M token..."
LOGTO_M2M_TOKEN=$(docker run --rm -v dev-cluster_shared:/shared alpine \
    sh -c "grep '^LOGTO_M2M_TOKEN=' /shared/.env.logto | cut -d= -f2 | tr -d '\"'" 2>/dev/null || echo "")

if [ -n "$LOGTO_M2M_TOKEN" ] && [ "$LOGTO_M2M_TOKEN" != "null" ]; then
    docker compose exec -T vault vault kv patch kv/ove/config \
        LOGTO_M2M_TOKEN="$LOGTO_M2M_TOKEN"
    echo "   ✅ M2M token stored"
else
    echo "   ⚠️  M2M token not found in shared config"
    echo "   ℹ️  Logto fallback won't work, but Vault lookup will"
fi

echo ""
echo "5️⃣  Restarting services..."
docker compose restart server-cloud studio-node

echo "   ⏳ Waiting for services to start..."
sleep 5

echo "   ✅ Services restarted"

echo ""
echo "6️⃣  Verifying configuration..."
STORED_CUSTOMER_ID=$(docker compose exec -T vault vault kv get -field=SYSTEM_ADMIN_CUSTOMER_ID kv/ove/config 2>/dev/null || echo "")

if [ "$STORED_CUSTOMER_ID" = "516fc342-2a86-48c4-8ff9-314eb4d0929d" ]; then
    echo "   ✅ Customer ID verified: $STORED_CUSTOMER_ID"
else
    echo "   ❌ Customer ID verification failed"
    echo "   Expected: 516fc342-2a86-48c4-8ff9-314eb4d0929d"
    echo "   Got: $STORED_CUSTOMER_ID"
    exit 1
fi

echo ""
echo "✅ Configuration Complete!"
echo ""
echo "📋 Current Wallet Status:"
../../scripts/check-admin-balance.sh

echo ""
echo "🎯 Next Steps:"
echo ""
echo "1. Upload an image (without logging in)"
echo ""
echo "2. Watch the logs:"
echo "   docker compose logs -f server-cloud studio-node | grep -E 'IngestHandler|StudioSigner|TokenTopUp'"
echo ""
echo "3. You should see:"
echo "   [IngestHandler] ✅ Using system admin customer ID: 516fc342-2a86-48c4-8ff9-314eb4d0929d"
echo "   [StudioSigner] Creating DIDComm message with customerId: 516fc342-2a86-48c4-8ff9-314eb4d0929d"
echo "   [TokenTopUp] ⚠️ Balance below minimum, requesting tokens from faucet..."
echo "   [TokenTopUp] ✅ Tokens requested successfully"
echo "   [CredentialHandler] ✅ Credential issued successfully"
echo ""
echo "4. After upload, check balances again:"
echo "   ./scripts/check-admin-balance.sh"
echo "   (Testnet should show ~100,000 CHEQ)"
echo ""













