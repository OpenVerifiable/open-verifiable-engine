#!/bin/bash
# Script to load Logto configuration from shared volume
# This runs before the frontend starts

SHARED_CONFIG="/shared/.env.logto"
ENV_LOCAL="/app/.env.local"

if [ -f "$SHARED_CONFIG" ]; then
  echo "📝 Loading Logto configuration from shared volume..."
  
  # Read the shared config and convert to .env.local format for Vite
  # Vite automatically loads .env.local files
  if [ -f "$ENV_LOCAL" ]; then
    # Merge with existing .env.local, prioritizing shared config
    echo "  → Merging with existing .env.local..."
    # Remove any existing VITE_LOGTO_* entries from .env.local
    grep -v "^VITE_LOGTO_" "$ENV_LOCAL" > "${ENV_LOCAL}.tmp" 2>/dev/null || true
    # Add shared config entries
    grep "^VITE_LOGTO_" "$SHARED_CONFIG" >> "${ENV_LOCAL}.tmp" 2>/dev/null || true
    mv "${ENV_LOCAL}.tmp" "$ENV_LOCAL"
  else
    # Create new .env.local from shared config
    echo "  → Creating .env.local from shared config..."
    cp "$SHARED_CONFIG" "$ENV_LOCAL"
  fi
  
  echo "✅ Logto configuration loaded:"
  echo "  📄 Source: $SHARED_CONFIG"
  echo "  📄 Target: $ENV_LOCAL"
  echo ""
  echo "  Configuration values:"
  grep "^VITE_LOGTO_" "$ENV_LOCAL" | sed 's/^/    /' || echo "    (none found)"
  echo ""
  
  # Verify App ID is set
  APP_ID=$(grep "^VITE_LOGTO_APP_ID=" "$ENV_LOCAL" | cut -d= -f2 | tr -d '"' | tr -d "'" || echo "")
  if [ -n "$APP_ID" ] && [ "$APP_ID" != "null" ] && [ "$APP_ID" != "temp-will-load" ]; then
    echo "  ✅ App ID found: $APP_ID"
  else
    echo "  ⚠️  WARNING: App ID not found or invalid!"
    echo "  💡 Check that init-logto.sh completed successfully"
  fi
else
  echo "⚠️  No Logto configuration found at $SHARED_CONFIG"
  echo "  💡 Waiting for logto-init to complete..."
  echo "  💡 If this persists, check: docker logs dev-cluster-logto-init-1"
  echo ""
  echo "  Using default/fallback App ID from .env.local (if exists)"
fi

# Start the dev server
exec npm run dev
















