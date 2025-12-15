# Garage Migration Guide

This document describes the migration from SeaweedFS to Garage for S3-compatible object storage in the Open Verifiable Engine development cluster.

## Overview

**Previous Setup**: SeaweedFS (4 services: master, volume, filer, s3) + 3 helper services (s3-init, s3-cors-config, s3-cors-proxy)

**New Setup**: Garage (1 service) + 1 initialization service (garage-init)

## Why Garage?

- ✅ **Proper CORS implementation**: Garage fully supports AWS S3 CORS API, eliminating the need for nginx proxy workarounds
- ✅ **Simpler architecture**: Single service replaces 4 SeaweedFS services
- ✅ **Better presigned URL support**: Native S3 compatibility without signature validation issues
- ✅ **Lighter resource footprint**: More efficient than SeaweedFS for our use case
- ✅ **Community-friendly**: AGPL license, designed for self-hosting

## What Changed

### Docker Services

**Removed**:
- `master` (SeaweedFS metadata)
- `volume` (SeaweedFS data storage)
- `filer` (SeaweedFS file system interface)
- `s3` (SeaweedFS S3 gateway)
- `s3-init` (SeaweedFS config generator)
- `s3-cors-config` (CORS configuration workaround)
- `s3-cors-proxy` (Nginx CORS proxy)

**Added**:
- `garage` (S3-compatible storage service)
- `garage-init` (One-time cluster initialization)

### Ports

- **S3 API**: Changed from `8333` → `3900`
- **Admin API**: `3902` (new, for Garage admin operations)
- **Removed**: `8334` (nginx CORS proxy)

### Configuration Files

**New**:
- `garage/garage.toml` - Garage cluster configuration
- `scripts/init-garage.sh` - Garage initialization script

**Removed**:
- `scripts/generate-s3-config.sh` - SeaweedFS config generator
- `scripts/configure-s3-cors.sh` - SeaweedFS CORS config
- `scripts/configure-s3-cors.js` - SeaweedFS CORS config (Node.js)
- `nginx/s3-cors.conf` - Nginx CORS proxy config

### Environment Variables

**Updated**:
- `OVE_S3_ENDPOINT`: `http://localhost:8333` → `http://localhost:3900`

**No changes needed**:
- `OVE_S3_ACCESS_KEY` - Still auto-generated and stored in Vault
- `OVE_S3_SECRET_KEY` - Still auto-generated and stored in Vault
- `OVE_S3_BUCKET` - Still `uploads`

## Migration Steps

### 1. Stop Existing Services

```bash
cd tools/dev-cluster
docker compose down
```

### 2. Backup Data (Optional)

If you have important data in SeaweedFS, back it up before migration:

```bash
# List objects in bucket
aws s3 ls s3://uploads/ --endpoint-url http://localhost:8333

# Sync to local directory
aws s3 sync s3://uploads/ ./backup/ --endpoint-url http://localhost:8333
```

### 3. Start Garage Services

```bash
docker compose up -d garage vault vault-init
```

Wait for services to be healthy:

```bash
docker compose ps
```

### 4. Initialize Garage

The `garage-init` service runs automatically after `garage` and `vault-init` are ready. It will:

1. Initialize the Garage cluster layout
2. Create access keys
3. Store credentials in Vault
4. Create the `uploads` bucket
5. Configure CORS

Check initialization logs:

```bash
docker compose logs garage-init
```

### 5. Verify Garage Status

```bash
# Check Garage status
docker compose exec garage garage status

# List buckets
docker compose exec garage garage bucket list

# Check bucket info
docker compose exec garage garage bucket info uploads
```

### 6. Restart All Services

```bash
docker compose up -d
```

### 7. Update Backend Configuration

The backend will automatically use the new endpoint from Vault. If you're running the backend locally, ensure it can access Vault or set:

```bash
export OVE_S3_ENDPOINT=http://localhost:3900
```

### 8. Test Upload

Test that uploads work:

