# C2PA Minimal Server - Deployment Guide

This guide covers deploying the C2PA Generator Product to production.

---

## Quick Deploy (Docker)

### 1. Prerequisites

- Docker & Docker Compose
- SSL.com certificate (or provision one)
- Environment variables configured

### 2. Configuration

```bash
# Copy environment template
cp env.example .env

# Edit configuration
nano .env
```

Set (see `env.example`):
- **Recommended:** `VAULT_ADDR`, `VAULT_TOKEN`, `VAULT_KEY_ID` (signing keys in Vault — no plaintext private key in the image)
- **Alternative:** `C2PA_KEY_PASSWORD` (encrypted key file mode)
- `SSL_COM_API_KEY` — For certificate provisioning / rotation (c2patool or SSL.com API)

### 3. Deploy

Vault starts **automatically** with the stack (persistent file storage — not `server -dev`).

**First-time production (avoid engine crash-loop before Vault has a token):**

```bash
docker compose -f docker-compose.production.yml up -d vault
bash deploy/vault-init.sh   # needs jq + repo examples/*.pem on host
# Add VAULT_TOKEN (and VAULT_KEY_ID=test-cert) from vault-keys/credentials.json to .env
docker compose -f docker-compose.production.yml up -d
```

**Development (from repo; builds engine, starts Vault + engine):**

```bash
docker compose up -d vault
bash deploy/vault-init.sh
# Add VAULT_TOKEN + VAULT_KEY_ID to .env, then:
docker compose up -d --force-recreate c2pa-server
```

**Local dev without Vault** (plaintext PEM): leave `VAULT_TOKEN` empty, keep `NODE_ENV=development`, and ensure `./examples` includes `private_key.pk8.pem` (not shipped in the engine image — mount only in dev compose).

**TLS (Caddy)** — optional profile on the dev compose file:

```bash
docker compose --profile caddy up -d
```

### 4. Verify

```bash
# Check health
curl http://localhost:3000/health

# Test signing
curl -F "file=@test-image.png" http://localhost:3000/v1/sign -o signed.png

# Verify signature
curl -F "file=@signed.png" http://localhost:3000/v1/validate
```

---

## Deployment Options

### Option 1: HashiCorp Vault (recommended)

**Best for**: Production and conformance-aligned deployments (signing keys not stored as plaintext in the engine image).

1. Start the stack (`docker compose up -d` or `docker compose -f docker-compose.production.yml up -d`).
2. Run **`bash deploy/vault-init.sh`** once (requires `jq`, `examples/certificate.pem`, `examples/private_key.pk8.pem` on the host for the **test** seed).
3. Set **`VAULT_TOKEN`** (root token from `vault-keys/credentials.json`) and **`VAULT_KEY_ID=test-cert`** (or your chosen id) in `.env`, then recreate the engine container.

Secrets are stored at KV v2 paths:

- `kv/data/ove/config/C2PA_PRIVATE_KEY_<VAULT_KEY_ID>` — `value` = PEM private key  
- `kv/data/ove/config/C2PA_CERTIFICATE_<VAULT_KEY_ID>` — `value` = PEM certificate  

Example manual put (production cert from SSL.com):

```bash
docker exec -e VAULT_TOKEN="$VAULT_TOKEN" ove-vault vault kv put \
  kv/ove/config/C2PA_PRIVATE_KEY_ssl-prod-v1 value=@private.pem
docker exec -e VAULT_TOKEN="$VAULT_TOKEN" ove-vault vault kv put \
  kv/ove/config/C2PA_CERTIFICATE_ssl-prod-v1 value=@certificate.pem
# Then set VAULT_KEY_ID=ssl-prod-v1 and restart c2pa-server
```

**After host reboot**, Vault may be **sealed**. Unseal with the key in `vault-keys/credentials.json` (or your offline backup):

```bash
docker exec ove-vault vault operator unseal "<unseal-key-from-credentials-json>"
```

For long-term production, plan **auto-unseal** or runbook unseal; do not commit unseal keys to git.

**Security**:
- Keys at rest in Vault; optional AppRole / limited tokens (see `packages/ove-hashicorp-vault`)

**First-time keys in Vault:** `VAULT_KEY_ID` selects KV entries `C2PA_PRIVATE_KEY_<id>` and `C2PA_CERTIFICATE_<id>`. If they are missing, the engine fails unless you load them manually (`vault kv put`, CLI) or enable opt-in bootstrap:

| Variable | Effect |
|----------|--------|
| `OVE_VAULT_BOOTSTRAP_FROM_EXAMPLES=1` | If the private key is missing, copy `examples/private_key.pk8.pem` and `examples/certificate.pem` into Vault (dev/smoke; cert may be expired). |
| `OVE_VAULT_AUTO_PROVISION=1` | If the private key is missing, request a cert from `api.c2patool.io` and store it. Uses `SSL_COM_API_KEY` when set; otherwise the shared SSL.com conformance test API key (not for production). Requires outbound HTTPS and a Vault token with write access to `kv/ove/config/*`. |

Bootstrap runs only when the private key is absent; existing keys are never overwritten.

#### C2PA signing certificate renewal (SSL.com)

The API does not renew the C2PA code-signing certificate automatically. Use the CLI on a host that can reach SSL.com (and Vault if applicable).

