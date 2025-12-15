#!/bin/bash
# Manual fix script for System Admin API Key
# This is a thin wrapper around the shared library
#
# Usage: ./fix-api-key.sh [admin_email]
#
# This script can be run manually if API key creation fails during initialization

set -e

# Get script directory to find lib
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LIB_DIR="$SCRIPT_DIR/lib"

# Source the shared library
if [ -f "$LIB_DIR/create-api-key-lib.sh" ]; then
  . "$LIB_DIR/create-api-key-lib.sh"
else
  echo "❌ Error: Shared library not found at $LIB_DIR/create-api-key-lib.sh"
  exit 1
fi

# Configuration
ADMIN_EMAIL="${1:-admin@originvault.io}"
COMPOSE_DIR="$SCRIPT_DIR/.."

echo "🔧 Creating System Admin API Key (Manual Fix)..."
echo "   Admin Email: $ADMIN_EMAIL"
echo ""

# Change to compose directory for docker compose commands
cd "$COMPOSE_DIR"

# Create API Key using shared library
echo "   Creating API key..."
if API_KEY=$(create_system_admin_api_key "$ADMIN_EMAIL" "" "true"); then
  echo ""
  echo "✅ API Key created and stored in Vault and shared config"
  echo "   API Key: ${API_KEY:0:20}..."
  echo ""
  echo "🔄 Restarting studio-node..."
  docker compose restart studio-node > /dev/null 2>&1 || true
  echo ""
  echo "✅ Done! studio-node should now use the API key."
  echo ""
  echo "   To verify, check studio-node logs:"
  echo "   docker compose logs studio-node | grep -i 'api key'"
  exit 0
else
  echo ""
  echo "❌ Failed to create API Key"
  echo ""
  echo "   Troubleshooting:"
  echo "   1. Ensure Studio is running: docker compose ps studio"
  echo "   2. Ensure bootstrap completed: docker compose logs studio-node | grep bootstrap"
  echo "   3. Check database connection: docker compose exec postgres pg_isready"
  echo "   4. Verify admin user exists:"
  echo "      docker compose exec postgres psql -U postgres -d originvault -c \"SELECT email FROM customer WHERE email = '$ADMIN_EMAIL';\""
  exit 1
fi
