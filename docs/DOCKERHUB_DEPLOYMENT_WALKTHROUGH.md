# Docker Hub Deployment Walkthrough
## Step-by-Step Guide for Fresh OVHcloud Server

This guide walks you through deploying the Open Verifiable C2PA Engine on a fresh OVHcloud server by pulling from Docker Hub.

---

## Prerequisites

- Fresh Ubuntu 22.04 or Debian 12 server on OVHcloud
- SSH access to the server
- Root or sudo access

---

## Step 1: Connect to Your Server

```bash
# From your local machine
ssh root@your-ovhcloud-ip-address

# Or if using a user account
ssh your-username@your-ovhcloud-ip-address
```

**Example:**
```bash
ssh root@51.38.123.45
```

---

## Step 2: Update the System

```bash
# Update package list
apt-get update

# Upgrade existing packages
apt-get upgrade -y
```

**What this does:** Ensures your server has the latest security patches and updates.

---

## Step 3: Install Docker

```bash
# Install required packages
apt-get install -y \
    ca-certificates \
    curl \
    gnupg \
    lsb-release

# Add Docker's official GPG key
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg

# Set up Docker repository
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Start and enable Docker
systemctl start docker
systemctl enable docker

# Verify Docker is running
docker --version
```

**Expected output:**
```
Docker version 24.x.x, build xxxxx
```

**What this does:** Installs Docker Engine and Docker Compose plugin, which we'll use to run the container.

---

## Step 4: Verify Docker Compose

```bash
# Check Docker Compose is installed
docker compose version
```

**Expected output:**
```
Docker Compose version v2.x.x
```

---

## Step 5: Create Application Directory

```bash
# Create directory for the application
mkdir -p /opt/open-verifiable-engine
cd /opt/open-verifiable-engine
```

**What this does:** Creates a dedicated directory for the C2PA server configuration and data.

---

## Step 6: Create Docker Compose File

```bash
# Create docker-compose.yml
cat > docker-compose.yml << 'EOF'
version: '3.8'

services:
  c2pa-server:
    image: originvault/open-verifiable-engine:latest
    container_name: ove-c2pa-server
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HOST=0.0.0.0
      # Key storage - configure one of the following:
      # Option 1: Vault (recommended for production)
      # - VAULT_ADDR=http://vault:8200
      # - VAULT_TOKEN=${VAULT_TOKEN}
      # - VAULT_KEY_ID=${VAULT_KEY_ID:-example-cert}
      # Option 2: Encrypted keys
      # - C2PA_KEY_PASSWORD=${C2PA_KEY_PASSWORD}
    volumes:
      - ./examples:/app/examples:ro
      - ./logs:/app/logs
    healthcheck:
      test: ["CMD", "sh", "-c", "curl -f http://localhost:$$PORT/health"]
      interval: 30s
      timeout: 3s
      retries: 3
      start_period: 10s
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"

networks:
  default:
    name: ove-c2pa-network
EOF
```

**What this does:** Creates the Docker Compose configuration file that defines how to run the container.

---

## Step 7: Create Environment File

```bash
# Create .env file for configuration
cat > .env << 'EOF'
# Open Verifiable C2PA Engine Configuration

# Server Configuration
PORT=3000
NODE_ENV=production

# Key Storage - Configure ONE of the following:

# Option 1: HashiCorp Vault (Level 1 compliant - Recommended for production)
# VAULT_ADDR=http://vault:8200
# VAULT_TOKEN=your-vault-token-here
# VAULT_KEY_ID=example-cert

# Option 2: Encrypted Key File (Level 1 compliant)
# C2PA_KEY_PASSWORD=your-secure-password-here

# Option 3: Development Mode (NOT Level 1 compliant - for testing only)
# Leave both empty to use development mode with example certificates
EOF
```

**What this does:** Creates environment variables file. For now, we'll use development mode (no configuration needed).

---

## Step 8: Create Required Directories

```bash
# Create directories for certificates and logs
mkdir -p examples logs
```

**What this does:** Creates directories that will be mounted into the container.

---

## Step 9: Pull the Docker Image

```bash
# Pull the latest image from Docker Hub
docker pull originvault/open-verifiable-engine:latest
```

**Expected output:**
```
latest: Pulling from originvault/open-verifiable-engine
...
Status: Downloaded newer image for originvault/open-verifiable-engine:latest
docker.io/originvault/open-verifiable-engine:latest
```

**What this does:** Downloads the C2PA server image from Docker Hub to your server.

---

## Step 10: Start the Container

```bash
# Start the container using Docker Compose
docker compose up -d
```

**Expected output:**
```
[+] Running 2/2
 ✔ Network ove-c2pa-network    Created
 ✔ Container ove-c2pa-server    Started
```

**What this does:** Starts the C2PA server container in detached mode (runs in background).

---

## Step 11: Verify It's Running

```bash
# Check container status
docker compose ps
```

**Expected output:**
```
NAME              IMAGE                                      STATUS
ove-c2pa-server   originvault/open-verifiable-engine:latest   Up X seconds (healthy)
```

**Check logs:**
```bash
# View logs
docker compose logs

# Follow logs in real-time
docker compose logs -f
```

