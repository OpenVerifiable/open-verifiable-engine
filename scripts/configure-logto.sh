#!/bin/bash
set -e

echo "🔧 Configuring Logto automatically..."

# Wait for Logto to be ready
echo "Waiting for Logto to start..."
for i in {1..60}; do
  if curl -s http://localhost:3001/api/.well-known/endpoints/default > /dev/null 2>&1; then
    echo "✅ Logto is ready"
    break
  fi
  sleep 2
done

# Get M2M token for Admin API
echo "Getting admin token..."
ADMIN_TOKEN=$(curl -s -X POST http://localhost:3001/oidc/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials" \
  -d "client_id=LOGTO_ADMIN_APP_ID" \
  -d "client_secret=LOGTO_ADMIN_SECRET" \
  -d "resource=https://default.logto.app/api" \
  -d "scope=all" | jq -r '.access_token')

if [ "$ADMIN_TOKEN" == "null" ] || [ -z "$ADMIN_TOKEN" ]; then
  echo "❌ Failed to get admin token"
  echo "Please configure Logto manually at http://localhost:3002"
  exit 1
fi

# Create SPA application
echo "Creating SPA application..."
APP_RESPONSE=$(curl -s -X POST http://localhost:3001/api/applications \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Open Verifiable PUT",
    "type": "SPA",
    "oidcClientMetadata": {
      "redirectUris": ["http://localhost:5173/auth/callback"],
      "postLogoutRedirectUris": ["http://localhost:5173"]
    }
  }')

APP_ID=$(echo "$APP_RESPONSE" | jq -r '.id')

if [ "$APP_ID" == "null" ] || [ -z "$APP_ID" ]; then
  echo "❌ Failed to create application"
  echo "Response: $APP_RESPONSE"
  exit 1
fi

echo "✅ Application created: $APP_ID"

# Save to environment file
ENV_FILE="/home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/apps/put-web/.env.local"
echo "VITE_LOGTO_APP_ID=$APP_ID" > "$ENV_FILE"

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║            ✅ LOGTO CONFIGURED AUTOMATICALLY! ✅             ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""
echo "App ID: $APP_ID"
echo "Saved to: $ENV_FILE"
echo ""
echo "Restart the frontend to use the new configuration:"
echo "  cd apps/put-web && pnpm dev"














