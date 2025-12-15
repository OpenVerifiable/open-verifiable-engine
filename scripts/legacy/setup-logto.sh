#!/bin/bash
# Logto Complete Setup Automation
# This script guides you through the one-time Logto configuration

set -e

# Load .env file if it exists
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENGINE_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
if [ -f "$ENGINE_ROOT/.env" ]; then
  export $(grep -v '^#' "$ENGINE_ROOT/.env" | grep -v '^$' | xargs)
fi

LOGTO_ADMIN_URL="http://localhost:3002"
LOGTO_API_URL="http://localhost:3001"

echo "╔══════════════════════════════════════════════════════════════════╗"
echo "║         LOGTO AUTOMATED SETUP - STEP BY STEP GUIDE              ║"
echo "╚══════════════════════════════════════════════════════════════════╝"
echo ""
echo "This is a ONE-TIME setup. After completion, everything is automatic."
echo ""

# Step 1: Check if Logto is running
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "STEP 1: Checking Logto Status"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

if ! docker ps | grep -q "logto-1"; then
  echo "❌ Logto is not running!"
  echo ""
  echo "Please start the cluster first:"
  echo "  cd /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine"
  echo "  docker compose -f tools/dev-cluster/docker-compose.yml up -d"
  echo ""
  exit 1
fi

echo "✅ Logto is running"
echo ""

# Step 2: Open admin console
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "STEP 2: Create Admin Account"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Opening Logto Admin Console in your browser..."
echo ""

# Try to open browser
if command -v xdg-open > /dev/null; then
  xdg-open "$LOGTO_ADMIN_URL" 2>/dev/null &
elif command -v open > /dev/null; then
  open "$LOGTO_ADMIN_URL" 2>/dev/null &
else
  echo "Please manually open: $LOGTO_ADMIN_URL"
fi

echo "📝 INSTRUCTIONS:"
echo ""
echo "1. If browser didn't open, visit: $LOGTO_ADMIN_URL"
echo ""
echo "2. You'll see a welcome screen with 'Get started'"
echo ""
echo "3. Click 'Get started'"
echo ""
echo "4. Create admin account with these credentials:"
echo "   👤 Username: admin"
echo "   🔑 Password: admin123"
echo "   (or use your own - doesn't matter for development)"
echo ""
echo "5. Complete the account creation"
echo ""
echo "6. You'll be redirected to the Logto dashboard"
echo ""

read -p "Press ENTER once you've created the admin account..."

echo ""
echo "✅ Admin account should now exist"
echo ""

# Step 3: Get admin secret
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "STEP 3: Retrieving Configuration"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

echo "Getting admin console secret from database..."
APP_SECRET=$(docker exec dev-cluster-postgres-1 psql -U postgres -d originvault -A -t -c \
  "SELECT secret FROM applications WHERE id = 'admin-console';" 2>/dev/null | tr -d '[:space:]')

if [ -z "$APP_SECRET" ]; then
  echo "❌ Could not retrieve secret"
  echo "Please ensure admin account was created successfully"
  exit 1
fi

echo "✅ Secret retrieved: ${APP_SECRET:0:10}..."
echo ""

# Step 4: Get access token
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "STEP 4: Getting Admin Access Token"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Try different client IDs
for CLIENT_ID in "admin-console" "m-admin" "m-default"; do
  echo "Trying client ID: $CLIENT_ID..."
  
  TOKEN_RESPONSE=$(curl -s -X POST "$LOGTO_API_URL/oidc/token" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    -d "grant_type=client_credentials" \
    -d "client_id=$CLIENT_ID" \
    -d "client_secret=$APP_SECRET" \
    -d "resource=https://default.logto.app/api" \
    -d "scope=all")
  
  ACCESS_TOKEN=$(echo "$TOKEN_RESPONSE" | jq -r '.access_token' 2>/dev/null)
  
  if [ -n "$ACCESS_TOKEN" ] && [ "$ACCESS_TOKEN" != "null" ]; then
    echo "✅ Access token obtained with client: $CLIENT_ID"
    break
  fi
