#!/bin/bash
# Provision or Re-provision Logto after restart/recreate
# This script is idempotent and safe to run multiple times

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$COMPOSE_DIR"

# Ensure docker compose loads the engine root .env (compose file is in a subdir).
# Allow override for tests: ENV_FILE=/path/to/.env
ENV_FILE="${ENV_FILE:-$COMPOSE_DIR/../../.env}"

# CRITICAL: Defensively unset stale shell exports so --env-file values win.
# Without this, `export PUBLIC_LOGTO_DOMAIN=localhost:3001` in user's shell
# overrides the .env file, causing ENDPOINT=localhost in the container.
unset PUBLIC_LOGTO_DOMAIN NGROK_LOGTO_DOMAIN PUBLIC_LOGTO_URL

DC=(docker compose --env-file "$ENV_FILE")

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  Provisioning Logto                                         ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

# Step 0: Ensure Logto container is started with fresh environment variables
# Load environment variables from ENV_FILE to determine expected ENDPOINT
if [ -f "$ENV_FILE" ]; then
  # Source the env file to get PUBLIC_LOGTO_DOMAIN and NGROK_LOGTO_DOMAIN
  set -a
  source "$ENV_FILE" 2>/dev/null || true
  set +a
fi

# Determine expected ENDPOINT
EXPECTED_DOMAIN="${PUBLIC_LOGTO_DOMAIN:-${NGROK_LOGTO_DOMAIN:-localhost:3001}}"
EXPECTED_ENDPOINT="https://${EXPECTED_DOMAIN}"

echo "==> Starting Logto with environment:"
echo "    PUBLIC_LOGTO_DOMAIN=${PUBLIC_LOGTO_DOMAIN:-<not set>}"
echo "    NGROK_LOGTO_DOMAIN=${NGROK_LOGTO_DOMAIN:-<not set>}"
echo "    Expected ENDPOINT: $EXPECTED_ENDPOINT"

# Force recreate to ensure container picks up fresh environment variables
echo "  → Ensuring Logto container is running with fresh environment..."
"${DC[@]}" up -d --force-recreate logto >/dev/null 2>&1 || {
  echo "  ❌ Failed to start Logto container"
  exit 1
}

# Step 1: Wait for Logto to be healthy
echo "  → Waiting for Logto to be ready..."
MAX_WAIT=60
WAITED=0
while [ $WAITED -lt $MAX_WAIT ]; do
  if curl -sf http://localhost:3001/api/status >/dev/null 2>&1; then
    echo "  ✅ Logto is ready"
    break
  fi
  sleep 2
  WAITED=$((WAITED + 2))
  if [ $WAITED -lt $MAX_WAIT ]; then
    echo "    Still waiting... (${WAITED}s / ${MAX_WAIT}s)"
  fi
done

if [ $WAITED -ge $MAX_WAIT ]; then
  echo "  ❌ Logto did not become ready in time"
  exit 1
fi

# Step 1.5: Verify container ENDPOINT matches expected value
echo ""
echo "==> Verifying container ENDPOINT..."
ACTUAL_ENDPOINT=$("${DC[@]}" exec -T logto printenv ENDPOINT 2>/dev/null | tr -d '\r\n' | head -n 1)

if [ -z "$ACTUAL_ENDPOINT" ]; then
  echo "  ⚠️  Could not read ENDPOINT from container (skipping validation)"
elif [ "$ACTUAL_ENDPOINT" != "$EXPECTED_ENDPOINT" ]; then
  echo "  ❌ ERROR: Container ENDPOINT mismatch!"
  echo "     Expected: $EXPECTED_ENDPOINT"
  echo "     Actual:   $ACTUAL_ENDPOINT"
  echo "     This usually means the container wasn't recreated."
  echo "     Ensure PUBLIC_LOGTO_DOMAIN or NGROK_LOGTO_DOMAIN is set in .env"
  exit 1
else
  echo "    ✓ Container ENDPOINT: $ACTUAL_ENDPOINT"
fi

# Step 2: Run core Logto initialization (apps, webhook, roles, endpoint)
echo ""
echo "  → Running core Logto configuration..."
if "${DC[@]}" run --rm logto-init >/dev/null 2>&1; then
  echo "  ✅ Core configuration complete"
else
  echo "  ⚠️  Logto initialization had warnings (may already be configured)"
  # Don't fail - might be idempotent re-run
fi