```bash
# Generate a presigned URL (via your backend API)
# Then upload a test file
curl -X PUT "https://your-ngrok-url/uploads/test.txt" \
  --data-binary "test content" \
  -H "Content-Type: text/plain"
```

## Verification Checklist

- [ ] Garage service is running and healthy
- [ ] `garage-init` completed successfully
- [ ] Access keys created and stored in Vault
- [ ] Bucket `uploads` exists
- [ ] CORS configured on bucket
- [ ] Backend can connect to Garage
- [ ] Presigned URLs generate successfully
- [ ] Upload via presigned URL works (no CORS errors)
- [ ] Download via presigned URL works

## Troubleshooting

### Garage Service Won't Start

```bash
# Check logs
docker compose logs garage

# Verify configuration
docker compose exec garage garage --help
```

### Initialization Failed

```bash
# Check garage-init logs
docker compose logs garage-init

# Manually run initialization
docker compose exec garage-init /bin/sh /init-garage.sh
```

### CORS Still Not Working

1. Verify CORS is configured:
   ```bash
   docker compose exec garage garage bucket info uploads
   ```

2. Check CORS via S3 API:
   ```bash
   aws s3api get-bucket-cors --bucket uploads \
     --endpoint-url http://localhost:3900 \
     --access-key-id <key> \
     --secret-access-key <secret>
   ```

3. Reconfigure CORS:
   ```bash
   # The S3Adapter.init() method will configure CORS automatically
   # Or use AWS CLI:
   aws s3api put-bucket-cors --bucket uploads \
     --cors-configuration file://cors.json \
     --endpoint-url http://localhost:3900
   ```

### Presigned URLs Return 403

- Verify the endpoint in presigned URL matches `OVE_S3_ENDPOINT` in Vault
- Check that access keys are correct
- Ensure bucket permissions are set: `garage bucket allow uploads --key ov --read --write --owner`

### Port Conflicts

If port 3900 is already in use:

1. Change port in `garage/garage.toml`:
   ```toml
   s3_api_bind_addr = "0.0.0.0:3901"
   ```

2. Update `docker-compose.yml` port mapping:
   ```yaml
   ports:
     - "3901:3901"
   ```

3. Update `OVE_S3_ENDPOINT` in Vault

## Rollback Plan

If you need to rollback to SeaweedFS:

1. Comment out Garage services in `docker-compose.yml`
2. Uncomment SeaweedFS services (if kept)
3. Update `OVE_S3_ENDPOINT` in Vault back to `http://localhost:8333`
4. Restart services

**Note**: SeaweedFS services have been removed from `docker-compose.yml`. To rollback, you would need to restore them from git history.

## Architecture Comparison

### SeaweedFS (Previous)

```
┌─────────┐
│ master  │ (metadata)
└────┬────┘
     │
┌────▼────┐
│ volume  │ (data)
└────┬────┘
     │
┌────▼────┐     ┌──────┐
│ filer   │────▶│  s3  │ (S3 gateway)
└─────────┘     └──┬───┘
                   │
            ┌──────▼──────┐
            │ nginx proxy │ (CORS workaround)
            └─────────────┘
```

### Garage (Current)

```
┌──────────┐
│  garage  │ (all-in-one: metadata + data + S3 API)
└────┬─────┘
     │
┌────▼─────┐
│ garage-  │ (one-time init)
│  init    │
└──────────┘
```

## Performance Notes

- Garage is optimized for distributed storage but works well in single-node setups
- CORS is handled natively, eliminating proxy overhead
- Presigned URLs work without Host header issues

## Additional Resources

- [Garage Documentation](https://garagehq.deuxfleurs.fr/)
- [Garage GitHub](https://github.com/deuxfleurs/garage)
- [S3Adapter Source](../packages/ove-storage/src/adapters/s3.ts)

## Support

For issues or questions:
1. Check Garage logs: `docker compose logs garage`
2. Check initialization logs: `docker compose logs garage-init`
3. Verify Vault configuration: `docker compose exec vault vault kv list kv/ove/config/public`

