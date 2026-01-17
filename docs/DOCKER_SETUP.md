# Docker Setup Guide

## Quick Start

### Option 1: Using the start script (Recommended)

```bash
./start.sh
```

The script automatically:
- Creates `.env` from `.env.example` if needed
- Detects which mode to run in (Vault, encrypted keys, or development)
- Checks if ports are available
- Starts the containers
- Verifies health

### Option 2: Manual Docker Compose

```bash
# Development mode (plaintext keys - NOT Level 1 compliant)
docker compose up -d

# With encrypted keys (Level 1 compliant)
C2PA_KEY_PASSWORD='change-this-password' docker compose up -d

# With custom port
PORT=3010 docker compose up -d

# With Vault (Level 1 compliant)
VAULT_TOKEN='your-token' docker compose up -d
```

## Environment Variables

Create a `.env` file (copy from `.env.example`):

```bash
# Server Configuration
PORT=3010
NODE_ENV=development

# Leave empty for development mode with plaintext keys
C2PA_KEY_PASSWORD=
VAULT_TOKEN=

# OR set for encrypted keys (Level 1 compliant)
# C2PA_KEY_PASSWORD=change-this-password

# OR set for Vault (Level 1+ compliant)
# VAULT_ADDR=http://vault:8200
# VAULT_TOKEN=your-vault-dev-token
# VAULT_KEY_ID=example-cert
```

## Key Storage Modes

The server automatically selects the best available option:

### 1. 🔒 Vault (Level 1+ Compliant) - Production
**Priority:** Highest  
**Requirements:** `VAULT_TOKEN` set  
**Compliance:** ✅ Level 1 compliant

```bash
VAULT_TOKEN='hvs.xxxx' docker compose up -d
```

### 2. 🔐 Encrypted Key File (Level 1 Compliant)
**Priority:** Medium  
**Requirements:** `C2PA_KEY_PASSWORD` set  
**Compliance:** ✅ Level 1 compliant

```bash
C2PA_KEY_PASSWORD='your-password' docker compose up -d
```

### 3. 🔓 Plaintext Keys (Development Only)
**Priority:** Fallback  
**Requirements:** None (default)  
**Compliance:** ❌ NOT Level 1 compliant

```bash
docker compose up -d
```

## Automated Token Generation

For development with Vault, you can generate a dev token:

```bash
# Start Vault in dev mode
docker compose --profile vault up -d vault

# Get the root token (printed in logs)
docker compose logs vault | grep "Root Token"

# Export it
export VAULT_TOKEN="hvs.xxxxxxxxxxxx"

# Start the C2PA server
docker compose up -d c2pa-server
```

## Common Issues

### Port Already in Use

**Error:**
```
Bind for 0.0.0.0:3000 failed: port is already allocated
```

**Solution:**
```bash
# Use a different port
PORT=3010 docker compose up -d

# Or stop the conflicting service
lsof -ti:3000 | xargs kill
```

### Missing Vault Token Warning

**Warning:**
```
WARN[0000] The "VAULT_TOKEN" variable is not set. Defaulting to a blank string.
```

**This is normal!** The server will automatically fall back to:
1. Encrypted keys (if `C2PA_KEY_PASSWORD` is set)
2. Plaintext keys (development mode)

No action needed unless you specifically want to use Vault.

### Missing Encrypted Key Password

**Warning:**
```
WARN[0000] The "C2PA_KEY_PASSWORD" variable is not set. Defaulting to a blank string.
```

**This is normal!** The server will automatically fall back to plaintext keys (development mode).

To use encrypted keys:
```bash
C2PA_KEY_PASSWORD='change-this-password' docker compose up -d
```

## Checking Status

```bash
# View logs
docker compose logs -f c2pa-server

# Check health
curl http://localhost:3010/health

# Check running containers
docker compose ps
```

## Stopping

```bash
# Stop all services
docker compose down

# Stop and remove volumes
docker compose down -v
```

## Production Deployment

For production, you should:

1. **Use Vault or encrypted keys** (never plaintext)
2. **Set strong passwords/tokens**
3. **Enable TLS** (use the Caddy profile)
4. **Configure proper secrets management**

```bash
# Production with Vault and TLS
VAULT_TOKEN='prod-token' docker compose --profile vault --profile tls up -d
```

## Profiles

Available profiles:
- `default` - Just C2PA server
- `vault` - Include HashiCorp Vault
- `tls` - Include Caddy for TLS 1.3

```bash
# Start with Vault
docker compose --profile vault up -d

# Start with TLS termination
docker compose --profile tls up -d

# Start with both
docker compose --profile vault --profile tls up -d
```




