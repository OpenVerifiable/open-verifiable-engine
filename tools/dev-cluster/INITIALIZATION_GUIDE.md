# Open Verifiable Engine - Initialization Guide

## Overview

The `init-logto.sh` script now handles complete automated initialization including:
- ✅ Logto configuration (apps, resources, roles, scopes)
- ✅ Admin user creation with proper role assignments
- ✅ System Admin API key creation (for studio-node authentication)
- ✅ Test issuer DID import (if configured)
- ✅ Webhook configuration

## Prerequisites

### Required in Vault (for full automation)

The following must be set in Vault before running initialization:

```bash
# Test Issuer DID (for credential issuance)
vault kv put kv/ove/config/public/TEST_ISSUER_DID value="did:cheqd:testnet:YOUR-DID-HERE"
vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value="YOUR-PRIVATE-KEY-HEX"
vault kv put kv/ove/config/ISSUER_PUBLIC_KEY_HEX value="YOUR-PUBLIC-KEY-HEX"
```

### Optional Configuration

- `NGROK_BACKEND_URL`: Public backend URL (for production deployments)
- `STRIPE_SECRET_KEY`: Stripe integration
- `SENDGRID_API_KEY`: Email notifications

## What init-logto.sh Does Automatically

### 1. Infrastructure Setup
- Installs dependencies (jq, curl, python3, bcrypt, postgresql-client)
- Waits for Logto and Postgres to be ready
- Creates bootstrapper M2M app for admin access

### 2. Logto Configuration
- Creates Studio API resource with granular scopes
- Creates roles: Portal, Testnet, Mainnet, FeedbackAdmin
- Assigns scopes to roles (with DB fallback verification)
- Creates applications: SPA, Studio M2M, Backend M2M
- Configures webhooks for Studio integration

### 3. Admin User Setup
- Creates admin user (triggers PostRegister webhook → Studio bootstrap)
- Waits for Studio bootstrap to complete
- Assigns Portal/Testnet/Mainnet roles to admin user
- Verifies role assignment via DB

### 4. Authentication Setup
- Generates System Admin API key using shared library (`lib/create-api-key-lib.sh`)
- Stores hash in Studio's `apiKey` table (Postgres)
- Stores key in Vault at `kv/data/ove/config` with keys:
  - `SYSTEM_ADMIN_API_KEY`: Plaintext API key
  - `SYSTEM_ADMIN_CUSTOMER_ID`: Customer UUID
  - `SYSTEM_ADMIN_USER_ID`: User UUID (logToId)
- Stores key in `/shared/.env.logto` for file-based persistence
- Automatically called during `reset-and-provision.sh` via `ensure-system-admin-api-key.sh`

### 5. DID Import (if configured)
- Reads TEST_ISSUER_DID and keys from Vault
- Inserts directly into Veramo tables (`identifier`, `key`)
- Enables immediate credential issuance

## Running Initialization

### Fresh Deployment

```bash
cd tools/dev-cluster

# 1. Start services
docker compose up -d

# 2. Initialization runs automatically via logto-init container
# Watch progress:
docker compose logs -f logto-init

# 3. Verify completion
docker compose logs logto-init | grep "INITIALIZATION COMPLETE"
```

### Re-running After Changes

```bash
# Restart just the init container (idempotent)
docker compose restart logto-init

# Or full reset (WARNING: destroys all data)
docker compose down -v
docker compose up -d
```

## Verification

### Check API Key Works

```bash
# 1. Check studio-node logs
docker compose logs studio-node | grep "API key"
# Should show: ✅ System admin API key loaded from Vault

# 2. Check Vault
docker compose exec -T vault vault kv get kv/ove/config | grep SYSTEM_ADMIN_API_KEY
```

### Check DID Import

```bash
# Query Veramo database
docker compose exec -T postgres psql -U postgres -d originvault -c \
  "SELECT did, provider, alias FROM identifier WHERE provider LIKE 'did:cheqd%';"
```

### Check Admin User Roles

```bash
# Query Logto database
docker compose exec -T postgres psql -U postgres -d logto -c \
  "SELECT r.name FROM roles r 
   JOIN users_roles ur ON r.id = ur.role_id 
   JOIN users u ON ur.user_id = u.id 
   WHERE u.primary_email = 'admin@originvault.io';"
```

Should show: Portal, Testnet, Mainnet

## Troubleshooting

### Error: "credential.issuer must be a DID managed by this agent"

**Cause**: Test issuer DID not imported into Veramo

**Fix**:
```bash
# Option 1: Set in Vault and re-run init
vault kv put kv/ove/config/public/TEST_ISSUER_DID value="<your-did>"
vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value="<hex>"
vault kv put kv/ove/config/ISSUER_PUBLIC_KEY_HEX value="<hex>"
docker compose restart logto-init

# Option 2: Run manual import script
./scripts/import-did-to-veramo.sh
```

### Error: "403 Unauthorized"

**Cause**: User doesn't have required scopes

**Fix**:
```bash
# Run scope verification script
./scripts/fix-logto-scopes-assignment.sh
```

