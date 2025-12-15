# System Admin Customer ID & Token Top-Up - Implementation Audit

## Current Issue

Your logs show:
```
[IngestHandler] ⚠️ No user ID found in request - using system admin account
[IngestHandler] SYSTEM_ADMIN_CUSTOMER_ID not in Vault, fetching from Logto...
⚠️ LOGTO_ENDPOINT or LOGTO_M2M_TOKEN not configured, cannot fetch system admin customer ID from Logto
⚠️ SYSTEM_ADMIN_CUSTOMER_ID not found in Vault or Logto - operations may fail
[StudioSigner] Creating DIDComm message with customerId: NOT PROVIDED
```

## Root Causes

### 1. LOGTO_ENDPOINT and LOGTO_M2M_TOKEN Not Configured in server-cloud

**Problem**: `server-cloud` needs Logto config to fetch system admin customer ID

**Files to check**:
- `/home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/apps/server-cloud/.env`
- Vault: `kv/ove/config` should have `LOGTO_ENDPOINT` and secret `LOGTO_M2M_TOKEN`

**Expected values** (from your system):
```bash
LOGTO_ENDPOINT=http://localhost:3001  # or http://logto:3001 in Docker
LOGTO_M2M_TOKEN=<M2M access token from Logto>
```

### 2. SYSTEM_ADMIN_CUSTOMER_ID Not Stored in Vault

**Problem**: `reset-and-provision.sh` extracts customer ID from bootstrap but may not have stored it in Vault

**Verification**:
```bash
# Check if customer ID is in Vault
docker compose exec vault vault kv get -field=SYSTEM_ADMIN_CUSTOMER_ID kv/ove/config

# If not found, manually store it:
docker compose exec vault vault kv patch kv/ove/config \
    SYSTEM_ADMIN_CUSTOMER_ID="516fc342-2a86-48c4-8ff9-314eb4d0929d"
```

### 3. System Admin Accounts Empty (No Funds)

You showed:
```json
{
  "customer": {
    "id": "516fc342-2a86-48c4-8ff9-314eb4d0929d",
    "name": "System Admin"
  },
  "paymentAccount": {
    "mainnet": "cheqd1w9gz0a7u5q7d3tquvxkjzg75z2elxd46c9t0xx",
    "testnet": "cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge"
  }
}
```

**Problem**: Both accounts exist but have no funds

**Solution**: Fund them using our top-up system

## Implementation Plan Success Review

### ✅ Completed Items

1. **Token Top-Up Utility Extended** (`token-topup.ts`)
   - ✅ Added `transferTokensFromPayer()` for mainnet
   - ✅ Created `ensureBalance()` with network parameter
   - ✅ Backward compatibility with `ensureTestnetBalance()`
   - ✅ Updated `TokenTopUpConfig` interface

2. **Dependencies Added** (`package.json`)
   - ✅ Added `@cosmjs/proto-signing` and `@cosmjs/stargate`

3. **Vault Storage** (`reset-and-provision.sh`)
   - ✅ Added code to store `SYSTEM_ADMIN_CUSTOMER_ID` in Vault

4. **Startup Loading** (`studio-startup.sh`)
   - ✅ Added loading of `SYSTEM_ADMIN_CUSTOMER_ID`
   - ✅ Added loading of `COSMOS_PAYER_SEED`, `MAINNET_RPC_URL`, `MAINNET_MINIMUM_BALANCE`

5. **System Admin for Unauthenticated** (`didcomm-handlers.ts`)
   - ✅ Added Vault lookup
   - ✅ Added Logto fallback with detailed logging
   - ✅ Error handling and diagnostics

6. **Bootstrap Handler** (`bootstrap.ts`)
   - ✅ Updated to top up both testnet and mainnet

7. **Retry Logic** (`credential-handler.ts`, `resource-handler.ts`)
   - ✅ Updated to detect network from issuerDid
   - ✅ Updated to call `ensureBalance()` with network parameter

8. **Tests Created**
   - ✅ `token-topup-integration.test.ts` - Wallet creation and faucet funding (7 tests passing)
   - ✅ `system-admin-customer-id.test.ts` - Customer ID retrieval (8 tests passing)

### ⚠️ Configuration Gaps

1. **server-cloud Environment** - Missing:
   - `LOGTO_ENDPOINT`
   - `LOGTO_M2M_TOKEN`
   - These are needed to fetch system admin customer ID from Logto

2. **Vault Configuration** - May be missing:
   - `SYSTEM_ADMIN_CUSTOMER_ID` (should be set after bootstrap)
   - `COSMOS_PAYER_SEED` (for mainnet transfers)
   - `MAINNET_RPC_URL` (defaults to `https://rpc.cheqd.network`)
   - `MAINNET_MINIMUM_BALANCE` (defaults to 5000)
   - `TESTNET_MINIMUM_BALANCE` (defaults to 5000)
   - `ENABLE_ACCOUNT_TOPUP=true`

## Action Items to Fix Current Issue

### Immediate Fixes

