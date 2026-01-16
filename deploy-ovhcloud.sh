#!/bin/bash
# OVHcloud Server Deployment Script for Open Verifiable C2PA Engine
# Run this on a fresh Ubuntu/Debian server

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GREEN}🚀 OVHcloud Server Deployment${NC}"
echo -e "${GREEN}Open Verifiable C2PA Engine${NC}\n"

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}❌ Please run as root or with sudo${NC}"
    exit 1
fi

# Detect OS
if [ -f /etc/os-release ]; then
    . /etc/os-release
    OS=$ID
    VERSION=$VERSION_ID
else
    echo -e "${RED}❌ Cannot detect OS${NC}"
    exit 1
fi

echo -e "${BLUE}Detected OS: ${OS} ${VERSION}${NC}\n"

# Update system
echo -e "${BLUE}1. Updating system packages...${NC}"
apt-get update
apt-get upgrade -y
echo -e "${GREEN}   ✅ System updated${NC}\n"

# Install required packages
echo -e "${BLUE}2. Installing required packages...${NC}"
apt-get install -y \
    curl \
    wget \
    git \
    ca-certificates \
    gnupg \
    lsb-release \
    jq \
    ufw \
    fail2ban
echo -e "${GREEN}   ✅ Packages installed${NC}\n"

# Install Docker
if ! command -v docker &> /dev/null; then
    echo -e "${BLUE}3. Installing Docker...${NC}"
    
    # Add Docker's official GPG key
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/${OS}/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    chmod a+r /etc/apt/keyrings/docker.gpg
    
    # Set up repository
    echo \
      "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/${OS} \
      $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
      tee /etc/apt/sources.list.d/docker.list > /dev/null
    
    # Install Docker
    apt-get update
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    
    # Start Docker
    systemctl enable docker
    systemctl start docker
    
    echo -e "${GREEN}   ✅ Docker installed${NC}\n"
else
    echo -e "${GREEN}   ✅ Docker already installed${NC}\n"
fi

# Install Docker Compose (standalone if not using plugin)
if ! docker compose version &> /dev/null; then
    echo -e "${BLUE}4. Installing Docker Compose...${NC}"
    DOCKER_COMPOSE_VERSION=$(curl -s https://api.github.com/repos/docker/compose/releases/latest | jq -r '.tag_name')
    curl -L "https://github.com/docker/compose/releases/download/${DOCKER_COMPOSE_VERSION}/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    chmod +x /usr/local/bin/docker-compose
    echo -e "${GREEN}   ✅ Docker Compose installed${NC}\n"
else
    echo -e "${GREEN}   ✅ Docker Compose already installed${NC}\n"
fi

# Create application directory
APP_DIR="/opt/open-verifiable-engine"
echo -e "${BLUE}5. Creating application directory...${NC}"
mkdir -p ${APP_DIR}
cd ${APP_DIR}
echo -e "${GREEN}   ✅ Directory created: ${APP_DIR}${NC}\n"

# Create docker-compose.yml
echo -e "${BLUE}6. Creating docker-compose.yml...${NC}"
cat > docker-compose.yml << 'COMPOSEEOF'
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
      # Key storage configuration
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
COMPOSEEOF
echo -e "${GREEN}   ✅ docker-compose.yml created${NC}\n"

# Create .env file
echo -e "${BLUE}7. Creating .env file...${NC}"
cat > .env << 'ENVEOF'
# Open Verifiable C2PA Engine Configuration
# Production Environment

# Server Configuration
PORT=3000
NODE_ENV=production

# Key Storage - Configure ONE of the following:

# Option 1: HashiCorp Vault (Level 1 compliant - Recommended)
# VAULT_ADDR=http://vault:8200
# VAULT_TOKEN=your-vault-token-here
# VAULT_KEY_ID=example-cert

# Option 2: Encrypted Key File (Level 1 compliant)
# C2PA_KEY_PASSWORD=your-secure-password-here

# Option 3: Development Mode (NOT Level 1 compliant - for testing only)
# Leave both empty to use development mode with example certificates
ENVEOF
echo -e "${GREEN}   ✅ .env file created${NC}\n"
echo -e "${YELLOW}   ⚠️  Edit .env to configure your key storage${NC}\n"

# Create examples directory
echo -e "${BLUE}8. Creating examples directory...${NC}"
mkdir -p examples logs
echo -e "${GREEN}   ✅ Directories created${NC}\n"

# Create systemd service (optional, for better management)
echo -e "${BLUE}9. Creating systemd service...${NC}"
cat > /etc/systemd/system/open-verifiable-engine.service << 'SERVICEEOF'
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
SERVICEEOF

systemctl daemon-reload
systemctl enable open-verifiable-engine.service
echo -e "${GREEN}   ✅ Systemd service created and enabled${NC}\n"

# Configure firewall
echo -e "${BLUE}10. Configuring firewall...${NC}"
ufw --force enable
ufw allow 22/tcp    # SSH
ufw allow 3000/tcp # C2PA Server
ufw allow 80/tcp   # HTTP (if using reverse proxy)
ufw allow 443/tcp  # HTTPS (if using reverse proxy)
echo -e "${GREEN}   ✅ Firewall configured${NC}\n"

# Configure fail2ban
echo -e "${BLUE}11. Configuring fail2ban...${NC}"
systemctl enable fail2ban
systemctl start fail2ban
echo -e "${GREEN}   ✅ Fail2ban configured${NC}\n"

# Pull Docker image
echo -e "${BLUE}12. Pulling Docker image...${NC}"
docker pull originvault/open-verifiable-engine:latest
echo -e "${GREEN}   ✅ Image pulled${NC}\n"

# Summary
echo -e "${GREEN}🎉 Installation Complete!${NC}\n"

echo -e "${BLUE}📋 Next Steps:${NC}"
echo "  1. Edit configuration:"
echo "     nano ${APP_DIR}/.env"
echo ""
echo "  2. Start the service:"
echo "     cd ${APP_DIR}"
echo "     docker compose up -d"
echo ""
echo "     OR use systemd:"
echo "     systemctl start open-verifiable-engine"
echo ""
echo "  3. Check status:"
echo "     docker compose ps"
echo "     curl http://localhost:3000/health"
echo ""
echo "  4. View logs:"
echo "     docker compose logs -f"
echo ""
echo -e "${BLUE}📖 Documentation:${NC}"
echo "  Application directory: ${APP_DIR}"
echo "  Docker Compose file: ${APP_DIR}/docker-compose.yml"
echo "  Environment config: ${APP_DIR}/.env"
echo ""
echo -e "${BLUE}🔒 Security Notes:${NC}"
echo "  - Configure key storage in .env (Vault or encrypted keys)"
echo "  - Set up TLS/HTTPS with reverse proxy (nginx/Caddy)"
echo "  - Regularly update: docker pull originvault/open-verifiable-engine:latest"
echo "  - Monitor logs: docker compose logs -f"
echo ""