done

if [ -z "$ACCESS_TOKEN" ] || [ "$ACCESS_TOKEN" = "null" ]; then
  echo "❌ Could not get access token"
  echo "Token response: $TOKEN_RESPONSE"
  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo "MANUAL WORKAROUND:"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo ""
  echo "1. In the Logto admin console ($LOGTO_ADMIN_URL):"
  echo ""
  echo "2. Go to: Applications → Create Application"
  echo ""
  echo "3. Select: Single Page App"
  echo ""
  echo "4. Name: Open Verifiable PUT"
  echo ""
  echo "5. Click Create"
  echo ""
  echo "6. In the application settings:"
  echo "   - Add Redirect URI: http://localhost:5173/auth/callback"
  echo "   - Add Post Logout URI: http://localhost:5173"
  echo "   - Save changes"
  echo ""
  echo "7. Copy the App ID (looks like: abc123xyz456)"
  echo ""
  echo "8. Run this command with your App ID:"
  echo "   echo 'VITE_LOGTO_APP_ID=your-app-id-here' > apps/put-web/.env.local"
  echo ""
  echo "9. Restart the frontend:"
  echo "   cd apps/put-web && pnpm dev"
  echo ""
  echo "That's it! Authentication will work."
  echo ""
  exit 1
fi

echo ""

# Step 5: Create SPA application
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "STEP 5: Creating SPA Application"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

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

APP_RESPONSE=$(curl -s -X POST "$LOGTO_API_URL/api/applications" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"name\": \"Open Verifiable PUT\",
    \"type\": \"SPA\",
    \"oidcClientMetadata\": {
      \"redirectUris\": $REDIRECT_URIS,
      \"postLogoutRedirectUris\": $POST_LOGOUT_URIS
    }
  }")

APP_ID=$(echo "$APP_RESPONSE" | jq -r '.id' 2>/dev/null)

if [ -n "$APP_ID" ] && [ "$APP_ID" != "null" ]; then
  echo "✅ Application created successfully!"
  echo ""
  echo "   App ID: $APP_ID"
  echo ""
  
  # Save to shared volume
  docker run --rm -v dev-cluster_logto_config:/shared alpine sh -c "echo 'VITE_LOGTO_APP_ID=$APP_ID' > /shared/.env.logto"
  
  # Also save to local env file
  echo "VITE_LOGTO_APP_ID=$APP_ID" > /home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/apps/put-web/.env.local
  
  echo "✅ Configuration saved to:"
  echo "   - Shared volume: /shared/.env.logto"
  echo "   - Local file: apps/put-web/.env.local"
  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo "╔══════════════════════════════════════════════════════════════════╗"
  echo "║              ✅ LOGTO FULLY CONFIGURED! ✅                       ║"
  echo "╚══════════════════════════════════════════════════════════════════╝"
  echo ""
  echo "🎉 Setup complete! Here's what was configured:"
  echo ""
  echo "   Application Name: Open Verifiable PUT"
  echo "   App ID: $APP_ID"
  echo "   Redirect URI: http://localhost:5173/auth/callback"
  echo "   Logout URI: http://localhost:5173"
  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo ""
  echo "NEXT STEPS:"
  echo ""
  echo "1. Restart the frontend (if running):"
  echo "   cd apps/put-web && pnpm dev"
  echo ""
  echo "2. Visit http://localhost:5173"
  echo ""
  echo "3. Click 'Sign In with Logto'"
  echo ""
  echo "4. Sign in with your admin account:"
  echo "   Username: admin (or what you created)"
  echo "   Password: admin123 (or what you set)"
  echo ""
  echo "5. Test authenticated uploads!"
  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
else
  echo "❌ Failed to create application"
  echo "Response: $APP_RESPONSE"
  echo ""
  echo "Please follow manual steps above."
fi

