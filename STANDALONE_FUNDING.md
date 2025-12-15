# Standalone Testnet Funding Guide

## Overview

Fund testnet wallets using COSMOS_PAYER_SEED **without any servers running**.

### Benefits
- ✅ No faucet API key required
- ✅ No Studio server needed
- ✅ No Logto needed
- ✅ Works for both testnet and mainnet
- ✅ Single COSMOS_PAYER_SEED funds everything

## Quick Start

### 1. Fund System Admin Testnet Wallet

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/apps/studio-node

# Fund with 5500 CHEQ (minimum 5000 + buffer)
COSMOS_PAYER_SEED="your twelve word mnemonic here" \
  tsx src/scripts/fund-testnet-wallet.ts \
  cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge \
  5500
```

### 2. Verify Funding

```bash
# Check balance
curl "https://api.testnet.cheqd.net/cosmos/bank/v1beta1/balances/cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge"

# Should show:
# {"balances":[{"denom":"ncheq","amount":"5500000000000"}],...}
# = 5500 CHEQ
```

## How It Works

### The Script Does:

1. **Loads COSMOS_PAYER_SEED** from environment
2. **Creates wallet** with `cheqd` prefix (critical!)
3. **Checks balances** (payer and target)
4. **Transfers tokens** using SigningStargateClient
5. **Verifies** transfer completed

### Example Output

```
🚀 Testnet Wallet Funding
========================

📍 Configuration:
   RPC URL: https://rpc.testnet.cheqd.net
   API URL: https://api.testnet.cheqd.net
   Target: cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge
   Amount: 5500 CHEQ (5500000000000 ncheq)

💰 Checking target wallet balance...
   Current: 0 ncheq (0 CHEQ)

🔑 Loading cosmos payer wallet...
   Payer address: cheqd1xyz...

💰 Checking payer wallet balance...
   Current: 100000000000000 ncheq (100000 CHEQ)
   ✅ Sufficient balance for transfer

🌐 Connecting to Cheqd testnet...
   ✅ Connected

💸 Transferring 5500 CHEQ to cheqd1j4d2wq...
   ✅ Transfer successful!
   Transaction hash: ABC123DEF456...
   Gas used: 75000

⏳ Waiting for confirmation...

💰 Final balances:
   Target: 5500000000000 ncheq (5500 CHEQ)
   Payer: 994500000000000 ncheq (99450 CHEQ)

✅ Funding complete!
```

## Integration with System Admin

### Updated Top-Up Logic

The system now uses this approach automatically:

**Priority for TESTNET**:
1. **Try cosmos payer transfer** (if `COSMOS_PAYER_SEED` configured)
2. **Fall back to faucet** (if cosmos payer fails)
3. **Fail** if both unavailable

**Priority for MAINNET**:
1. **Try cosmos payer transfer** (if `COSMOS_PAYER_SEED` configured)
2. **Fail** if cosmos payer unavailable (no faucet for mainnet)

### Configuration

```bash
# Store COSMOS_PAYER_SEED in Vault (used for auto top-up)
docker compose exec -T vault vault kv patch kv/ove/config \
    COSMOS_PAYER_SEED="your twelve word mnemonic here"

# Enable automatic top-up
docker compose exec -T vault vault kv patch kv/ove/config \
    ENABLE_ACCOUNT_TOPUP="true" \
    TESTNET_MINIMUM_BALANCE="5000" \
    MAINNET_MINIMUM_BALANCE="5000"
```

Then the system will automatically:
1. Detect insufficient balance
2. Transfer from cosmos payer wallet
3. Retry transaction
4. Succeed!

## Manual Testing

### Test the Script Without Full System

```bash
# 1. Set your cosmos payer seed
export COSMOS_PAYER_SEED="your twelve word mnemonic"

# 2. Fund system admin testnet wallet
cd apps/studio-node
tsx src/scripts/fund-testnet-wallet.ts \
  cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge \
  5500

# 3. Verify
curl "https://api.testnet.cheqd.net/cosmos/bank/v1beta1/balances/cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge"

# Should show 5500 CHEQ
```

### Run the Standalone Test

```bash
cd apps/studio-node

# Run test with REAL cosmos payer seed (optional - tests logic without actual transfer)
ENABLE_STANDALONE_TEST=true npm test -- standalone-funding.test.ts
```

## Critical: Use `cheqd` Prefix

When creating wallet from COSMOS_PAYER_SEED:

```typescript
// ✅ CORRECT - Use cheqd prefix for testnet
const wallet = await DirectSecp256k1HdWallet.fromMnemonic(seed, {
  prefix: 'cheqd'
});
// Result: cheqd1xyz... addresses

// ❌ WRONG - Default cosmos prefix won't work on Cheqd
const wallet = await DirectSecp256k1HdWallet.fromMnemonic(seed);
// Result: cosmos1xyz... addresses (incompatible)
```

## Files Created

1. **`src/scripts/fund-testnet-wallet.ts`** - Standalone funding script
2. **`src/__tests__/standalone-funding.test.ts`** - Tests for standalone funding
3. **`src/utils/token-topup.ts`** - Updated to use cosmos payer for testnet

## Next Steps

1. **Fund the system admin testnet wallet manually** (one-time):
   ```bash
   COSMOS_PAYER_SEED="..." tsx src/scripts/fund-testnet-wallet.ts \
     cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge 5500
   ```

2. **Configure Vault** with cosmos payer seed (for automatic top-ups)

3. **Test upload** - system will automatically top up when needed

The testnet wallet will now be funded using your COSMOS_PAYER_SEED instead of requiring a faucet API key!













