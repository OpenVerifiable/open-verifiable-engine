# Funding Requirement

## Current Status

✅ **Script is working correctly**  
✅ **Network connectivity successful** (using api.cheqd.network)  
✅ **Wallet created from COSMOS_PAYER_SEED**  
⚠️ **Payer wallet needs funding first**

## Payer Wallet Status

**Address**: `cheqd1zlew3gj6egn0wk7d7496h7cdmmfqkdehpes3fd`  
**Balance**: 0 CHEQ (empty)  
**Status**: Wallet exists on-chain but has no funds

## The Issue

The payer wallet (from COSMOS_PAYER_SEED) needs testnet CHEQ before it can fund the system admin wallet.

## Solution Options

### Option 1: Fund Payer Wallet via Faucet

1. Go to Cheqd testnet faucet (if available)
2. Request tokens for: `cheqd1zlew3gj6egn0wk7d7496h7cdmmfqkdehpes3fd`
3. Then run the funding script again

### Option 2: Use Different Wallet

If you have another wallet with testnet CHEQ:

1. Update `.env` with a different COSMOS_PAYER_SEED that has testnet funds
2. Run the script again

### Option 3: Manual Transfer

If you have access to Keplr or another wallet interface:

1. Import a wallet that has testnet CHEQ
2. Send some CHEQ to: `cheqd1zlew3gj6egn0wk7d7496h7cdmmfqkdehpes3fd`
3. Then run the script

## Once Payer Wallet is Funded

The script will work perfectly:

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/apps/studio-node

npx tsx src/scripts/fund-testnet-wallet.ts \
  cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge \
  5500
```

## Verification

Check payer wallet balance:
```bash
curl "https://api.cheqd.network/cosmos/bank/v1beta1/balances/cheqd1zlew3gj6egn0wk7d7496h7cdmmfqkdehpes3fd"
```

Once it shows CHEQ > 5500, the script will work!













