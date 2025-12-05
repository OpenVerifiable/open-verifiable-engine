# Logto Auto-Configuration Setup

This directory contains scripts for automatically configuring Logto on startup.

## How It Works

1. **Logto Container** starts with database migrations
2. **Init Container** (`logto-init`) waits for Logto to be ready
3. **Init Script** (`init-logto.sh`) creates the SPA application via API
4. **App ID** is saved to a shared Docker volume (`logto_config`)
5. **Frontend** reads the App ID from the shared volume on startup

## Files

- `init-logto.sh`: Creates SPA application and saves App ID
- `../apps/put-web/entrypoint.sh`: Loads App ID before starting frontend

## Shared Volume

The `logto_config` volume contains:
- `.env.logto`: Generated App ID for frontend

## Manual Override

To manually configure:
1. Visit http://localhost:3002
2. Create admin account
3. Create SPA application
4. Copy App ID to `apps/put-web/.env.local`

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
