- **Check only (Vault):** `pnpm exec tsx packages/ove-cli/bin/ove.ts renew-cert --vault --dry-run --days 30`
- **Renew:** add `--yes` (or `OVE_RENEW_CERT_YES=1`), then set `VAULT_KEY_ID` to the new id printed and restart the service.
- **File-based keys:** `ove renew-cert --file --yes` with `SSL_COM_API_KEY` and `C2PA_KEY_PASSWORD`.

### Option 2: Encrypted key file (no Vault)

**Best for**: Single host, no Vault operator

```bash
C2PA_KEY_PASSWORD=your-password docker compose up -d
```

Uses `examples/private_key.encrypted.json` + `examples/certificate.pem` (bundled public cert; encrypted blob matches password).

### Option 3: HTTPS edge (Caddy + Let’s Encrypt)

Use **`docker-compose.production.yml`** (inline Caddy + ACME) or **`docker compose --profile caddy`** with the dev compose file. Set `DOMAIN` / email env vars as documented in the compose files.

**Security**:
- TLS at the edge (Let's Encrypt)
- Vault remains HTTP on the internal Docker network only

---

## OVHcloud Deployment

### 1. Provision VM

```bash
# Create VM (via OVHcloud console or API)
# - Instance: s1-4 (4 vCPU, 4GB RAM)
# - Region: GRA11 (or your preferred)
# - OS: Ubuntu 22.04
```

### 2. Install Dependencies

```bash
ssh ubuntu@your-vm-ip

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo apt-get update
sudo apt-get install docker-compose-plugin

# Clone repository
git clone https://github.com/OpenVerifiable/open-verifiable-engine.git
cd open-verifiable-engine
git checkout c2pa-minimal
```

### 3. Configure

```bash
# Copy environment
cp env.example .env
nano .env

# Set C2PA_KEY_PASSWORD and other vars
```

### 4. Deploy

```bash
# Build and start (add --profile caddy for Caddy in dev compose)
docker compose up -d --build

# Check logs
docker compose logs -f c2pa-server

# Verify
curl https://your-domain.com/health
```

---

## Security Checklist

### Pre-Deployment

- [ ] Certificate obtained from SSL.com (C2PA Trust List CA)
- [ ] Private key encrypted (examples/private_key.encrypted.json)
- [ ] C2PA_KEY_PASSWORD set (strong, random)
- [ ] Vault configured (if using)
- [ ] Firewall configured (allow 443, block 3000)
- [ ] Domain DNS configured (for Caddy)

### Post-Deployment

- [ ] Health endpoint responding
- [ ] Test signing with real image
- [ ] Verify signature with c2patool or Adobe Verify
- [ ] Check Vault audit logs (if using)
- [ ] Monitor resource usage
- [ ] Set up monitoring/alerts

---

## Monitoring

### Health Checks

```bash
# Health endpoint
curl http://localhost:3000/health

# Docker health status
docker compose ps
```

### Logs

```bash
# View all logs
docker compose logs

# Follow C2PA server logs
docker compose logs -f c2pa-server

# View Caddy logs (if using Caddy profile)
docker compose --profile caddy logs caddy
```

### Metrics

Monitor:
- CPU usage
- Memory usage
- Request rate
- Error rate
- Certificate expiry (30 days warning)

---

## Troubleshooting

### "Cannot decrypt key"

**Cause**: Wrong C2PA_KEY_PASSWORD  
**Fix**: Verify password matches what was used to encrypt the key

### "Vault connection failed"

**Cause**: Vault not running or wrong token  
**Fix**: Check VAULT_ADDR and VAULT_TOKEN

### "Certificate not found"

**Cause**: Certificate not in Vault or wrong path  
**Fix**: Verify keys are stored in Vault at correct paths

### "Port already in use"

**Cause**: Another service on port 3000  
**Fix**: Change PORT environment variable or stop conflicting service

---

## Scaling

### Horizontal Scaling

1. Use Vault for shared key storage
2. Deploy multiple C2PA server instances
3. Use load balancer (Caddy, nginx, cloud LB)
4. Share certificate via Vault

### Vertical Scaling

- Increase container resources in docker-compose.yml
- Monitor and adjust based on load

---

## Maintenance

### Certificate Rotation

C2PA **signing** certificates are not renewed automatically by the Fastify process (unlike HTTPS/TLS at the edge). Use scheduled rotation: check expiry against Vault (`pnpm run ove rotate-keys -- --check --vault-cert`), then `ove rotate-keys --vault` or `pnpm exec tsx scripts/c2pa-scheduled-rotation.ts --apply --yes`, then update `VAULT_KEY_ID` and restart. See [KEY_ROTATION_USAGE.md](./KEY_ROTATION_USAGE.md) and `.github/workflows/c2pa-cert-rotation-scheduled.yml.example`.

```bash
# Example: manual rotation flow (after backup)
# npm run ove rotate-keys -- --vault --yes
# echo VAULT_KEY_ID=c2pa-cert-v2 >> .env
docker compose restart c2pa-server
```

### Updates

```bash
# Pull latest code
git pull origin c2pa-minimal

# Rebuild and restart
docker compose down
docker compose up -d --build
```

---

## Production Checklist

- [ ] Domain configured with DNS
- [ ] TLS certificate (Let's Encrypt via Caddy)
- [ ] Vault deployed and secured
- [ ] Keys stored in Vault (not files)
- [ ] Firewall configured
- [ ] Monitoring set up
- [ ] Backup strategy for Vault
- [ ] Certificate rotation plan
- [ ] Incident response plan

---

*Deployment guide for C2PA Level 1 Generator Product*  
*Meets all O.5 and O.6 requirements for Backend Implementation Class*









