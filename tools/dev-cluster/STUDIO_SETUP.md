# Building Studio Docker Image

If the `originvault/cheqd-studio:latest` image doesn't exist on your system, you have two options:

## Option 1: Use Official Cheqd Image (Recommended for Dev)

```bash
# Edit docker-compose.yml to use official image:
studio:
  image: ghcr.io/cheqd/credential-service:latest
  # ... rest of config
```

## Option 2: Build from Local Source

```bash
# From the repository root
cd ../../../OriginVault/cheqd-studio

# Build the image
docker build -t originvault/cheqd-studio:latest -f docker/Dockerfile .

# This takes 5-10 minutes on first build
# Then run pnpm cluster:up
```

## Option 3: Skip Studio (Use LocalSigner Only)

For development without Studio:

```bash
# Comment out the studio service in docker-compose.yml
# Don't set CHEQD_STUDIO_URL env var
# Engine will use LocalSigner with ephemeral Ed25519 keys
```

---

## Verifying Studio is Working

Once Studio is running:

```bash
# Check health
curl http://localhost:3003/swagger/json | jq '.info'

# Or check if container is up
docker ps | grep studio
```

---

## Auto-Detection

The engine automatically detects Studio when running in the dev cluster:
- ✅ No configuration needed if Studio is running on `http://localhost:3003`
- ✅ Engine will auto-connect on startup
- ✅ Falls back to LocalSigner if Studio is not available

You can still override with `CHEQD_STUDIO_URL` if needed.

## Using Studio vs LocalSigner

### LocalSigner (Development)
- ✅ No external dependencies
- ✅ Fast startup
- ⚠️ Ephemeral keys (not persistent)
- ⚠️ Not suitable for testnet/mainnet

### StudioSigner (Production)
- ✅ Persistent DIDs
- ✅ Cheqd testnet/mainnet support
- ✅ Professional key management
- ⏱️ Requires Studio to be running

### Manual Configuration (Optional)

If you need to override auto-detection, set in `.env`:
```bash
# Leave empty for LocalSigner (disable Studio)
CHEQD_STUDIO_URL=

# Or point to custom Studio URL
CHEQD_STUDIO_URL=http://localhost:3003
```