### Error: "500 JWT validation failed"

**Cause**: API key not loaded or missing

**Fix**:
```bash
# Re-create API key
./scripts/fix-api-key.sh
docker compose restart studio-node
```

### Error: Database "originvault" does not exist

**Cause**: Studio hasn't initialized

**Fix**:
```bash
# Check Studio logs
docker compose logs studio | grep -i "database\|error"

# Restart Studio
docker compose restart studio
```

## Manual Scripts (Fallbacks)

If initialization fails partially, these scripts can fix specific issues:

- `./scripts/fix-api-key.sh` - Manual fix script (thin wrapper around shared library)
- `./scripts/ensure-system-admin-api-key.sh` - Standalone script to ensure API key exists
- `./scripts/lib/create-api-key-lib.sh` - Shared library with API key creation logic
- `./scripts/fix-logto-roles.sh` - Assign roles to admin user
- `./scripts/fix-logto-scopes-assignment.sh` - Assign scopes to roles
- `./scripts/import-did-to-veramo.sh` - Import DID into Veramo
- `./scripts/import-test-did.sh` - Import DID via Studio API (requires auth)

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│ Initialization Flow                                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  init-logto.sh (Alpine container)                          │
│      │                                                       │
│      ├─→ Configure Logto                                   │
│      │    ├─ Create resources & scopes                     │
│      │    ├─ Create roles (Portal, Testnet, Mainnet)       │
│      │    ├─ Assign scopes to roles ✅ with DB fallback   │
│      │    └─ Create M2M apps                               │
│      │                                                       │
│      ├─→ Create Admin User                                 │
│      │    └─ Triggers PostRegister webhook                 │
│      │         └─→ studio-node transforms                  │
│      │              └─→ Studio /account/bootstrap          │
│      │                   └─ Creates customer & accounts    │
│      │                                                       │
│      ├─→ Wait for Studio ready                             │
│      │    └─ Check /swagger endpoint (no auth needed)      │
│      │                                                       │
│      ├─→ Create API Key ✅ NEW                             │
│      │    ├─ Generate key + bcrypt hash                    │
│      │    ├─ Insert into Studio DB (apiKey table)          │
│      │    └─ Store in Vault + shared config                │
│      │                                                       │
│      ├─→ Import Test Issuer DID ✅ NEW                     │
│      │    ├─ Read from Vault                               │
│      │    ├─ Insert into identifier table                  │
│      │    └─ Insert into key table                         │
│      │                                                       │
│      └─→ Assign Roles to Admin User ✅ FIXED               │
│           └─ Portal, Testnet, Mainnet (after creation)     │
│                                                             │
│  studio-node startup                                        │
│      │                                                       │
│      ├─→ Read SYSTEM_ADMIN_API_KEY from Vault             │
│      ├─→ Configure Studio client with API key              │
│      └─→ Register DIDComm handlers                         │
│                                                             │
│  Credential Issuance (via DIDComm)                         │
│      │                                                       │
│      ├─→ studio-node receives request                      │
│      ├─→ Calls Studio API with API key (x-api-key header) │
│      ├─→ Studio validates API key (no JWT needed)          │
│      ├─→ Studio looks up user scopes from Logto            │
│      ├─→ Studio finds test issuer DID in Veramo            │
│      └─→ Studio issues credential ✅                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Files Modified

1. **`tools/dev-cluster/scripts/init-logto.sh`**
   - Added `create_system_admin_api_key()` function
   - Added `import_test_issuer_did_to_veramo()` function
   - Fixed role assignment timing
   - Added scope verification with DB fallback
   - Updated Studio health check to use `/swagger`

2. **`apps/studio-node/src/index.ts`**
   - Added API key reading from Vault
   - Added API key reading from shared config (fallback)
   - Prioritize API key over M2M tokens
   - Added JWT debugging logs

3. **`apps/studio-node/src/handlers/bootstrap.ts`**
   - Added Vault integration for storing customer/user IDs

## Next Steps

After initialization completes:

1. **Set Test Issuer DID** (if not already done):
   ```bash
   # From host machine
   cd tools/dev-cluster
   docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault \
     vault kv put kv/ove/config/public/TEST_ISSUER_DID value="did:cheqd:testnet:YOUR-DID"
   
   docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault \
     vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value="YOUR-PRIVATE-KEY"
   
   docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN=dev-root-token vault \
     vault kv put kv/ove/config/ISSUER_PUBLIC_KEY_HEX value="YOUR-PUBLIC-KEY"
   
   # Re-run init to import DID
   docker compose restart logto-init
   ```

2. **Test Credential Issuance**:
   - Trigger a credential issuance via DIDComm
   - Should succeed with 200 OK

## Success Criteria

Initialization is complete when you see:

```
✅ [studio-node] System admin API key loaded from Vault (42 chars)
✅ [studio-node] Studio client configured with API key authentication (preferred)
✅ OVE Node initialized
```

And credential issuance succeeds without errors.


