#!/bin/bash
# Helper script to replace existing certificates with new RSA certificates
# Usage: ./scripts/replace-certs.sh [API_KEY]

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PACKAGE_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PACKAGE_ROOT"

echo "🔄 Replacing RSA certificates..."
echo ""

# Check if API key is provided as argument or environment variable
if [ -n "$1" ]; then
  export C2PA_API_KEY="$1"
elif [ -z "$C2PA_API_KEY" ]; then
  echo "❌ Error: C2PA_API_KEY not provided"
  echo ""
  echo "Usage:"
  echo "  $0 <API_KEY>"
  echo "  or"
  echo "  C2PA_API_KEY=your_key $0"
  echo ""
  echo "Optional environment variables:"
  echo "  C2PA_CN=CommonName (default: OpenVerifiable)"
  echo "  C2PA_ORG=Organization (default: OVE)"
  echo "  C2PA_COUNTRY=CountryCode (default: US)"
  echo "  C2PA_PRODUCT_ID=UUID (default: auto-generated)"
  echo ""
  exit 1
fi

# Set force replace flag
export C2PA_FORCE_REPLACE=true

# Run the setup script
node scripts/setup-python-deps.js

echo ""
echo "✅ Certificate replacement complete!"







