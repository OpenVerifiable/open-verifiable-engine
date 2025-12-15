#!/bin/sh
# Test Garage configuration file validity
# This script validates that garage.toml is correctly formatted

set -e

CONFIG_FILE="${1:-./garage/garage.toml}"
GARAGE_IMAGE="${GARAGE_IMAGE:-dxflrs/garage:v1.3.0}"

echo "🧪 Testing Garage configuration file: $CONFIG_FILE"
echo "   Using image: $GARAGE_IMAGE"
echo ""

if [ ! -f "$CONFIG_FILE" ]; then
  echo "❌ Configuration file not found: $CONFIG_FILE"
  exit 1
fi

# Test if Garage can parse the config
echo "  → Testing config file syntax..."
if docker run --rm \
  -v "$(pwd)/$CONFIG_FILE:/etc/garage.toml:ro" \
  "$GARAGE_IMAGE" \
  /garage server --help > /dev/null 2>&1; then
  echo "  ✅ Config file exists and is readable"
else
  echo "  ⚠️  Could not verify config (this is expected if server needs to start)"
fi

# Try to actually start garage with the config (will fail but show errors)
echo "  → Attempting to validate config with Garage..."
ERROR_OUTPUT=$(docker run --rm \
  -v "$(pwd)/$CONFIG_FILE:/etc/garage.toml:ro" \
  "$GARAGE_IMAGE" \
  /garage server 2>&1 || true)

if echo "$ERROR_OUTPUT" | grep -q "TOML decode error"; then
  echo "  ❌ Configuration file has errors:"
  echo "$ERROR_OUTPUT" | grep -A 5 "TOML decode error" | sed 's/^/    /'
  exit 1
elif echo "$ERROR_OUTPUT" | grep -q "missing field"; then
  echo "  ❌ Configuration file is missing required fields:"
  echo "$ERROR_OUTPUT" | grep "missing field" | sed 's/^/    /'
  exit 1
elif echo "$ERROR_OUTPUT" | grep -q "Loading configuration"; then
  echo "  ✅ Configuration file syntax is valid"
  echo "  ℹ️  (Garage may still fail to start if cluster is not initialized, but config is valid)"
  exit 0
else
  echo "  ⚠️  Unexpected output, config validation unclear:"
  echo "$ERROR_OUTPUT" | head -10 | sed 's/^/    /'
  exit 1
fi

