#!/bin/bash
# Script to load Logto configuration from shared volume
# This runs before the frontend starts

CONFIG_FILE="/app/.env.logto"
SHARED_CONFIG="/shared/.env.logto"

if [ -f "$SHARED_CONFIG" ]; then
  echo "📝 Loading Logto configuration from shared volume..."
  cp "$SHARED_CONFIG" "$CONFIG_FILE"
  cat "$CONFIG_FILE"
  echo "✅ Logto configuration loaded"
else
  echo "⚠️  No Logto configuration found"
  echo "Using default App ID"
fi

# Start the dev server
exec npm run dev














