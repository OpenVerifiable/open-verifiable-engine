# Quick Fix Guide - System Admin Customer ID Issue

## Current Problem

```
[IngestHandler] ⚠️ LOGTO_ENDPOINT or LOGTO_M2M_TOKEN not configured, cannot fetch system admin customer ID from Logto
[StudioSigner] Creating DIDComm message with customerId: NOT PROVIDED
```

## Quick Fix (5 Minutes)

### 1. Store System Admin Customer ID in Vault

```bash
cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/tools/dev-cluster

# Store the customer ID you already have
docker compose exec -T vault vault kv patch kv/ove/config \
    SYSTEM_ADMIN_CUSTOMER_ID="516fc342-2a86-48c4-8ff9-314eb4d0929d"
```

### 2. Configure Logto Access (for fallback)

```bash
# Get M2M token from shared config
LOGTO_M2M_TOKEN=$(docker run --rm -v dev-cluster_shared:/shared alpine \
    sh -c "grep '^LOGTO_M2M_TOKEN=' /shared/.env.logto | cut -d= -f2 | tr -d '\"'")

# Store in Vault
docker compose exec -T vault vault kv patch kv/ove/config \
    LOGTO_ENDPOINT="http://logto:3001"

docker compose exec -T vault vault kv patch kv/ove/config \
    LOGTO_M2M_TOKEN="$LOGTO_M2M_TOKEN"
```

### 3. Enable Account Top-Up

```bash
docker compose exec -T vault vault kv patch kv/ove/config \
    ENABLE_ACCOUNT_TOPUP="true" \
    TESTNET_MINIMUM_BALANCE="5000" \
    MAINNET_MINIMUM_BALANCE="5000"
```

### 4. Store Cosmos Payer Seed (for mainnet funding)

```bash
# If you have COSMOS_PAYER_SEED in your environment
docker compose exec -T vault vault kv patch kv/ove/config \
    COSMOS_PAYER_SEED="$COSMOS_PAYER_SEED"

# Or manually enter it (replace with your actual seed)
docker compose exec -T vault vault kv patch kv/ove/config \
    COSMOS_PAYER_SEED="your twelve word mnemonic seed phrase here for cosmos payer wallet"
```

### 5. Restart Services

```bash
docker compose restart server-cloud studio-node

# Wait a moment for services to start
sleep 5
```

### 6. Verify Configuration

```bash
# Check Vault has the values
docker compose exec vault vault kv get kv/ove/config

# Should see:
# SYSTEM_ADMIN_CUSTOMER_ID    516fc342-2a86-48c4-8ff9-314eb4d0929d
# LOGTO_ENDPOINT              http://logto:3001
# ENABLE_ACCOUNT_TOPUP        true
# ...
```

### 7. Test Upload

Upload an image (unauthenticated) and check logs:

```bash
# Watch logs
docker compose logs -f server-cloud | grep "IngestHandler\|StudioSigner"

# You should see:
# [IngestHandler] ✅ Found SYSTEM_ADMIN_CUSTOMER_ID in Vault: 516fc342...
# [StudioSigner] Creating DIDComm message with customerId: 516fc342-2a86-48c4-8ff9-314eb4d0929d
```

## Automated Funding

Once configured, the system will automatically:

1. **Testnet** (empty `cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge`):
   - Check balance
   - Request 100k CHEQ from faucet
   - Retry credential issuance

2. **Mainnet** (empty `cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx`):
   - Check balance
   - Transfer 5500 CHEQ from cosmos payer seed wallet
   - Retry credential issuance

## Verify It's Working

```bash
# Use the diagnostic script
./scripts/check-admin-balance.sh

# Or manually check:
# Testnet balance (correct API endpoint)
curl "https://api.testnet.cheqd.net/cosmos/bank/v1beta1/balances/cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge"

# Mainnet balance (correct API endpoint)  
curl "https://api.cheqd.net/cosmos/bank/v1beta1/balances/cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx"
```

### Current Status (Verified)

**Both wallets are EMPTY (0 CHEQ)**:
- Testnet: `cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge` - **0 CHEQ**
- Mainnet: `cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx` - **0 CHEQ**

This is normal for a new system. The automatic top-up will fund them when:
1. Vault is configured (customer ID, endpoints, top-up enabled)
2. An upload is attempted
3. System detects insufficient balance
4. Faucet (testnet) or cosmos payer transfer (mainnet) executes
5. Transaction retries and succeeds

## Understanding the 3 Errors You Saw

From your logs:

### Error 1: SYSTEM_ADMIN_CUSTOMER_ID not in Vault
```
[IngestHandler] SYSTEM_ADMIN_CUSTOMER_ID not in Vault, fetching from Logto...
```
**Meaning**: The customer ID wasn't stored in Vault after bootstrap  
**Fix**: Run step 1 above to store it

### Error 2: LOGTO_ENDPOINT or LOGTO_M2M_TOKEN not configured
```
⚠️ LOGTO_ENDPOINT or LOGTO_M2M_TOKEN not configured, cannot fetch system admin customer ID from Logto
```
**Meaning**: The fallback to fetch from Logto can't work without Logto access  
**Fix**: Run steps 2-3 above to configure Logto access

### Error 3: Customer ID not found
```
⚠️ SYSTEM_ADMIN_CUSTOMER_ID not found in Vault or Logto - operations may fail
```
**Meaning**: Both primary (Vault) and fallback (Logto) failed  
**Result**: StudioSigner gets `customerId: NOT PROVIDED` and can't authenticate

**All 3 errors are related** - they're a cascade from the missing Vault configuration.

## If Still Not Working

### Debug Checklist

1. **Check Vault is running**:
   ```bash
   docker compose ps vault
   ```

2. **Check Vault token is valid**:
   ```bash
   docker compose exec vault vault status
   ```

3. **Manually verify SYSTEM_ADMIN_CUSTOMER_ID**:
   ```bash
   docker compose exec vault vault kv get -field=SYSTEM_ADMIN_CUSTOMER_ID kv/ove/config
   ```

4. **Check server-cloud environment** (should show Vault variables):
   ```bash
   docker compose exec server-cloud env | grep -E "VAULT|LOGTO|SYSTEM_ADMIN"
   ```

5. **Check logs for configuration loading**:
   ```bash
   docker compose logs server-cloud | grep -i "config\|vault"
   ```

## Next Upload Should Show

```
[IngestHandler] Checking for user ID: NOT FOUND
[IngestHandler] ⚠️ No user ID found in request - using system admin account
[IngestHandler] Attempting to retrieve SYSTEM_ADMIN_CUSTOMER_ID from Vault...
[IngestHandler] ✅ Found SYSTEM_ADMIN_CUSTOMER_ID in Vault: 516fc342...
[IngestHandler] ✅ Using system admin customer ID: 516fc342-2a86-48c4-8ff9-314eb4d0929d
[IngestHandler] ✅ System admin customer name: System Admin
[IngestHandler] ✅ System admin customer email: admin@originvault.io
[StudioSigner] Creating DIDComm message with customerId: 516fc342-2a86-48c4-8ff9-314eb4d0929d
[CredentialHandler] Customer ID: 516fc342-2a86-48c4-8ff9-314eb4d0929d
[TokenTopUp] Checking testnet balance for cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge
[TokenTopUp] ⚠️ Balance below minimum, requesting tokens from faucet...
[TokenTopUp] ✅ Tokens requested successfully
```

