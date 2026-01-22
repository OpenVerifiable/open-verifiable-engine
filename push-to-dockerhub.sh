#!/bin/bash
# Push C2PA Server to Docker Hub

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

# Configuration
DOCKER_USERNAME="${DOCKER_USERNAME:-originvault}"
IMAGE_NAME="open-verifiable-engine"
VERSION="${VERSION:-latest}"

echo -e "${GREEN}🐳 Docker Hub Push Script${NC}\n"

# Get version from package.json if available
if [ -f package.json ]; then
    PKG_VERSION=$(jq -r '.version' package.json 2>/dev/null || echo "")
    if [ ! -z "$PKG_VERSION" ] && [ "$PKG_VERSION" != "null" ]; then
        VERSION="$PKG_VERSION"
        echo -e "${BLUE}Using version from package.json: ${VERSION}${NC}"
    fi
fi

LOCAL_IMAGE="open-verifiable-engine-c2pa-server"
DOCKER_HUB_IMAGE="${DOCKER_USERNAME}/${IMAGE_NAME}"

echo -e "${BLUE}Configuration:${NC}"
echo "  Docker Hub User: ${DOCKER_USERNAME}"
echo "  Image Name: ${IMAGE_NAME}"
echo "  Version: ${VERSION}"
echo "  Full Tag: ${DOCKER_HUB_IMAGE}:${VERSION}"
echo ""

# Check if logged in to Docker Hub
echo -e "${BLUE}Checking Docker Hub authentication...${NC}"
if ! docker info | grep -q "Username"; then
    echo -e "${YELLOW}Not logged in to Docker Hub. Please login:${NC}"
    docker login
    echo ""
fi

# Check if local image exists
if ! docker images | grep -q "$LOCAL_IMAGE"; then
    echo -e "${RED}❌ Local image not found: ${LOCAL_IMAGE}${NC}"
    echo -e "${YELLOW}Building image first...${NC}"
    docker compose build
fi

echo -e "${GREEN}✅ Docker Hub authentication verified${NC}\n"

# Tag the image
echo -e "${BLUE}1. Tagging image...${NC}"
docker tag "${LOCAL_IMAGE}:latest" "${DOCKER_HUB_IMAGE}:${VERSION}"
docker tag "${LOCAL_IMAGE}:latest" "${DOCKER_HUB_IMAGE}:latest"
echo -e "${GREEN}   ✅ Tagged: ${DOCKER_HUB_IMAGE}:${VERSION}${NC}"
echo -e "${GREEN}   ✅ Tagged: ${DOCKER_HUB_IMAGE}:latest${NC}\n"

# Push version tag
echo -e "${BLUE}2. Pushing version ${VERSION}...${NC}"
docker push "${DOCKER_HUB_IMAGE}:${VERSION}"
echo -e "${GREEN}   ✅ Pushed: ${DOCKER_HUB_IMAGE}:${VERSION}${NC}\n"

# Push latest tag
echo -e "${BLUE}3. Pushing latest tag...${NC}"
docker push "${DOCKER_HUB_IMAGE}:latest"
echo -e "${GREEN}   ✅ Pushed: ${DOCKER_HUB_IMAGE}:latest${NC}\n"

echo -e "${GREEN}🎉 Successfully pushed to Docker Hub!${NC}\n"

echo -e "${BLUE}📋 Pull commands:${NC}"
echo "  docker pull ${DOCKER_HUB_IMAGE}:${VERSION}"
echo "  docker pull ${DOCKER_HUB_IMAGE}:latest"
echo ""

echo -e "${BLUE}🚀 Run commands:${NC}"
echo "  docker run -d -p 3010:3010 ${DOCKER_HUB_IMAGE}:latest"
echo "  docker run -d -p 3010:3010 -e PORT=3010 ${DOCKER_HUB_IMAGE}:${VERSION}"
echo ""

echo -e "${BLUE}🔗 Docker Hub URL:${NC}"
echo "  https://hub.docker.com/r/${DOCKER_USERNAME}/${IMAGE_NAME}"
echo ""

