# SeaweedFS → Garage Migration Complete ✅

## Summary

Successfully migrated from SeaweedFS S3 to Garage v1.3.0 for object storage in the OpenVerifiable development cluster.

## What Changed

### Removed Services
- **SeaweedFS services**: `master`, `volume`, `filer`, `s3`, `s3-init`
- **CORS workarounds**: `s3-cors-proxy` (nginx), `s3-cors-config`

### Added Services
- **Garage**: Lightweight S3-compatible distributed object store
  - Image: `dxflrs/garage:v1.3.0`
  - S3 API: Port 3900
  - Admin API: Port 3902
- **garage-init**: Automated cluster initialization and credential management

### Modified Files
1. **`docker-compose.yml`**: Replaced SeaweedFS with Garage services
2. **`garage/garage.toml`**: New Garage configuration file
3. **`scripts/init-garage.sh`**: Automated initialization script
4. **`env.example`**: Updated S3 endpoint to `http://localhost:3900`
5. **`apps/server-cloud/src/server.ts`**: Updated ngrok tunnel to port 3900
6. **`package.json`**: Updated `dev:infra` script to start Garage services
7. **`scripts/reset-and-provision.sh`**: Updated to use Garage services
8. **`scripts/e2e-test.sh`**: Updated S3 endpoint
9. **Test scripts**: Updated endpoints and documentation

## Test Results

### ✅ Infrastructure Health
- PostgreSQL: Connected and healthy
- Vault: Connected and healthy
- Garage: Running and healthy
- Logto: Running
- Studio: Running

### ✅ S3 Operations
- List Buckets: Working
- Put Object: Working
- Bucket 'uploads': Created and configured
- Access Key: Generated and stored in Vault
- Secret Key: Generated and stored in Vault

### ⚠️  CORS Configuration
CORS headers are not yet configured in Garage. This will be handled automatically by the backend's `S3Adapter.init()` method when it starts.

## Running the Migration

The migration is **already complete** in your development environment. To start fresh:

```bash
# Clean up and restart
npm run dev:infra

# Or manually:
cd tools/dev-cluster
docker compose up -d postgres garage vault vault-init garage-init logto studio
```

## Credentials

Garage credentials are automatically stored in HashiCorp Vault:
- **Access Key**: `kv/ove/config/public/OVE_S3_ACCESS_KEY`
- **Secret Key**: `kv/ove/config/OVE_S3_SECRET_KEY`
- **Endpoint**: `kv/ove/config/public/OVE_S3_ENDPOINT`

Current Access Key: `GKa8b46ac27612b7d063e40962`

## Architecture

### Garage Configuration
```toml
metadata_dir = "/var/lib/garage/meta"
data_dir = "/var/lib/garage/data"
rpc_bind_addr = "0.0.0.0:3901"
rpc_public_addr = "garage:3901"
rpc_secret = "2048f59440068aae8efb8c0d9c385c507c81173a86126925c6171febae8b94c9"
replication_mode = "1"  # Single-node mode for development

[s3_api]
api_bind_addr = "0.0.0.0:3900"
s3_region = "us-east-1"

[admin]
api_bind_addr = "0.0.0.0:3902"
admin_token = "admin-token-change-in-production"
```

### Initialization Process
1. **Garage starts** with the configuration above
2. **Cluster is initialized** with a single node
3. **Access key is created** with a unique Snowflake-based name
4. **Bucket 'uploads' is created**
5. **Permissions are granted** to the access key
6. **Credentials are stored** in Vault
7. **CORS will be configured** via S3 API when the backend starts

## Testing

### Test S3 Connectivity
```bash
cd tools/dev-cluster
node scripts/test-s3-cors.mjs
```

### Test Infrastructure Health
```bash
cd tools/dev-cluster
./scripts/test-infra-health.sh
```

### Test Garage Configuration
```bash
cd tools/dev-cluster
./scripts/test-garage-config.sh
```

## Cleanup

Remove orphaned SeaweedFS containers:
```bash
cd tools/dev-cluster
docker compose down --remove-orphans
```

## Next Steps

1. **Start the backend**: `npm run dev` to test presigned URL uploads
2. **Verify CORS**: The backend will configure CORS automatically via `S3Adapter.init()`
3. **Test DIDComm uploads**: Upload files through the web UI to verify the full flow
4. **Monitor logs**: `docker compose logs garage` to troubleshoot any issues

## Troubleshooting

### Garage is unhealthy
```bash
docker compose logs garage
docker exec dev-cluster-garage-1 /garage status
```

### Missing credentials
```bash
docker compose up garage-init
docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get kv/ove/config/public/OVE_S3_ACCESS_KEY
```

### Reset cluster
```bash
docker compose down garage
docker volume rm dev-cluster_garage_data
docker compose up -d garage
docker compose up garage-init
```

## Documentation

See `GARAGE_MIGRATION.md` for the full migration plan and technical details.

---

**Migration completed**: December 6, 2025
**Garage version**: v1.3.0
**Migration status**: ✅ Complete