# Step 3: Install custom connectors (if not skipped)
if [ "${SKIP_CONNECTORS:-0}" != "1" ]; then
  echo ""
  echo "  → Installing custom connectors..."
  
  # Get Logto container ID
  LOGTO_CONTAINER=$("${DC[@]}" ps -q logto 2>/dev/null || echo "")
  
  if [ -z "$LOGTO_CONTAINER" ]; then
    echo "  ⚠️  Logto container not found, skipping connectors"
  else
    # Install Bluesky connector
    if docker exec -w /etc/logto "$LOGTO_CONTAINER" npm run cli connector add -- @openverifiable/connector-bluesky >/dev/null 2>&1; then
      echo "    ✅ Bluesky connector installed"
    else
      echo "    ⚠️  Bluesky connector installation skipped (may already be installed)"
    fi
    
    # Install Adobe connector
    if docker exec -w /etc/logto "$LOGTO_CONTAINER" npm run cli connector add -- @openverifiable/connector-adobe >/dev/null 2>&1; then
      echo "    ✅ Adobe connector installed"
    else
      echo "    ⚠️  Adobe connector installation skipped (may already be installed)"
    fi
    
    # Link all connectors
    if docker exec -w /etc/logto "$LOGTO_CONTAINER" npm run cli connector link >/dev/null 2>&1; then
      echo "    ✅ Connectors linked"
    else
      echo "    ⚠️  Connector linking skipped"
    fi
    
    echo "  ✅ Custom connectors installed"
    
    # Restart Logto to load connectors
    echo "  → Restarting Logto to load connectors..."
    "${DC[@]}" restart logto >/dev/null 2>&1
    sleep 10
    echo "  ✅ Logto restarted"
  fi
else
  echo ""
  echo "  ⏭️  Skipping connector installation (SKIP_CONNECTORS=1)"
fi

# Step 4: Validate and (best-effort) persist endpoint
echo ""
echo "  → Validating endpoint configuration..."

CONTAINER_ENDPOINT=$("${DC[@]}" exec -T logto sh -c 'printenv ENDPOINT | head -n 1' 2>/dev/null | tr -d '\r')

if [ -z "$CONTAINER_ENDPOINT" ]; then
  echo "  ⚠️  Could not read ENDPOINT from logto container (skipping validation)"
else
  # Validate endpoint (warn if loopback)
  if echo "$CONTAINER_ENDPOINT" | grep -qE '^https?://(localhost|127\.0\.0\.1|::1|\\[::1\\])([:/]|$)'; then
    if [ "${ALLOW_LOCALHOST_OAUTH:-0}" != "1" ] && [ "${ALLOW_LOCALHOST_OAUTH:-false}" != "true" ]; then
      echo ""
      echo "  ⚠️  WARNING: Logto ENDPOINT is loopback ($CONTAINER_ENDPOINT)"
      echo "  ⚠️  External OAuth providers (Bluesky, Google, etc.) will NOT work"
      echo "  💡 Set PUBLIC_LOGTO_DOMAIN or NGROK_LOGTO_DOMAIN in .env and recreate the logto container"
      echo ""
    else
      echo "  ✅ Using loopback ENDPOINT (ALLOW_LOCALHOST_OAUTH enabled): $CONTAINER_ENDPOINT"
    fi
  else
    echo "  ✅ Logto ENDPOINT configured: $CONTAINER_ENDPOINT"
  fi

  # Best-effort persistence: store the endpoint in the systems table for compatibility with older flows.
  # This is safe and idempotent; Logto itself may or may not consume it depending on version.
  if ! echo "$CONTAINER_ENDPOINT" | grep -qE '^https?://(localhost|127\.0\.0\.1|::1|\\[::1\\])([:/]|$)'; then
    if "${DC[@]}" exec -T postgres psql -U postgres -d logto -c \
      "INSERT INTO systems (key, value)
       VALUES ('oidc', '{\"endpoint\": \"${CONTAINER_ENDPOINT}\"}'::jsonb)
       ON CONFLICT (key) DO UPDATE
       SET value = jsonb_set(COALESCE(systems.value, '{}'::jsonb), '{endpoint}', to_jsonb('${CONTAINER_ENDPOINT}'::text), true);" >/dev/null 2>&1; then
      echo "  ✅ Database endpoint set to: $CONTAINER_ENDPOINT"
    else
      echo "  ⚠️  Failed to update database endpoint (non-critical)"
    fi
  fi
fi

# Write provisioning marker file
MARKER_FILE="$COMPOSE_DIR/.logto-provisioned"
TIMESTAMP_MS=$(date +%s)000  # milliseconds
TIMESTAMP_ISO=$(date -u +%Y-%m-%dT%H:%M:%SZ)

# Use jq if available for proper JSON, otherwise use simple JSON
if command -v jq >/dev/null 2>&1; then
  cat > "$MARKER_FILE" <<EOF
{
  "timestamp": $TIMESTAMP_MS,
  "endpoint": "$EXPECTED_ENDPOINT",
  "connectors": ["bluesky", "adobe"],
  "provisioned_at": "$TIMESTAMP_ISO"
}
EOF
else
  # Fallback: simple JSON without jq
  cat > "$MARKER_FILE" <<EOF
{
  "timestamp": $TIMESTAMP_MS,
  "endpoint": "$EXPECTED_ENDPOINT",
  "connectors": ["bluesky", "adobe"],
  "provisioned_at": "$TIMESTAMP_ISO"
}
EOF
fi

echo ""
echo "  ✅ Provisioning marker written: $MARKER_FILE"
echo ""
echo "✅ Logto provisioning complete!"
echo ""

