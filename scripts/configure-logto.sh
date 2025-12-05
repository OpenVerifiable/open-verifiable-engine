#!/bin/bash
set -e

# Load .env file if it exists
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENGINE_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
if [ -f "$ENGINE_ROOT/.env" ]; then
  export $(grep -v '^#' "$ENGINE_ROOT/.env" | grep -v '^$' | xargs)
fi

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

# Determine frontend URL (ngrok or localhost)
FRONTEND_URL="${NGROK_FRONTEND_URL:-${VITE_PUBLIC_URL:-}}"

# If NGROK_FRONTEND_DOMAIN is set, construct URL from it
if [ -z "$FRONTEND_URL" ] && [ -n "$NGROK_FRONTEND_DOMAIN" ]; then
  # Construct URL from domain (add https:// if not present)
  if [[ "$NGROK_FRONTEND_DOMAIN" =~ ^https?:// ]]; then
    FRONTEND_URL="$NGROK_FRONTEND_DOMAIN"
  else
    FRONTEND_URL="https://$NGROK_FRONTEND_DOMAIN"
  fi
fi

# Build redirect URIs
if [ -z "$FRONTEND_URL" ]; then
  # Fallback to localhost URLs
  REDIRECT_URIS='["http://localhost:5173/auth/callback", "http://put.localhost/auth/callback"]'
  POST_LOGOUT_URIS='["http://localhost:5173", "http://put.localhost"]'
else
  # Include both ngrok URL and localhost URLs for flexibility
  REDIRECT_URIS="[\"$FRONTEND_URL/auth/callback\", \"http://localhost:5173/auth/callback\", \"http://put.localhost/auth/callback\"]"
  POST_LOGOUT_URIS="[\"$FRONTEND_URL\", \"http://localhost:5173\", \"http://put.localhost\"]"
  echo "✅ Using ngrok frontend URL: $FRONTEND_URL (localhost URLs also included)"
fi

# Create SPA application
echo "Creating SPA application..."
APP_RESPONSE=$(curl -s -X POST http://localhost:3001/api/applications \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"name\": \"Open Verifiable PUT\",
    \"type\": \"SPA\",
    \"oidcClientMetadata\": {
      \"redirectUris\": $REDIRECT_URIS,
      \"postLogoutRedirectUris\": $POST_LOGOUT_URIS
    }
  }")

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
















