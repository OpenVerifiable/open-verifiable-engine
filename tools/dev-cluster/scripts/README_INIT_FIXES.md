# Initialization Fixes for Open Verifiable Engine

## Summary

This document explains the fixes applied to make the dev-cluster initialization work reliably without manual intervention.

## Problems Solved

### 1. M2M Token Authentication Issues
**Problem**: `studio-node` was using M2M tokens to authenticate with Studio API, but validation failed due to:
- Issuer mismatch: Token had `iss: http://localhost:3001/oidc`, Studio expected `http://logto:3001/oidc`
- Audience mismatch: Token had `aud: <resource-url>`, Studio expected `aud: <LOGTO_APP_ID>`
- Missing roles: M2M tokens have `scope` but not `roles`, Studio's `IdTokenUserInfoFetcher` requires `roles`

**Solution**: Use API key authentication instead of M2M tokens
- API keys bypass JWT validation entirely
- `APITokenUserInfoFetcher` looks up user/customer directly in Studio DB
- More reliable for M2M service-to-service communication

### 2. Missing Admin User Roles
**Problem**: Admin user was created but didn't have necessary roles (`Portal`, `Testnet`, `Mainnet`) because roles were assigned before they were created.

**Solution**: Reordered operations in `init-logto.sh`
- Create roles first
- Assign scopes to roles
- **Then** assign roles to admin user

### 3. Missing Scopes on Roles
**Problem**: API calls to assign scopes sometimes failed silently, leaving roles without permissions.

**Solution**: Added verification with database fallback
- Check if critical scopes (e.g., `issue:credential:testnet`) are assigned
- If missing, insert directly into `logto` database `roles_scopes` table
- Ensures initialization completes successfully even if API calls fail

### 4. API Key Creation Requires Authentication
**Problem**: Creating an API key via Studio's `/admin/api-key/create` endpoint requires authentication (circular dependency).

**Solution**: Direct database insertion
- Generate API key and bcrypt hash in `init-logto.sh`
- Insert directly into Studio's `apiKey` table in Postgres
- Store key in Vault and shared config file
- Completely bypasses authentication requirements

## Files Modified

### 1. `/tools/dev-cluster/scripts/init-logto.sh`
- Added Python 3 and bcrypt to dependencies
- Added `create_system_admin_api_key()` function
- Added scope verification with DB fallback
- Fixed admin user role assignment order
- Automated API key creation after bootstrap

### 2. `/apps/studio-node/src/index.ts`
- Added logic to read `SYSTEM_ADMIN_API_KEY` from Vault
- Added logic to read API key from shared config file (fallback)
- Prioritize API key authentication over M2M tokens
- Added comprehensive JWT token debugging logs

### 3. `/apps/studio-node/src/handlers/credential-handler.ts`
- Updated M2M token request to use correct resource

### 4. `/apps/studio-node/src/handlers/bootstrap.ts`
- Added Vault parameters to config
- Added placeholder for future API key creation automation

## New Scripts Created

### `/tools/dev-cluster/scripts/fix-api-key.sh`
**Note**: This script is now a thin wrapper around the shared library (`lib/create-api-key-lib.sh`). The actual API key creation logic has been consolidated into the shared library for consistency across all scripts.
Manual fix script for creating API key when needed:
- Connects to Studio Postgres database
- Generates API key with bcrypt hash
- Inserts into `apiKey` table
- Stores in Vault

### `/tools/dev-cluster/scripts/fix-logto-roles.sh`
Manual fix for assigning roles to admin user:
- Connects to Logto database
- Assigns `Portal`, `Testnet`, `Mainnet` roles

### `/tools/dev-cluster/scripts/fix-logto-scopes-assignment.sh`
Manual fix for assigning scopes to roles:
- Verifies critical scopes are assigned
- Inserts into `roles_scopes` table if missing

## How It Works Now

### Fresh Deployment Flow
1. `init-logto.sh` runs automatically in `logto-init` container
2. Creates all resources, scopes, and roles in Logto
3. Creates admin user (triggers PostRegister webhook)
4. Waits for Studio bootstrap to complete
5. **Automatically creates API key** and stores in Vault
6. Assigns all necessary roles to admin user
7. Verifies critical scopes are assigned

