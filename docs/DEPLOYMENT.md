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

Set:
- `C2PA_KEY_PASSWORD` - For encrypted key file
- `VAULT_ADDR` & `VAULT_TOKEN` - For Vault (optional)
- `SSL_COM_API_KEY` - For certificate provisioning

### 3. Deploy

```bash
# Basic deployment (no Vault, no TLS)
docker compose up -d

# With Vault
docker compose --profile vault up -d

# With TLS (Caddy)
docker compose --profile tls up -d

# Full production (Vault + TLS)
docker compose --profile vault --profile tls up -d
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

### Option 1: Minimal (Encrypted File)

**Best for**: Single server, development, testing

```bash
# Use encrypted key file
C2PA_KEY_PASSWORD=your-password docker compose up -d
```

**Security**:
- ✅ Keys encrypted at rest (AES-256-GCM)
- ✅ Meets Level 1 O.2 requirement
- ⚠️ Password in environment

### Option 2: Production (Vault)

**Best for**: Multi-server, high security, production

```bash
# Start with Vault
docker compose --profile vault up -d

# Store keys in Vault
vault kv put kv/ove/config/C2PA_PRIVATE_KEY_prod value="$(cat private_key.pem)"
vault kv put kv/ove/config/C2PA_CERTIFICATE_prod value="$(cat certificate.pem)"

# Start server
VAULT_TOKEN=your-token VAULT_KEY_ID=prod docker compose up -d
```

**Security**:
- ✅ Keys in Vault (encrypted + access controlled)
- ✅ Audit logging
- ✅ Key versioning
- ✅ Exceeds Level 1 requirements

### Option 3: Production + TLS

**Best for**: Public-facing, production deployment

```bash
# Update Caddyfile with your domain
nano Caddyfile

# Start with TLS
docker compose --profile vault --profile tls up -d
```

**Security**:
- ✅ TLS 1.3 (O.5 requirement)
- ✅ Automatic certificate management (Let's Encrypt)
- ✅ Security headers
- ✅ HTTPS enforcement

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
# Build and start
docker compose --profile tls up -d --build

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

# View Caddy logs (if using TLS profile)
docker compose --profile tls logs caddy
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









