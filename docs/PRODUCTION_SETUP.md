# Production Setup Guide

Your C2PA server is running! Here's what to do next.

## Step 1: Verify It's Working

### On the OVHcloud server:

```bash
# Check container status
docker compose ps

# Test health endpoint
curl http://localhost:3000/health

# View logs
docker compose logs c2pa-server
```

**Expected output:**
- Container status: `Up (healthy)`
- Health check: `{"status":"ok",...}`

## Step 2: Test the API

### Sign a test image:

```bash
# Create a simple test image
apt-get install -y imagemagick
convert -size 200x200 xc:blue /tmp/test.png

# Sign it
curl -X POST http://localhost:3000/v1/sign \
  -F "file=@/tmp/test.png" \
  -o /tmp/signed.png

# Validate it
curl -X POST http://localhost:3000/v1/validate \
  -F "file=@/tmp/signed.png" | jq .
```

**Expected:** `"hasManifest": true, "valid": true`

## Step 3: Configure External Access

### Option A: Direct Port Access (Quick Test)

**On OVHcloud server:**
```bash
# Allow port 3000 in firewall
ufw allow 3000/tcp
ufw reload
```

**Test from your local machine:**
```bash
curl http://your-ovhcloud-ip:3000/health
```

### Option B: Set Up HTTPS with Caddy (Recommended)

**1. Install Caddy:**
```bash
apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy
```

**2. Configure Caddy:**
```bash
# Replace 'your-domain.com' with your actual domain
cat > /etc/caddy/Caddyfile << 'EOF'
c2pa.your-domain.com {
    reverse_proxy localhost:3000
}
EOF

# Restart Caddy
systemctl restart caddy
systemctl enable caddy
```

**3. Point your domain to the server:**
- Add an A record in your DNS: `c2pa.your-domain.com` → `your-ovhcloud-ip`

**4. Test HTTPS:**
```bash
curl https://c2pa.your-domain.com/health
```

### Option C: Set Up HTTPS with Nginx

**1. Install Nginx and Certbot:**
```bash
apt-get install -y nginx certbot python3-certbot-nginx
```

**2. Create Nginx config:**
```bash
cat > /etc/nginx/sites-available/c2pa << 'EOF'
server {
    listen 80;
    server_name c2pa.your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 100M;
    }
}
EOF

ln -s /etc/nginx/sites-available/c2pa /etc/nginx/sites-enabled/
nginx -t
systemctl restart nginx
```

**3. Get SSL certificate:**
```bash
certbot --nginx -d c2pa.your-domain.com
```

## Step 4: Configure for Production

### Update to Level 1 Compliant (Encrypted Keys)

**Option 1: Use the bundled encrypted key:**

```bash
cd /opt/open-verifiable-engine
nano .env
```

Add:
```bash
C2PA_KEY_PASSWORD=change-this-password
```

Restart:
```bash
docker compose restart
```

**Option 2: Set up HashiCorp Vault:**

Add Vault service to docker-compose.yml:
```yaml
services:
  vault:
    image: hashicorp/vault:latest
    ports:
      - "8200:8200"
    environment:
      - VAULT_DEV_ROOT_TOKEN_ID=dev-token
    cap_add:
      - IPC_LOCK
    command: server -dev
    
  c2pa-server:
    # ... existing config ...
    environment:
      - VAULT_ADDR=http://vault:8200
      - VAULT_TOKEN=dev-token
      - VAULT_KEY_ID=example-cert
    depends_on:
      - vault
```

## Step 5: Set Up Monitoring

### Enable logging:
```bash
# Already configured in docker-compose.yml
# Logs are automatically saved to ./logs/
```

### View logs:
```bash
cd /opt/open-verifiable-engine

# Real-time
docker compose logs -f

# Search logs
docker compose logs | grep ERROR

# Save logs
docker compose logs > c2pa-logs-$(date +%Y%m%d).log
```

### Set up health monitoring:
```bash
# Create health check script
cat > /usr/local/bin/check-c2pa.sh << 'EOF'
#!/bin/bash
if ! curl -sf http://localhost:3000/health > /dev/null; then
    echo "$(date): C2PA server health check failed" >> /var/log/c2pa-health.log
    systemctl restart open-verifiable-engine
fi
EOF

chmod +x /usr/local/bin/check-c2pa.sh

# Add to crontab (check every 5 minutes)
(crontab -l 2>/dev/null; echo "*/5 * * * * /usr/local/bin/check-c2pa.sh") | crontab -
```

## Step 6: Performance & Security

### Rate Limiting (Optional)

Install nginx for rate limiting:
```bash
# In nginx config, add:
limit_req_zone $binary_remote_addr zone=c2pa:10m rate=10r/s;

location / {
    limit_req zone=c2pa burst=20;
    proxy_pass http://localhost:3000;
}
```

### Backup Configuration

```bash
# Create backup script
cat > /usr/local/bin/backup-c2pa.sh << 'EOF'
#!/bin/bash
BACKUP_DIR=/root/backups
mkdir -p $BACKUP_DIR
tar -czf $BACKUP_DIR/c2pa-backup-$(date +%Y%m%d-%H%M%S).tar.gz \
  /opt/open-verifiable-engine/.env \
  /opt/open-verifiable-engine/docker-compose.yml
EOF

chmod +x /usr/local/bin/backup-c2pa.sh

# Run weekly backups
(crontab -l 2>/dev/null; echo "0 2 * * 0 /usr/local/bin/backup-c2pa.sh") | crontab -
```

## Step 7: Test from External Access

### From your local machine:

```bash
# Health check
curl http://your-ovhcloud-ip:3000/health

# Or with domain (if configured)
curl https://c2pa.your-domain.com/health

# Sign an image
curl -X POST http://your-ovhcloud-ip:3000/v1/sign \
  -F "file=@test.png" \
  -o signed.png

# Validate
curl -X POST http://your-ovhcloud-ip:3000/v1/validate \
  -F "file=@signed.png" | jq .
```

## Step 8: Update Strategy

### To update to newer versions:

```bash
cd /opt/open-verifiable-engine

# Pull latest
docker compose pull

# Restart with new image
docker compose up -d

# Verify
docker compose logs -f
```

## Quick Reference

### Common Commands

```bash
# Navigate to app
cd /opt/open-verifiable-engine

# View status
docker compose ps

# View logs
docker compose logs -f

# Restart
docker compose restart

# Stop
docker compose down

# Start
docker compose up -d

# Update
docker compose pull && docker compose up -d
```

### API Endpoints

```bash
# Health
curl http://localhost:3000/health

# Sign
curl -X POST http://localhost:3000/v1/sign \
  -F "file=@image.png" -o signed.png

# Validate
curl -X POST http://localhost:3000/v1/validate \
  -F "file=@signed.png" | jq .
```

## Next Steps

- [ ] Set up reverse proxy (Caddy or Nginx) for HTTPS
- [ ] Configure production key storage (Vault or encrypted keys)
- [ ] Set up monitoring and alerts
- [ ] Configure automated backups
- [ ] Test from external access
- [ ] Document your deployment
- [ ] Set up CI/CD for updates

## Support

If you encounter issues:
1. Check logs: `docker compose logs c2pa-server`
2. Verify health: `curl http://localhost:3000/health`
3. Check container: `docker compose ps`
4. Restart: `docker compose restart`