**What this does:** Verifies the container started successfully and shows its status.

---

## Step 12: Test the Health Endpoint

```bash
# Test the health endpoint
curl http://localhost:3000/health
```

**Expected output:**
```json
{
  "status": "ok",
  "service": "ove-c2pa-minimal",
  "version": "1.0.0",
  "c2pa": {
    "library": "@contentauth/c2pa-node",
    "version": "0.5.0"
  }
}
```

**Pretty print with jq (if installed):**
```bash
curl -s http://localhost:3000/health | jq .
```

**What this does:** Tests that the server is responding correctly.

---

## Step 13: Test Signing an Image

```bash
# First, let's create a simple test image (if ImageMagick is available)
# Or download a test image
curl -o /tmp/test-image.png https://via.placeholder.com/200x200.png

# Sign the image
curl -X POST http://localhost:3000/v1/sign \
  -F "file=@/tmp/test-image.png" \
  -o /tmp/signed-image.png

# Check the signed file was created
ls -lh /tmp/signed-image.png
```

**Expected output:**
```
-rw-r--r-- 1 root root 2.2M ... /tmp/signed-image.png
```

**What this does:** Tests the signing endpoint by signing a test image.

---

## Step 14: Test Validation

```bash
# Validate the signed image
curl -X POST http://localhost:3000/v1/validate \
  -F "file=@/tmp/signed-image.png" | jq .
```

**Expected output:**
```json
{
  "hasManifest": true,
  "valid": true,
  "signer": {
    "organization": "SSL.com",
    "commonName": "..."
  },
  "summary": {
    "signer": "SSL.com",
    "claims": [...],
    "history": [...]
  }
}
```

**What this does:** Verifies that the signed image contains a valid C2PA manifest.

---

## Step 15: Configure Firewall (Optional but Recommended)

```bash
# Install UFW if not already installed
apt-get install -y ufw

# Allow SSH (important - do this first!)
ufw allow 22/tcp

# Allow C2PA server port
ufw allow 3000/tcp

# Allow HTTP/HTTPS (if setting up reverse proxy)
ufw allow 80/tcp
ufw allow 443/tcp

# Enable firewall
ufw --force enable

# Check status
ufw status
```

**What this does:** Configures the firewall to only allow necessary ports.

---

## Step 16: Access from Outside (Configure Firewall)

If you want to access the server from outside, you need to:

1. **Allow port in OVHcloud firewall** (in OVHcloud control panel)
2. **Allow port in server firewall** (already done above)

Then test from your local machine:
```bash
# From your local machine
curl http://your-ovhcloud-ip:3000/health
```

---

## Step 17: Set Up Auto-Restart (Optional)

```bash
# Create a systemd service for automatic startup
cat > /etc/systemd/system/open-verifiable-engine.service << 'EOF'
[Unit]
Description=Open Verifiable C2PA Engine
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/open-verifiable-engine
ExecStart=/usr/bin/docker compose up -d
ExecStop=/usr/bin/docker compose down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
EOF

# Enable the service
systemctl daemon-reload
systemctl enable open-verifiable-engine.service

# Test it
systemctl start open-verifiable-engine
systemctl status open-verifiable-engine
```

**What this does:** Ensures the container starts automatically on server reboot.

---

## Common Commands Reference

```bash
# Navigate to application directory
cd /opt/open-verifiable-engine

# View logs
docker compose logs -f

# Restart container
docker compose restart

# Stop container
docker compose down

# Start container
docker compose up -d

# Update to latest version
docker compose pull
docker compose up -d

# Check status
docker compose ps

# View resource usage
docker stats
```

---

## Troubleshooting

### Container won't start
```bash
# Check logs
docker compose logs

# Check if port is in use
lsof -i :3000

# Restart Docker
systemctl restart docker
docker compose up -d
```

### Can't access from outside
```bash
# Check firewall
ufw status

# Check if container is listening
docker compose exec c2pa-server netstat -tlnp

# Test from inside container
docker compose exec c2pa-server curl http://localhost:3000/health
```

### Health check failing
```bash
# Check environment variables
docker compose exec c2pa-server env | grep -E 'PORT|VAULT|C2PA'

# Check logs for errors
docker compose logs c2pa-server | tail -50
```

---

## Next Steps

1. **Configure Production Keys:**
   - Edit `/opt/open-verifiable-engine/.env`
   - Set up Vault or encrypted keys (see configuration section)

2. **Set Up Reverse Proxy:**
   - Install Nginx or Caddy
   - Configure SSL/TLS
   - Point to `localhost:3000`

3. **Set Up Monitoring:**
   - Configure log rotation
   - Set up health checks
   - Monitor resource usage

4. **Backup Configuration:**
   - Backup `.env` file
   - Backup certificates
   - Set up automated backups

---

## Summary

You've successfully:
- ✅ Installed Docker and Docker Compose
- ✅ Pulled the image from Docker Hub
- ✅ Started the C2PA server
- ✅ Verified it's working
- ✅ Tested signing and validation
- ✅ Configured firewall
- ✅ Set up auto-restart

Your C2PA server is now running at `http://your-server-ip:3000`! 🎉



