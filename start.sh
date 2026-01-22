#!/bin/bash
# Quick start script for C2PA Server
# Automatically handles configuration based on what's available

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Starting C2PA Server${NC}"
echo ""

# Check if .env exists, if not create from example
if [ ! -f .env ]; then
    echo -e "${YELLOW}📝 No .env file found, creating from env.example${NC}"
    if [ -f env.example ]; then
        cp env.example .env
        echo -e "${YELLOW}   Edit .env to configure your server${NC}"
    else
        echo -e "${YELLOW}   Creating default .env${NC}"
        cat > .env << 'ENVEOF'
# Auto-generated .env file
PORT=3010
NODE_ENV=development
# Leave empty for development mode
C2PA_KEY_PASSWORD=
VAULT_TOKEN=
ENVEOF
    fi
    echo ""
fi

# Load .env if it exists
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

# Determine which mode we're running in
MODE="development (plaintext keys)"
COMPLIANT="❌ NOT Level 1 compliant"

if [ ! -z "$VAULT_TOKEN" ]; then
    MODE="Vault"
    COMPLIANT="✅ Level 1 compliant"
elif [ ! -z "$C2PA_KEY_PASSWORD" ]; then
    MODE="encrypted key file"
    COMPLIANT="✅ Level 1 compliant"
fi

echo -e "${GREEN}Mode:${NC} $MODE"
echo -e "${GREEN}Compliance:${NC} $COMPLIANT"
echo -e "${GREEN}Port:${NC} ${PORT:-3000}"
echo ""

# Check if port is already in use
PORT_TO_CHECK=${PORT:-3000}
if lsof -Pi :$PORT_TO_CHECK -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo -e "${RED}❌ Port $PORT_TO_CHECK is already in use${NC}"
    echo -e "${YELLOW}   Try: PORT=3010 ./start.sh${NC}"
    exit 1
fi

# Start with docker compose
echo -e "${GREEN}Starting Docker containers...${NC}"
docker compose up -d

# Wait a moment for startup
sleep 3

# Check health
echo ""
echo -e "${GREEN}Checking health...${NC}"
HEALTH_URL="http://localhost:${PORT:-3000}/health"

if curl -s -f "$HEALTH_URL" > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Server is healthy!${NC}"
    echo ""
    echo -e "${GREEN}📍 Endpoints:${NC}"
    echo -e "   Health: $HEALTH_URL"
    echo -e "   Sign:   http://localhost:${PORT:-3000}/v1/sign"
    echo -e "   Validate: http://localhost:${PORT:-3000}/v1/validate"
    echo ""
    echo -e "${GREEN}📋 View logs:${NC} docker compose logs -f c2pa-server"
    echo -e "${GREEN}🛑 Stop server:${NC} docker compose down"
else
    echo -e "${RED}❌ Server is not responding${NC}"
    echo -e "${YELLOW}   Check logs: docker compose logs c2pa-server${NC}"
    exit 1
fi

