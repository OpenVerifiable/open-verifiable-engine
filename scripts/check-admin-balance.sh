#!/bin/bash
# Check System Admin Account Balances
# Run this to verify the current state of system admin wallets

echo "🔍 Checking System Admin Wallet Balances"
echo "=========================================="
echo ""

# Get addresses from Vault or use defaults
TESTNET_ADDR="${1:-cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge}"
MAINNET_ADDR="${2:-cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx}"

echo "📍 Addresses:"
echo "   Testnet: $TESTNET_ADDR"
echo "   Mainnet: $MAINNET_ADDR"
echo ""

# Check testnet balance
echo "💰 Testnet Balance:"
TESTNET_BALANCE=$(curl -s "https://api.testnet.cheqd.net/cosmos/bank/v1beta1/balances/$TESTNET_ADDR" 2>/dev/null)
if [ -n "$TESTNET_BALANCE" ]; then
    TESTNET_NCHEQ=$(echo "$TESTNET_BALANCE" | grep -o '"amount":"[^"]*"' | head -1 | cut -d'"' -f4)
    if [ -z "$TESTNET_NCHEQ" ] || [ "$TESTNET_NCHEQ" = "null" ]; then
        TESTNET_NCHEQ="0"
    fi
    TESTNET_CHEQ=$(echo "scale=2; $TESTNET_NCHEQ / 1000000000" | bc -l 2>/dev/null || echo "0")
    echo "   Amount: $TESTNET_NCHEQ ncheq ($TESTNET_CHEQ CHEQ)"
    if [ "$TESTNET_NCHEQ" = "0" ]; then
        echo "   Status: ❌ EMPTY - Needs funding via faucet"
    elif [ $(echo "$TESTNET_CHEQ < 5000" | bc -l) -eq 1 ]; then
        echo "   Status: ⚠️  LOW - Below 5000 CHEQ minimum"
    else
        echo "   Status: ✅ OK - Above minimum"
    fi
else
    echo "   Status: ❌ Could not check balance (API unavailable)"
fi
echo ""

# Check mainnet balance
echo "💰 Mainnet Balance:"
MAINNET_BALANCE=$(curl -s "https://api.cheqd.net/cosmos/bank/v1beta1/balances/$MAINNET_ADDR" 2>/dev/null)
if [ -n "$MAINNET_BALANCE" ]; then
    MAINNET_NCHEQ=$(echo "$MAINNET_BALANCE" | grep -o '"amount":"[^"]*"' | head -1 | cut -d'"' -f4)
    if [ -z "$MAINNET_NCHEQ" ] || [ "$MAINNET_NCHEQ" = "null" ]; then
        MAINNET_NCHEQ="0"
    fi
    MAINNET_CHEQ=$(echo "scale=2; $MAINNET_NCHEQ / 1000000000" | bc -l 2>/dev/null || echo "0")
    echo "   Amount: $MAINNET_NCHEQ ncheq ($MAINNET_CHEQ CHEQ)"
    if [ "$MAINNET_NCHEQ" = "0" ]; then
        echo "   Status: ❌ EMPTY - Needs funding via cosmos payer seed"
    elif [ $(echo "$MAINNET_CHEQ < 5000" | bc -l) -eq 1 ]; then
        echo "   Status: ⚠️  LOW - Below 5000 CHEQ minimum"
    else
        echo "   Status: ✅ OK - Above minimum"
    fi
else
    echo "   Status: ❌ Could not check balance (API unavailable)"
fi
echo ""

echo "🔧 Actions Required:"
echo ""
if [ "$TESTNET_NCHEQ" = "0" ]; then
    echo "📋 Testnet Funding:"
    echo "   The system will automatically request tokens from the faucet when:"
    echo "   1. ENABLE_ACCOUNT_TOPUP=true in Vault"
    echo "   2. System admin customer ID is configured"
    echo "   3. An upload is attempted with insufficient balance"
    echo ""
    echo "   Manual funding:"
    echo "   curl -X POST https://faucet-api.cheqd.network/credit \\"
    echo "     -H 'Content-Type: application/json' \\"
    echo "     -d '{\"denom\":\"ncheq\",\"address\":\"$TESTNET_ADDR\",\"email\":\"admin@originvault.io\",\"name\":\"System Admin\",\"company\":\"OpenVerifiable\",\"marketing_optin\":false}'"
    echo ""
fi

if [ "$MAINNET_NCHEQ" = "0" ]; then
    echo "📋 Mainnet Funding:"
    echo "   The system will automatically transfer tokens from cosmos payer seed when:"
    echo "   1. ENABLE_ACCOUNT_TOPUP=true in Vault"
    echo "   2. COSMOS_PAYER_SEED is configured in Vault"
    echo "   3. System admin customer ID is configured"
    echo "   4. An upload is attempted with insufficient balance"
    echo ""
    echo "   Or manually fund this address with real CHEQ tokens"
    echo ""
fi

echo "✅ Configuration Status:"
echo ""
echo "Run these commands to configure automatic top-up:"
echo ""
echo "# 1. Store system admin customer ID"
echo "docker compose exec -T vault vault kv patch kv/ove/config \\"
echo "    SYSTEM_ADMIN_CUSTOMER_ID=\"516fc342-2a86-48c4-8ff9-314eb4d0929d\""
echo ""
echo "# 2. Enable automatic top-up"
echo "docker compose exec -T vault vault kv patch kv/ove/config \\"
echo "    ENABLE_ACCOUNT_TOPUP=\"true\" \\"
echo "    TESTNET_MINIMUM_BALANCE=\"5000\" \\"
echo "    MAINNET_MINIMUM_BALANCE=\"5000\""
echo ""
echo "# 3. Configure Logto access (for customer ID fallback)"
echo "docker compose exec -T vault vault kv patch kv/ove/config \\"
echo "    LOGTO_ENDPOINT=\"http://logto:3001\""
echo ""
echo "# 4. Store cosmos payer seed (for mainnet funding)"
echo "#docker compose exec -T vault vault kv patch kv/ove/config \\"
echo "#    COSMOS_PAYER_SEED=\"your-mnemonic-here\""
echo ""
echo "# 5. Restart services"
echo "docker compose restart server-cloud studio-node"
echo ""













