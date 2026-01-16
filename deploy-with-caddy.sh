#!/bin/bash
# Deploy C2PA Server with Caddy on OVHcloud
# Run this on your OVHcloud server

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GREEN}🚀 Deploying C2PA Server with Caddy${NC}\n"

# Get domain from user
read -p "Enter your domain (e.g., c2pa.yourdomain.com): " DOMAIN
read -p "Enter your email for Let's Encrypt: " EMAIL

if [ -z "$DOMAIN" ] || [ -z "$EMAIL" ]; then
    echo -e "${RED}❌ Domain and email are required${NC}"
    exit 1
fi

echo -e "\n${BLUE}Configuration:${NC}"
echo "  Domain: $DOMAIN"
echo "  Email: $EMAIL"
echo ""

# Create application directory
APP_DIR="/opt/open-verifiable-engine"
mkdir -p ${APP_DIR}
cd ${APP_DIR}

# Create .env file
echo -e "${BLUE}1. Creating .env file...${NC}"
cat > .env << EOF
# Production Configuration
DOMAIN=${DOMAIN}
CADDY_EMAIL=${EMAIL}
NODE_ENV=production

# Key storage (optional - using bundled example certs for now)
# Uncomment for Level 1 compliance:
# C2PA_KEY_PASSWORD=your-secure-password
EOF
echo -e "${GREEN}   ✅ .env created${NC}\n"

# Create docker-compose.yml
echo -e "${BLUE}2. Creating docker-compose.yml...${NC}"
cat > docker-compose.yml << 'COMPOSEEOF'
version: '3.8'

services:
  c2pa-server:
    image: originvault/open-verifiable-engine:latest
    container_name: ove-c2pa-server
    restart: unless-stopped
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HOST=0.0.0.0
      - C2PA_KEY_PASSWORD=${C2PA_KEY_PASSWORD:-}
    expose:
      - "3000"
    volumes:
      - ./logs:/app/logs
    healthcheck:
      test: ["CMD", "sh", "-c", "curl -f http://localhost:3000/health"]
      interval: 30s
      timeout: 3s
      retries: 3
      start_period: 10s
    networks:
      - c2pa-network

  caddy:
    image: caddy:latest
    container_name: ove-caddy
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    environment:
      - DOMAIN=${DOMAIN}
      - EMAIL=${CADDY_EMAIL}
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
          Access-Control-Allow-Methods \"GET, POST, OPTIONS\"
          Access-Control-Allow-Headers \"Content-Type, Authorization\"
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
COMPOSEEOF
echo -e "${GREEN}   ✅ docker-compose.yml created${NC}\n"

# Create logs directory
mkdir -p logs

# Configure firewall
echo -e "${BLUE}3. Configuring firewall...${NC}"
if command -v ufw &> /dev/null; then
    ufw allow 80/tcp
    ufw allow 443/tcp
    ufw reload
    echo -e "${GREEN}   ✅ Firewall configured (ports 80, 443)${NC}\n"
else
    echo -e "${YELLOW}   ⚠️  UFW not installed, skipping firewall config${NC}\n"
fi

# Pull images
echo -e "${BLUE}4. Pulling Docker images...${NC}"
docker compose pull
echo -e "${GREEN}   ✅ Images pulled${NC}\n"

# Start services
echo -e "${BLUE}5. Starting services...${NC}"
docker compose up -d
echo -e "${GREEN}   ✅ Services started${NC}\n"

# Wait for startup
echo -e "${BLUE}6. Waiting for services to be ready...${NC}"
sleep 10

# Check status
echo -e "${BLUE}7. Checking status...${NC}"
docker compose ps
echo ""

# Test health
echo -e "${BLUE}8. Testing health endpoint...${NC}"
if curl -sf http://localhost:3000/health > /dev/null; then
    echo -e "${GREEN}   ✅ C2PA server is healthy${NC}\n"
else
    echo -e "${RED}   ❌ C2PA server health check failed${NC}\n"
    docker compose logs c2pa-server
    exit 1
fi

# Summary
echo -e "${GREEN}🎉 Deployment Complete!${NC}\n"

echo -e "${BLUE}📋 Next Steps:${NC}"
echo "  1. Ensure DNS is configured:"
echo "     ${DOMAIN} → $(curl -s ifconfig.me)"
echo ""
echo "  2. Wait 2-5 minutes for DNS propagation"
echo ""
echo "  3. Test HTTPS endpoint:"
echo "     curl https://${DOMAIN}/health"
echo ""
echo "  4. View logs:"
echo "     cd ${APP_DIR}"
echo "     docker compose logs -f"
echo ""

echo -e "${BLUE}🔗 Your API:${NC}"
echo "  Health:   https://${DOMAIN}/health"
echo "  Sign:     POST https://${DOMAIN}/v1/sign"
echo "  Validate: POST https://${DOMAIN}/v1/validate"
echo ""

echo -e "${BLUE}📖 Test Commands:${NC}"
echo "  # Sign an image"
echo "  curl -X POST https://${DOMAIN}/v1/sign \\"
echo "    -F \"file=@image.png\" -o signed.png"
echo ""
echo "  # Validate"
echo "  curl -X POST https://${DOMAIN}/v1/validate \\"
echo "    -F \"file=@signed.png\" | jq ."
echo ""


