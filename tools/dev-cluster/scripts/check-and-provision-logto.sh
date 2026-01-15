#!/bin/bash
# Smart wrapper: Only provision Logto if needed (connectors missing or DB endpoint empty)
# This is used by pnpm start to avoid unnecessary provisioning

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$COMPOSE_DIR"

# Ensure docker compose loads the engine root .env (compose file is in a subdir).
# Allow override for tests: ENV_FILE=/path/to/.env
ENV_FILE="${ENV_FILE:-$COMPOSE_DIR/../../.env}"
DC=(docker compose --env-file "$ENV_FILE")

# Check if Logto container is running
if ! "${DC[@]}" ps logto 2>/dev/null | grep -q "logto"; then
  echo "  ⏭️  Logto container not running, skipping provision check"
  exit 0
fi

# Get Logto container ID
LOGTO_CONTAINER=$("${DC[@]}" ps -q logto 2>/dev/null || echo "")

if [ -z "$LOGTO_CONTAINER" ]; then
  echo "  ⏭️  Logto container not found, skipping provision check"
  exit 0
fi

# Determine expected ENDPOINT for marker validation
if [ -f "$ENV_FILE" ]; then
  set -a
  source "$ENV_FILE" 2>/dev/null || true
  set +a
fi

EXPECTED_DOMAIN="${PUBLIC_LOGTO_DOMAIN:-${NGROK_LOGTO_DOMAIN:-localhost:3001}}"
EXPECTED_ENDPOINT="https://${EXPECTED_DOMAIN}"

# Check for provisioning marker file
MARKER_FILE="$COMPOSE_DIR/.logto-provisioned"
NEEDS_PROVISION=false

if [ ! -f "$MARKER_FILE" ]; then
  echo "  🔍 No provisioning marker found (first run)"
  NEEDS_PROVISION=true
else
  # Check if jq is available for JSON parsing
  if command -v jq >/dev/null 2>&1; then
    # Read marker file using jq
    MARKER_TIMESTAMP=$(jq -r '.timestamp // 0' "$MARKER_FILE" 2>/dev/null || echo "0")
    MARKER_ENDPOINT=$(jq -r '.endpoint // ""' "$MARKER_FILE" 2>/dev/null || echo "")
    CURRENT_TIMESTAMP=$(date +%s)000  # milliseconds
    AGE_DAYS=$(( (CURRENT_TIMESTAMP - MARKER_TIMESTAMP) / 86400000 ))
    
    # Check if marker is valid
    if [ "$AGE_DAYS" -gt 7 ]; then
      echo "  🔍 Provisioning marker is old (${AGE_DAYS} days), reprovisioning"
      NEEDS_PROVISION=true
    elif [ "$MARKER_ENDPOINT" != "$EXPECTED_ENDPOINT" ]; then
      echo "  🔍 Endpoint changed (was: $MARKER_ENDPOINT, now: $EXPECTED_ENDPOINT)"
      NEEDS_PROVISION=true
    else
      echo "  ✅ Logto already provisioned (marker age: ${AGE_DAYS} days)"
    fi
  else
    # Fallback: if jq is not available, check file age (7 days)
    FILE_AGE_SECONDS=$(( $(date +%s) - $(stat -c %Y "$MARKER_FILE" 2>/dev/null || echo 0) ))
    FILE_AGE_DAYS=$(( FILE_AGE_SECONDS / 86400 ))
    
    if [ "$FILE_AGE_DAYS" -gt 7 ]; then
      echo "  🔍 Provisioning marker is old (${FILE_AGE_DAYS} days), reprovisioning"
      NEEDS_PROVISION=true
    else
      echo "  ✅ Logto already provisioned (marker age: ${FILE_AGE_DAYS} days, jq not available for endpoint check)"
    fi
  fi
fi

# Provision if needed
if [ "$NEEDS_PROVISION" = true ]; then
  echo "  🔧 Provisioning Logto..."
  ENV_FILE="$ENV_FILE" bash "$SCRIPT_DIR/provision-logto.sh"
  echo "  ✅ Logto provisioned"
else
  echo "  ✅ Logto already provisioned (connectors: $CONNECTORS, endpoint: ${DB_ENDPOINT:-not set})"
fi

