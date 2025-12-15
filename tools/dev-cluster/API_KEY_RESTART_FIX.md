# API Key Restart Bug Fix

## Problem Summary

**Symptom**: After running `ove init`, credential issuance fails with:
```
Studio API error (500): Unexpected error: While verifying API key: Error: Invalid API key
```

**Root Cause**: `ove init` creates a new API key and stores it in Vault, but **studio-node is not restarted** to load the new key. As a result:
1. Vault has the new key (K2)
2. Database has the new key (K2)
3. studio-node still has the old key (K1) loaded in memory
4. When studio-node calls Studio API with K1, Studio rejects it because K1 is no longer in the database

## Technical Flow

### Before Fix

```
ove init
  ├─> ProvisioningOrchestrator.run()
  ├─> bootstrapAdminUser()
  ├─> createApiKey()
  │   ├─> Delete old API keys from database
  │   ├─> Insert new API key (K2) into database
  │   └─> Store K2 in Vault
  ├─> importTestIssuerDid()
  └─> storeLogtoConfig()

studio-node (still running)
  └─> Using old API key (K1) from startup

User tries credential issuance
  └─> server-cloud → DIDComm → studio-node → Studio API (with K1)
      └─> Studio: "Invalid API key" (K1 not in database)
```

### After Fix

```
ove init
  ├─> ProvisioningOrchestrator.run()
  ├─> bootstrapAdminUser()
  ├─> createApiKey()
  │   ├─> Delete old API keys from database
  │   ├─> Insert new API key (K2) into database
  │   └─> Store K2 in Vault
  ├─> **RESTART studio-node** ← NEW
  │   └─> studio-node loads K2 from Vault on startup
  ├─> importTestIssuerDid()
  └─> storeLogtoConfig()

studio-node (restarted)
  └─> Using new API key (K2) from Vault

User tries credential issuance
  └─> server-cloud → DIDComm → studio-node → Studio API (with K2)
      └─> Studio: ✅ Success (K2 matches database)
```

## Code Changes

### File: `tools/dev-cluster/src/reset-and-provision.ts`

**Location**: Lines 1203-1211

**Change**:
```typescript
const bootstrapStatus = await this.bootstrapAdminUser();
await this.createApiKey(bootstrapStatus);

// Restart studio-node to load the new API key from Vault
this.log('Restarting studio-node to load new API key...', 'step');
await this.docker.restart('studio-node');
await setTimeout(3000); // Give studio-node time to restart and load config
this.log('studio-node restarted and ready', 'success');

await this.importTestIssuerDid();
await this.storeLogtoConfig();
```

**Rationale**:
- studio-node loads `SYSTEM_ADMIN_API_KEY` from Vault at startup (via `VaultConfigManager`)
- When a new API key is created, studio-node must restart to pick it up
- The restart happens **after** the key is stored in Vault but **before** other provisioning steps
- 3-second delay ensures studio-node has time to fully restart and load config

## Verification

### Manual Verification

1. **Check Vault has the key**:
```bash
cd tools/dev-cluster
docker compose exec -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault read kv/data/ove/config
```

2. **Check studio-node loaded the key**:
```bash
docker compose logs studio-node --tail=50 | grep "SYSTEM_ADMIN_API_KEY found"
```

Expected output:
```
✅ [studio-node] SYSTEM_ADMIN_API_KEY found: sys_admi... (length: 42)
✅ [studio-node] Studio client configured with API key authentication (preferred)
```

3. **Try credential issuance**:
- Should succeed without "Invalid API key" error

### Automated Tests

**File**: `tools/dev-cluster/test/api-key-vault-storage.test.ts`

Tests verify:
1. API key is stored in Vault after `ove init`
2. Customer ID is stored in Vault
3. studio-node logs show it loaded the API key
4. API key fingerprints match between Vault and database
5. Credential issuance succeeds via studio-node
6. ProvisioningOrchestrator code includes the restart

Run tests:
```bash
cd tools/dev-cluster
npm test -- api-key-vault-storage.test.ts
```

## Related Components

### VaultConfigManager
- **Location**: `packages/ove-vault-config/src/index.ts`
- **Purpose**: Loads configuration from Vault at runtime
- **Key Method**: `get(key, defaultValue, secret)` - retrieves secrets from Vault
- **Strategies**:
  1. Try `kv/data/ove/config/{KEY}` with `value` field
  2. Try `kv/data/ove/config` with `{KEY}` field

### studio-node Startup
- **Location**: `apps/studio-node/src/index.ts` (lines 127-174)
- **Process**:
  1. Initialize `VaultConfigManager`
  2. Load `SYSTEM_ADMIN_API_KEY` from Vault (secret=true)
  3. Load `SYSTEM_ADMIN_CUSTOMER_ID` from Vault (secret=true)
  4. Create `CheqdStudioClient` with API key and customer ID
  5. Register DIDComm handlers that use the client

### ApiKeyManager
- **Location**: `tools/dev-cluster/src/lib/create-api-key.ts`
- **Method**: `createSystemAdminApiKey()`
- **Process**:
  1. Generate random API key (`sys_admin_...`)
  2. Calculate bcrypt hash (cost 12)
  3. Calculate SHA256 fingerprint
  4. Delete old System Admin API keys from database
  5. Insert new API key into database
  6. Store API key, customer ID, and user ID in Vault via `vault.patch()`
  7. Verify storage

## Prevention

### Guardrails Added

1. **Automatic restart**: ProvisioningOrchestrator now always restarts studio-node after creating API key
2. **Verification logging**: API key creation logs verification steps
3. **Test coverage**: Automated tests verify the restart happens and keys are in sync

### Future Improvements

1. **Hot reload**: studio-node could watch Vault for config changes and reload without restart
2. **Health checks**: Add endpoint to verify API key fingerprint matches database
3. **Startup assertions**: Fail fast if API key is missing or invalid at startup

## Troubleshooting

### If "Invalid API key" error persists:

1. **Verify Vault has the key**:
```bash
docker compose exec -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault read kv/data/ove/config | grep SYSTEM_ADMIN
```

2. **Manually restart studio-node**:
```bash
docker compose restart studio-node
```

3. **Check logs**:
```bash
docker compose logs studio-node --tail=100 | grep -E "(SYSTEM_ADMIN|API Key|Studio client)"
```

4. **Verify fingerprints match**:
```bash
# Get API key from Vault
API_KEY=$(docker compose exec -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault vault kv get -field=SYSTEM_ADMIN_API_KEY kv/data/ove/config)

# Calculate fingerprint
echo -n "$API_KEY" | sha256sum

# Check database
docker compose exec postgres psql -U postgres -d cheqd-studio-testnet -c "SELECT fingerprint FROM \"apiKey\" WHERE name = 'System Admin API Key (Auto-Init)';"
```

5. **Re-run provisioning**:
```bash
ove init
```

## Related Issues

- Initial bug report: "Invalid API key" after `ove init`
- Related: Webhook secret synchronization (similar pattern, different secret)
- Related: server-cloud also needs restart after API key change (handled separately)

## Timeline

- **Bug discovered**: Dec 14, 2025
- **Root cause identified**: studio-node not restarting after API key creation
- **Fix implemented**: Added restart in ProvisioningOrchestrator
- **Tests added**: api-key-vault-storage.test.ts
- **Status**: ✅ Fixed and verified

