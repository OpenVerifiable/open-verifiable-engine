#!/bin/bash
set -e

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
COMPOSE_FILE="$PROJECT_ROOT/tools/dev-cluster/docker-compose.yml"

# Load .env if present
if [ -f "$PROJECT_ROOT/.env" ]; then
    echo -e "${YELLOW}Loading environment from .env...${NC}"
    export $(grep -v '^#' "$PROJECT_ROOT/.env" | xargs)
fi

# Check for required anchoring vars
if [ -z "$DEFAULT_FEE_PAYER_MNEMONIC" ]; then
    echo -e "${RED}Warning: DEFAULT_FEE_PAYER_MNEMONIC not set.${NC}"
    echo "Studio needs a funded Cosmos account to anchor proofs."
    echo "The anchoring integration test will likely skip or fail."
else
    echo -e "${GREEN}Fee payer mnemonic found.${NC}"
fi

# Define Studio paths
STUDIO_SOURCE_DIR="$PROJECT_ROOT/../../OriginVault/cheqd-studio"
STUDIO_IMAGE="originvault/cheqd-studio:latest"

echo -e "${YELLOW}Checking for Cheqd Studio image...${NC}"

if [[ "$(docker images -q $STUDIO_IMAGE 2> /dev/null)" == "" ]]; then
    echo -e "${YELLOW}Image $STUDIO_IMAGE not found. Building from source...${NC}"
    
    if [ -d "$STUDIO_SOURCE_DIR" ]; then
        echo "Found source at $STUDIO_SOURCE_DIR"
        cd "$STUDIO_SOURCE_DIR"
        docker build -t "$STUDIO_IMAGE" -f docker/Dockerfile .
        cd "$PROJECT_ROOT"
        echo -e "${GREEN}Build complete.${NC}"
    else
        echo -e "${RED}Error: Studio source not found at $STUDIO_SOURCE_DIR${NC}"
        echo "Cannot build studio image. Please clone OriginVault/cheqd-studio."
        exit 1
    fi
else
    echo -e "${GREEN}Image $STUDIO_IMAGE found.${NC}"
fi

echo -e "${YELLOW}Starting Cheqd Studio infrastructure...${NC}"

# Start Studio and its dependencies (postgres)
docker-compose -f "$COMPOSE_FILE" up -d studio

echo -e "${YELLOW}Waiting for Studio to be ready...${NC}"
MAX_RETRIES=30
COUNT=0

while [ $COUNT -lt $MAX_RETRIES ]; do
    if curl -s "http://localhost:3003/swagger/json" > /dev/null; then
        echo -e "${GREEN}Studio is up and running!${NC}"
        break
    fi
    echo -n "."
    sleep 1
    COUNT=$((COUNT+1))
done

if [ $COUNT -eq $MAX_RETRIES ]; then
    echo -e "\n${RED}Timeout waiting for Studio to start.${NC}"
    echo "Check logs with: docker-compose -f $COMPOSE_FILE logs studio"
    exit 1
fi

echo -e "\n${YELLOW}Running Integration Tests...${NC}"

# Run the integration tests
cd "$PROJECT_ROOT"
export CHEQD_STUDIO_URL="http://127.0.0.1:3003"
pnpm --filter @ove/studio-client test:integration --reporter=verbose

TEST_EXIT_CODE=$?

if [ $TEST_EXIT_CODE -eq 0 ]; then
    echo -e "\n${GREEN}Integration tests passed!${NC}"
else
    echo -e "\n${RED}Integration tests failed.${NC}"
fi

exit $TEST_EXIT_CODE
