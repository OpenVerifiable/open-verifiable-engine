# Scripts Directory

This directory contains scripts for automatically configuring Logto, managing API keys, and other initialization tasks.

## Script Organization

### Core Initialization Scripts

- `init-logto.sh`: Comprehensive Logto initialization (creates apps, resources, roles, scopes, webhooks, admin user, API keys)
- `init-garage.sh`: Garage (S3) initialization
- `init-vault.sh`: Vault initialization

### API Key Management

- `ensure-system-admin-api-key.sh`: Standalone script to ensure System Admin API key exists (called during `ove init`)
- `fix-api-key.sh`: Manual fix script for API key creation (thin wrapper around shared library)
- `lib/create-api-key-lib.sh`: Shared library with consolidated API key creation logic (used by all API key scripts)

### Shared Libraries

- `lib/`: Directory containing shared library functions
  - `create-api-key-lib.sh`: API key creation logic (generates key, calculates hash/fingerprint, stores in DB/Vault)

## How Logto Initialization Works

1. **Logto Container** starts with database migrations
2. **Init Container** (`logto-init`) waits for Logto to be ready
3. **Init Script** (`init-logto.sh`) creates:
   - SPA application
   - M2M applications (Studio, Backend)
   - API resources and scopes
   - Roles (Portal, Testnet, Mainnet, FeedbackAdmin)
   - Webhooks
   - Admin user (triggers bootstrap)
   - System Admin API key (via shared library)
4. **App ID** is saved to a shared Docker volume (`logto_config`)
5. **Frontend** reads the App ID from the shared volume on startup

## Shared Volume

The `logto_config` volume contains:
- `.env.logto`: Generated App ID for frontend

## API Key Creation

The System Admin API key is automatically created during initialization. The process:

1. **During `ove init`**: `reset-and-provision.sh` calls `ensure-system-admin-api-key.sh` after logto-init completes
2. **During `init-logto.sh`**: API key is created after bootstrap completes (uses shared library)
3. **Manual fix**: Run `./scripts/fix-api-key.sh` if automatic creation fails

All API key scripts use the shared library (`lib/create-api-key-lib.sh`) for consistency.

## Manual Override

To manually configure Logto:
1. Visit http://localhost:3002
2. Create admin account
3. Create SPA application
4. Copy App ID to `apps/put-web/.env.local`

**Note**: Manual configuration is not recommended - use `init-logto.sh` for automated setup.

## Security Notes

- Development uses simple credentials in docker-compose.yml
- Production should use secrets management
- The init container approach works for both development and CI/CD

## Testing

After running `pnpm cluster:up`, check:
```bash
# Verify init completed
docker logs dev-cluster-logto-init-1

# Check if App ID was generated
docker run --rm -v dev-cluster_logto_config:/shared alpine cat /shared/.env.logto
```

If the init container shows the App ID, configuration was successful!


















