# OVHcloud Server Deployment Guide

Complete guide for deploying Open Verifiable C2PA Engine on a fresh OVHcloud server.

## Prerequisites

- Fresh Ubuntu 22.04 or Debian 12 server on OVHcloud
- Root or sudo access
- SSH access to the server

## Quick Installation

### Automated Installation (Recommended)

```bash
# On your local machine, copy the script to the server
scp deploy-ovhcloud.sh root@your-server-ip:/root/

# SSH into the server
ssh root@your-server-ip

# Run the installation script
chmod +x deploy-ovhcloud.sh
./deploy-ovhcloud.sh
```

The script will:
- ✅ Update system packages
- ✅ Install Docker and Docker Compose
- ✅ Create application directory
- ✅ Set up docker-compose.yml
- ✅ Configure firewall (UFW)
- ✅ Set up fail2ban
- ✅ Create systemd service
- ✅ Pull Docker image

### Manual Installation

If you prefer to install manually:

```bash
# 1. Update system
apt-get update && apt-get upgrade -y

# 2. Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh

# 3. Install Docker Compose plugin
apt-get install -y docker-compose-plugin

# 4. Create application directory
mkdir -p /opt/open-verifiable-engine
cd /opt/open-verifiable-engine

# 5. Create docker-compose.yml (see below)

# 6. Create .env file (see below)

# 7. Pull and start
docker compose pull
docker compose up -d
```

## Configuration

### 1. Edit Environment Variables

```bash
cd /opt/open-verifiable-engine
nano .env
```

**For Production (Level 1 Compliant):**

```bash
# Option 1: HashiCorp Vault (Recommended)
VAULT_ADDR=http://vault:8200
VAULT_TOKEN=your-vault-token
VAULT_KEY_ID=example-cert

# Option 2: Encrypted Keys
C2PA_KEY_PASSWORD=your-secure-password-here
```

**For Development/Testing:**

```bash
# Leave both empty to use example certificates
# (NOT Level 1 compliant)
```

### 2. Configure Certificates

If using encrypted keys, place your certificates in the `examples/` directory:

```bash
cd /opt/open-verifiable-engine
mkdir -p examples

# Copy your certificates
# - examples/certificate.pem
# - examples/private_key.encrypted.json (if using encrypted keys)
# - examples/private_key.pk8.pem (if using plaintext for dev)
```

## Starting the Service

### Using Docker Compose

```bash
cd /opt/open-verifiable-engine
docker compose up -d
```

### Using Systemd

```bash
systemctl start open-verifiable-engine
systemctl status open-verifiable-engine
```

## Verification

### 1. Check Container Status

```bash
docker compose ps
# Should show: Up (healthy)
```

### 2. Test Health Endpoint

```bash
curl http://localhost:3000/health | jq .
```

Expected response:
```json
{
  "status": "ok",
  "service": "ove-c2pa-minimal",
  "version": "1.0.0"
}
```

### 3. Test Signing

```bash
curl -X POST http://localhost:3000/v1/sign \
  -F "file=@test-image.png" \
  -o signed.png
```

## Firewall Configuration

The installation script configures UFW with:
- Port 22 (SSH)
- Port 3000 (C2PA Server)
- Port 80 (HTTP - for reverse proxy)
- Port 443 (HTTPS - for reverse proxy)

To modify:
```bash
ufw status
ufw allow <port>/tcp
ufw reload
```

## Reverse Proxy Setup (Recommended)

### Using Nginx

```bash
# Install Nginx
apt-get install -y nginx certbot python3-certbot-nginx

# Create Nginx config
cat > /etc/nginx/sites-available/c2pa << 'NGINXEOF'
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGINXEOF

# Enable site
ln -s /etc/nginx/sites-available/c2pa /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx

# Get SSL certificate
certbot --nginx -d your-domain.com
```

### Using Caddy

```bash
# Install Caddy
apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy

# Create Caddyfile
cat > /etc/caddy/Caddyfile << 'CADDYEOF'
your-domain.com {
    reverse_proxy localhost:3000
}
CADDYEOF

# Start Caddy
systemctl enable caddy
systemctl start caddy
```

## Monitoring

### View Logs

```bash
# Real-time logs
docker compose logs -f

# Last 100 lines
docker compose logs --tail 100

# Specific service
docker compose logs c2pa-server
```

### Check Resource Usage

```bash
docker stats
```

### Health Monitoring

Set up monitoring to check `/health` endpoint:

```bash
# Simple health check script
cat > /usr/local/bin/check-c2pa-health.sh << 'HEALTHEOF'
#!/bin/bash
curl -f http://localhost:3000/health || exit 1
HEALTHEOF

chmod +x /usr/local/bin/check-c2pa-health.sh

# Add to crontab (check every 5 minutes)
(crontab -l 2>/dev/null; echo "*/5 * * * * /usr/local/bin/check-c2pa-health.sh") | crontab -
```

## Updates

### Update Docker Image

```bash
cd /opt/open-verifiable-engine
docker compose pull
docker compose up -d
```

### Update System

```bash
apt-get update && apt-get upgrade -y
```

## Backup

### Backup Configuration

```bash
# Backup configuration
tar -czf c2pa-backup-$(date +%Y%m%d).tar.gz \
  /opt/open-verifiable-engine/.env \
  /opt/open-verifiable-engine/examples \
  /opt/open-verifiable-engine/docker-compose.yml
```

## Troubleshooting

### Container Won't Start

```bash
# Check logs
docker compose logs

# Check if port is in use
lsof -i :3000

# Restart Docker
systemctl restart docker
docker compose up -d
```

### Health Check Failing

```bash
# Check from inside container
docker compose exec c2pa-server curl http://localhost:3000/health

# Check environment variables
docker compose exec c2pa-server env | grep -E 'PORT|VAULT|C2PA'
```

### Permission Issues

```bash
# Fix permissions
chown -R root:root /opt/open-verifiable-engine
chmod 600 /opt/open-verifiable-engine/.env
```

## Security Checklist

- [ ] Configure key storage (Vault or encrypted keys)
- [ ] Set up TLS/HTTPS with reverse proxy
- [ ] Configure firewall (UFW)
- [ ] Enable fail2ban
- [ ] Use strong passwords/tokens
- [ ] Regularly update system and Docker images
- [ ] Monitor logs for suspicious activity
- [ ] Set up automated backups
- [ ] Configure rate limiting (if needed)
- [ ] Review and restrict network access

## Support

- **GitHub**: https://github.com/openverifiable/open-verifiable-engine
- **Docker Hub**: https://hub.docker.com/r/originvault/open-verifiable-engine
- **Documentation**: See `/opt/open-verifiable-engine/` directory

## Quick Reference

```bash
# Start
cd /opt/open-verifiable-engine && docker compose up -d

# Stop
docker compose down

# Restart
docker compose restart

# View logs
docker compose logs -f

# Update
docker compose pull && docker compose up -d

# Status
docker compose ps
curl http://localhost:3000/health
```