1. **Store System Admin Customer ID in Vault**:
   ```bash
   docker compose exec vault vault kv patch kv/ove/config \
       SYSTEM_ADMIN_CUSTOMER_ID="516fc342-2a86-48c4-8ff9-314eb4d0929d"
   ```

2. **Configure Logto Access for server-cloud**:
   ```bash
   # Add to Vault public config
   docker compose exec vault vault kv patch kv/ove/config \
       LOGTO_ENDPOINT="http://logto:3001"
   
   # Get M2M token (from Logto) and store in Vault secrets
   # First get the M2M app credentials from init-logto.sh output or .env.logto
   # Then get a token and store it
   docker compose exec vault vault kv patch kv/ove/config \
       LOGTO_M2M_TOKEN="<your-m2m-token>"
   ```

3. **Enable Account Top-Up**:
   ```bash
   docker compose exec vault vault kv patch kv/ove/config \
       ENABLE_ACCOUNT_TOPUP="true" \
       TESTNET_MINIMUM_BALANCE="5000" \
       MAINNET_MINIMUM_BALANCE="5000" \
       TESTNET_RPC_URL="https://rpc.testnet.cheqd.net" \
       MAINNET_RPC_URL="https://rpc.cheqd.network" \
       FAUCET_URI="https://faucet-api.cheqd.network/credit"
   ```

4. **Store Cosmos Payer Seed** (for mainnet funding):
   ```bash
   # Store in Vault secrets
   docker compose exec vault vault kv patch kv/ove/config \
       COSMOS_PAYER_SEED="<your-mnemonic-seed-phrase>"
   ```

5. **Restart Services** to pick up new config:
   ```bash
   docker compose restart server-cloud studio-node
   ```

### Test the Flow

After configuration, test with:

```bash
# 1. Verify Vault config
docker compose exec vault vault kv get kv/ove/config

# 2. Check server-cloud has Logto access
docker compose exec server-cloud env | grep LOGTO

# 3. Upload an image (unauthenticated)
# Should see in logs:
# [IngestHandler] ✅ Found SYSTEM_ADMIN_CUSTOMER_ID in Vault: 516fc342...
# [StudioSigner] Creating DIDComm message with customerId: 516fc342-2a86-48c4-8ff9-314eb4d0929d

# 4. Check that accounts were topped up
# Should see in logs:
# [TokenTopUp] ✅ Balance is sufficient
# OR
# [TokenTopUp] ✅ Tokens requested successfully (testnet via faucet)
# [TokenTopUp] ✅ Tokens transferred successfully (mainnet via cosmos payer)
```

## Testing Strategy (Studio-Style)

Looking at Studio's tests (`tests/e2e/sequential/did/create-positive.release.spec.ts`), they:
1. Use Playwright for e2e testing
2. Authenticate with API keys stored in storage state
3. Test actual API endpoints with real blockchain interactions
4. Rely on pre-funded accounts

### Recommended Test Addition

Create an e2e test that:
1. Creates a testnet wallet using `DirectSecp256k1HdWallet`
2. Funds it via the faucet API
3. Stores the wallet as the system admin account
4. Tests an unauthenticated upload using it

See: `apps/studio-node/src/__tests__/token-topup-integration.test.ts` for the foundation.

## Next Steps

1. Run the immediate fixes above to configure Vault
2. Verify system admin customer ID is being retrieved
3. Test unauthenticated upload
4. Verify automatic top-up works when accounts are empty
5. Monitor logs for successful flow

## Expected Log Flow (Success)

```
[IngestHandler] Checking for user ID: NOT FOUND
[IngestHandler] ⚠️ No user ID found in request - using system admin account
[IngestHandler] Attempting to retrieve SYSTEM_ADMIN_CUSTOMER_ID from Vault...
[IngestHandler] ✅ Found SYSTEM_ADMIN_CUSTOMER_ID in Vault: 516fc342...
[IngestHandler] ✅ Using system admin customer ID: 516fc342-2a86-48c4-8ff9-314eb4d0929d
[IngestHandler] ✅ System admin customer name: System Admin
[IngestHandler] ✅ System admin customer email: admin@originvault.io
[IngestHandler] Calling engine.ingest with: { customerId: '516fc342-2a86-48c4-8ff9-314eb4d0929d', ... }
[Engine] Creating PoU VC with issuer DID: did:cheqd:testnet:...
[StudioSigner] Creating DIDComm message with customerId: 516fc342-2a86-48c4-8ff9-314eb4d0929d
[CredentialHandler] Customer ID: 516fc342-2a86-48c4-8ff9-314eb4d0929d
[TokenTopUp] Getting account info for customer 516fc342-2a86-48c4-8ff9-314eb4d0929d
[TokenTopUp] Checking testnet balance for cheqd1j4d2wq7glxnn9hqckmr40c2z3pdte6xx8gf8ge
[TokenTopUp] Current balance: 0 ncheq (0 CHEQ)
[TokenTopUp] Minimum required: 5000000000000 ncheq (5000 CHEQ)
[TokenTopUp] ⚠️ Balance below minimum, requesting tokens from faucet...
[TokenTopUp] ✅ Tokens requested successfully, waiting a moment for processing...
[CredentialHandler] ✅ Credential issued successfully
```