### Studio-Node Startup Flow
1. Reads `SYSTEM_ADMIN_API_KEY` from Vault (primary)
2. Falls back to shared config file `/shared/.env.logto` (if Vault unavailable)
3. Configures Studio client with API key authentication
4. All credential issuance requests use API key (bypasses M2M token issues)

## Vault Storage Paths

- **Primary**: `kv/ove/config` (accessed via `vault read kv/data/ove/config` in API)
- **Keys stored**:
  - `SYSTEM_ADMIN_API_KEY`: API key for studio-node authentication
  - `SYSTEM_ADMIN_CUSTOMER_ID`: Customer UUID for default authentication
  - `SYSTEM_ADMIN_USER_ID`: User ID (logToId) for reference

## Testing

After deployment:
1. Check `studio-node` logs: Should show `✅ System admin API key loaded from Vault`
2. Try credential issuance via DIDComm
3. Should succeed with `200 OK` instead of `403` or `500`

## Troubleshooting

If credential issuance still fails:

### Error: `403 Unauthorized`
- User doesn't have required scopes
- Run: `./scripts/fix-logto-scopes-assignment.sh`
- Or check Logto admin console for user roles

### Error: `500 JWT validation failed`
- API key not loaded correctly
- Check Vault: `vault kv get kv/ove/config`
- Run: `./scripts/fix-api-key.sh`

### Error: Database "originvault" does not exist
- Studio hasn't initialized its database yet
- Wait for Studio to be healthy
- Check `docker compose logs studio` for errors

## Future Improvements

1. **Persistent Vault in Dev**: Use Vault file backend instead of dev mode to survive restarts
2. **Health Checks**: Add proper health checks to all services in docker-compose.yml
3. **Retry Logic**: Add retry logic to API calls in init-logto.sh (currently single attempt)
4. **Test Automation**: Add integration tests that verify init completed successfully

## Technical Details

### Why API Keys Instead of M2M Tokens?

M2M tokens from Logto are designed for machine-to-machine auth, but Studio's auth guard has a bug:
- When both `Authorization: Bearer <token>` and `customer-id` headers are present, Studio uses the `customer-id` value as the token (incorrect)
- When only `Authorization: Bearer <token>` is present, Studio uses `IdTokenUserInfoFetcher` which expects user ID tokens (not M2M tokens)
- `IdTokenUserInfoFetcher` validates audience against `LOGTO_APP_ID`, but M2M tokens have `aud: <resource-url>`
- `IdTokenUserInfoFetcher` requires `roles` claim, but M2M tokens only have `scope`

API key authentication completely bypasses these issues:
- No JWT validation
- Direct database lookup
- Works reliably for service-to-service communication

### Database Tables Used

**Logto Database** (`logto`):
- `users`: User accounts
- `roles`: Role definitions
- `scopes`: Permission definitions
- `users_roles`: User-to-role mappings
- `roles_scopes`: Role-to-scope mappings

**Studio Database** (`originvault` or `app`):
- `customer`: Customer entities (email, customerId)
- `user`: User entities (logToId, customerId)
- `apiKey`: API keys (apiKeyHash, fingerprint, customerId, userId)

## Maintenance

### Adding New Scopes
1. Add to scope list in `init-logto.sh` (e.g., `TESTNET_SCOPES_NAMES`)
2. Script will auto-create and assign on next run

### Adding New Roles
1. Create role in `init-logto.sh` (similar to Portal/Testnet/Mainnet)
2. Assign scopes using `assign_scopes_to_role` function
3. Add to admin user role assignment block

### Rotating API Keys
```bash
# 1. Delete old key from DB
docker compose exec -T postgres psql -U postgres -d originvault -c "DELETE FROM \"apiKey\" WHERE name LIKE 'System Admin%';"

# 2. Delete from Vault
docker compose exec -T vault vault kv patch kv/ove/config SYSTEM_ADMIN_API_KEY-

# 3. Re-run init or manual fix
./scripts/fix-api-key.sh
```


