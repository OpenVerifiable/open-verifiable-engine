# Caddy HTTPS Deployment Guide

Complete guide for deploying C2PA server with automatic HTTPS using Caddy.

## Quick Start

### 1. On OVHcloud Server

```bash
cd /opt/open-verifiable-engine

# Download the production docker-compose file
curl -o docker-compose.yml https://raw.githubusercontent.com/openverifiable/open-verifiable-engine/main/docker-compose.production.yml

# Or create it manually (see below)

# Create .env file
cat > .env << 'EOF'
# Your domain name
DOMAIN=c2pa.yourdomain.com
CADDY_EMAIL=admin@yourdomain.com

# Key storage (optional, for Level 1 compliance)
# C2PA_KEY_PASSWORD=your-password
EOF

# Start with Caddy
docker compose up -d

# Check logs
docker compose logs -f
```

### 2. Point Your Domain

Add DNS A record:
```
c2pa.yourdomain.com  →  your-ovhcloud-ip
```

Wait 2-5 minutes for DNS propagation.

### 3. Test HTTPS

```bash
curl https://c2pa.yourdomain.com/health
```

Caddy automatically provisions SSL certificates from Let's Encrypt!

## Manual docker-compose.yml for Production

If you want to create it manually:

```yaml
version: '3.8'

services:
  # C2PA Server
  c2pa-server:
    image: ${DOCKER_IMAGE:-originvault/open-verifiable-engine:latest}
    container_name: ove-c2pa-server
    restart: unless-stopped
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HOST=0.0.0.0
    expose:
      - "3000"
    healthcheck:
      test: ["CMD", "sh", "-c", "curl -f http://localhost:3000/health"]
      interval: 30s
      timeout: 3s
      retries: 3
      start_period: 10s
    networks:
      - c2pa-network

  # Caddy - Automatic HTTPS
  caddy:
    image: caddy:latest
    container_name: ove-caddy
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    environment:
      - DOMAIN=${DOMAIN:-c2pa.example.com}
      - EMAIL=${CADDY_EMAIL:-admin@example.com}
    volumes:
      - caddy_data:/data
      - caddy_config:/config
    command: |
      sh -c "cat > /etc/caddy/Caddyfile << 'EOF'
      
      $${DOMAIN} {
        tls $${EMAIL}
        reverse_proxy c2pa-server:3000
        
        log {
          output stdout
          format console
        }
        
        header {
          Access-Control-Allow-Origin *
          Access-Control-Allow-Methods "GET, POST, OPTIONS"
          Access-Control-Allow-Headers "Content-Type"
        }
      }
      
      EOF
      caddy run --config /etc/caddy/Caddyfile --adapter caddyfile"
    depends_on:
      - c2pa-server
    networks:
      - c2pa-network

volumes:
  caddy_data:
  caddy_config:

networks:
  c2pa-network:
    name: ove-c2pa-network
```

## Configuration Options

### Basic Setup (HTTP only for testing)

```bash
docker compose up -d c2pa-server
```

Access at: `http://your-ip:3000`

### With Caddy (HTTPS enabled)

```bash
# Set your domain
echo "DOMAIN=c2pa.yourdomain.com" > .env
echo "CADDY_EMAIL=admin@yourdomain.com" >> .env

# Start both services
docker compose up -d
```

Access at: `https://c2pa.yourdomain.com`

### With Vault + Caddy

```bash
# Set environment
cat > .env << 'EOF'
DOMAIN=c2pa.yourdomain.com
CADDY_EMAIL=admin@yourdomain.com
VAULT_TOKEN=your-vault-token
EOF

# Start all services
docker compose --profile vault up -d
```

## Testing

### From the server:

```bash
# Health check
curl http://localhost:3000/health

# Or via Caddy
curl https://c2pa.yourdomain.com/health
```

### From your local machine:

```bash
# Sign an image
curl -X POST https://c2pa.yourdomain.com/v1/sign \
  -F "file=@image.png" \
  -o signed.png

# Validate
curl -X POST https://c2pa.yourdomain.com/v1/validate \
  -F "file=@signed.png" | jq .
```

## Caddy Features

The setup includes:

- ✅ **Automatic HTTPS** - Let's Encrypt certificates
- ✅ **Auto-renewal** - Certificates renewed automatically
- ✅ **HTTP/3 support** - Modern protocol
- ✅ **CORS headers** - API accessible from web apps
- ✅ **Access logging** - Monitor requests
- ✅ **TLS 1.3** - Latest security

## Troubleshooting

### Caddy won't start

```bash
# Check logs
docker compose logs caddy

# Common issue: DNS not propagated yet
# Wait 5 minutes and restart
docker compose restart caddy
```

### Certificate provisioning fails

```bash
# Check if port 80 and 443 are accessible
curl http://your-ovhcloud-ip

# Allow ports in firewall
ufw allow 80/tcp
ufw allow 443/tcp
ufw reload
```

### Domain not resolving

```bash
# Check DNS
dig c2pa.yourdomain.com

# Test locally first
DOMAIN=localhost docker compose up -d
curl http://localhost/health
```

## Monitoring

```bash
# View all logs
docker compose logs -f

# Just Caddy logs
docker compose logs -f caddy

# Just C2PA logs
docker compose logs -f c2pa-server

# Check certificate status
docker compose exec caddy caddy list-certificates
```

## Updates

```bash
cd /opt/open-verifiable-engine

# Pull latest images
docker compose pull

# Restart with new images
docker compose up -d

# Caddy will automatically maintain certificates during updates
```

## Security Notes

1. **Firewall**: Only ports 80, 443 need to be open (not 3000)
2. **Certificates**: Automatically managed by Caddy
3. **HTTPS**: Forced automatically by Caddy
4. **Rate limiting**: Can be enabled in Caddyfile
5. **Key storage**: Use encrypted keys or Vault for production

## Quick Commands

```bash
# Start everything
docker compose up -d

# Start with Caddy
docker compose --profile caddy up -d

# Start with Vault too
docker compose --profile caddy --profile vault up -d

# Stop everything
docker compose down

# View status
docker compose ps

# Update
docker compose pull && docker compose up -d
```

## What Domain to Use?

### If you have a domain:
```bash
DOMAIN=c2pa.yourdomain.com docker compose up -d
```

### If you don't have a domain:
Use the direct IP for testing:
```bash
docker compose up -d c2pa-server
# Access at: http://your-ip:3000
```

Later, get a domain and add Caddy for HTTPS.



