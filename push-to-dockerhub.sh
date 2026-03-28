#!/bin/bash
# Build (if needed) and push Open Verifiable Engine to Docker Hub.
# Default image: originvault/open-verifiable-engine (override DOCKER_USERNAME / IMAGE_NAME).

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

DOCKER_USERNAME="${DOCKER_USERNAME:-originvault}"
IMAGE_NAME="${IMAGE_NAME:-open-verifiable-engine}"
VERSION="${VERSION:-latest}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo -e "${GREEN}🐳 Docker Hub Push Script${NC}\n"

if [ -f package.json ]; then
    PKG_VERSION=$(jq -r '.version' package.json 2>/dev/null || echo "")
    if [ -n "$PKG_VERSION" ] && [ "$PKG_VERSION" != "null" ]; then
        VERSION="$PKG_VERSION"
        echo -e "${BLUE}Using version from package.json: ${VERSION}${NC}"
    fi
fi

DOCKER_HUB_IMAGE="${DOCKER_USERNAME}/${IMAGE_NAME}"

echo -e "${BLUE}Configuration:${NC}"
echo "  Registry image: ${DOCKER_HUB_IMAGE}"
echo "  Version tag:    ${VERSION}"
echo ""

echo -e "${BLUE}Checking Docker Hub authentication...${NC}"
if ! docker info 2>/dev/null | grep -q "Username"; then
    echo -e "${YELLOW}Not logged in to Docker Hub. Please login:${NC}"
    docker login
    echo ""
fi

if ! docker image inspect "${DOCKER_HUB_IMAGE}:latest" >/dev/null 2>&1; then
    echo -e "${YELLOW}Building ${DOCKER_HUB_IMAGE}:latest ...${NC}"
    docker build -t "${DOCKER_HUB_IMAGE}:latest" .
else
    echo -e "${GREEN}Using existing local image ${DOCKER_HUB_IMAGE}:latest${NC}"
    echo -e "${YELLOW}(Rebuild with: docker build -t ${DOCKER_HUB_IMAGE}:latest . )${NC}"
fi

if [ "$VERSION" != "latest" ]; then
    echo -e "${BLUE}Tagging ${DOCKER_HUB_IMAGE}:${VERSION}${NC}"
    docker tag "${DOCKER_HUB_IMAGE}:latest" "${DOCKER_HUB_IMAGE}:${VERSION}"
fi

echo -e "${GREEN}✅ Ready to push${NC}\n"

echo -e "${BLUE}1. Pushing ${DOCKER_HUB_IMAGE}:${VERSION} ...${NC}"
docker push "${DOCKER_HUB_IMAGE}:${VERSION}"
echo -e "${GREEN}   ✅ Pushed: ${DOCKER_HUB_IMAGE}:${VERSION}${NC}\n"

if [ "$VERSION" != "latest" ]; then
    echo -e "${BLUE}2. Pushing ${DOCKER_HUB_IMAGE}:latest ...${NC}"
    docker push "${DOCKER_HUB_IMAGE}:latest"
    echo -e "${GREEN}   ✅ Pushed: ${DOCKER_HUB_IMAGE}:latest${NC}\n"
fi

echo -e "${GREEN}🎉 Successfully pushed to Docker Hub!${NC}\n"

echo -e "${BLUE}📋 Pull:${NC}"
echo "  docker pull ${DOCKER_HUB_IMAGE}:${VERSION}"
[ "$VERSION" != "latest" ] && echo "  docker pull ${DOCKER_HUB_IMAGE}:latest"
echo ""

echo -e "${BLUE}🚀 Run:${NC}"
echo "  docker run -d -p 3000:3000 ${DOCKER_HUB_IMAGE}:latest"
echo ""

echo -e "${BLUE}🔗 Docker Hub:${NC}"
echo "  https://hub.docker.com/r/${DOCKER_USERNAME}/${IMAGE_NAME}"
echo ""
