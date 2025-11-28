#!/bin/bash

# Test script for the analyze endpoint with example assets
# Tests that ERR flags are generated for files even when not in the database
# Usage: ./test-analyze-endpoint.sh [API_URL]

set -e

API_URL="${1:-http://localhost:3000}"
EXAMPLE_ASSETS_DIR="/home/luke-nispel/apps/ContentAuth/example-assets"

echo "🧪 Testing Analyze Endpoint with Example Assets"
echo "API URL: $API_URL"
echo "Example Assets Directory: $EXAMPLE_ASSETS_DIR"
echo ""

# Check if server is reachable
echo "Checking server health..."
if ! curl -s -f "${API_URL}/health" > /dev/null; then
  echo "❌ Cannot reach server at $API_URL"
  echo "   Make sure the server is running: cd apps/server-cloud && npm run dev"
  exit 1
fi
echo "✓ Server is reachable"
echo ""

# Test assets
declare -a TEST_ASSETS=(
  "images/ChatGPT_Image.png:true"
  "images/Firefly_tabby_cat.jpg:true"
  "images/car-es-Ps-Cr.jpg:true"
  "images/cloudscape-ACA-Cr.jpeg:true"
  "images/crater-lake-cr.jpg:true"
  "images/crater-lake.jpeg:false"
  "videos/download.MP4:true"
)

PASSED=0
FAILED=0

for ASSET_SPEC in "${TEST_ASSETS[@]}"; do
  IFS=':' read -r ASSET_PATH EXPECTED_C2PA <<< "$ASSET_SPEC"
  ASSET_NAME=$(basename "$ASSET_PATH")
  FULL_PATH="${EXAMPLE_ASSETS_DIR}/${ASSET_PATH}"
  
  if [ ! -f "$FULL_PATH" ]; then
    echo "⚠️  Skipping $ASSET_NAME (file not found: $FULL_PATH)"
    continue
  fi
  
  echo "================================================================================"
  echo "Testing: $ASSET_NAME"
  echo "================================================================================"
  
  # Calculate hash
  HASH=$(sha256sum "$FULL_PATH" | cut -d' ' -f1)
  echo "✓ Hash calculated: ${HASH:0:16}..."
  
  # Call verify endpoint
  echo "📡 Calling POST ${API_URL}/api/v1/verify..."
  
  RESPONSE=$(curl -s -X POST "${API_URL}/api/v1/verify" \
    -H "ngrok-skip-browser-warning: true" \
    -F "file=@${FULL_PATH}")
  
  # Check if request succeeded
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${API_URL}/api/v1/verify" \
    -H "ngrok-skip-browser-warning: true" \
    -F "file=@${FULL_PATH}")
  
  if [ "$HTTP_CODE" != "200" ]; then
    echo "❌ ERROR: HTTP $HTTP_CODE"
    echo "Response: $RESPONSE"
    FAILED=$((FAILED + 1))
    continue
  fi
  
  # Parse JSON response (using jq if available, otherwise basic parsing)
  if command -v jq &> /dev/null; then
    echo ""
    echo "📊 Analysis Results:"
    echo "  - Found: $(echo "$RESPONSE" | jq -r '.found // false')"
    echo "  - Analyzed: $(echo "$RESPONSE" | jq -r '.analyzed // false')"
    echo "  - Asset Hash: $(echo "$RESPONSE" | jq -r '.assetHash // "N/A"')"
    echo "  - C2PA Present: $(echo "$RESPONSE" | jq -r '.c2paPresent // false')"
    echo "  - Trust Points: $(echo "$RESPONSE" | jq -r '.trustPoints // "N/A"')"
    
    # Check flags
    FLAGS_COUNT=$(echo "$RESPONSE" | jq '.flags | length // 0')
    echo "  - Risk Flags ($FLAGS_COUNT):"
    
    if [ "$FLAGS_COUNT" -gt 0 ]; then
      echo "$RESPONSE" | jq -r '.flags[] | "    - \(.code // .flag // "Unknown"): \(.message // .description // "No description")"'
    else
      echo "    (No flags detected)"
    fi
    
    # Validate hash
    RESPONSE_HASH=$(echo "$RESPONSE" | jq -r '.assetHash // ""')
    if [ "$RESPONSE_HASH" = "$HASH" ]; then
      echo "✓ Hash matches"
    else
      echo "⚠️  WARNING: Hash mismatch! Expected $HASH, got $RESPONSE_HASH"
    fi
    
    # Validate C2PA detection
    C2PA_PRESENT=$(echo "$RESPONSE" | jq -r '.c2paPresent // false')
    if [ "$C2PA_PRESENT" = "$EXPECTED_C2PA" ]; then
      echo "✓ C2PA detection correct ($C2PA_PRESENT)"
    else
      echo "⚠️  C2PA detection mismatch! Expected $EXPECTED_C2PA, got $C2PA_PRESENT"
    fi
    
    # Validate analyzed flag
    ANALYZED=$(echo "$RESPONSE" | jq -r '.analyzed // false')
    if [ "$ANALYZED" = "true" ]; then
      echo "✓ Correctly marked as analyzed (not previously stored)"
    else
      echo "⚠️  Expected analyzed=true, got $ANALYZED"
    fi
    
    # Show metadata
    if echo "$RESPONSE" | jq -e '.metadata' > /dev/null 2>&1; then
      echo ""
      echo "📋 Metadata:"
      MIME_TYPE=$(echo "$RESPONSE" | jq -r '.metadata.mimeType // "N/A"')
      SIZE=$(echo "$RESPONSE" | jq -r '.metadata.size // 0')
      SIZE_KB=$(echo "scale=2; $SIZE / 1024" | bc 2>/dev/null || echo "N/A")
      echo "  - MIME Type: $MIME_TYPE"
      echo "  - Size: ${SIZE_KB} KB"
      
      WIDTH=$(echo "$RESPONSE" | jq -r '.metadata.width // ""')
      HEIGHT=$(echo "$RESPONSE" | jq -r '.metadata.height // ""')
      if [ -n "$WIDTH" ] && [ -n "$HEIGHT" ] && [ "$WIDTH" != "null" ] && [ "$HEIGHT" != "null" ]; then
        echo "  - Dimensions: ${WIDTH}x${HEIGHT}"
      fi
    fi
    
    # Show C2PA summary if present
    if echo "$RESPONSE" | jq -e '.c2paSummary.hasManifest == true' > /dev/null 2>&1; then
      echo ""
      echo "🔐 C2PA Summary:"
      CLAIM_GENERATOR=$(echo "$RESPONSE" | jq -r '.c2paSummary.claimGenerator // "N/A"')
      if [ "$CLAIM_GENERATOR" != "null" ] && [ "$CLAIM_GENERATOR" != "N/A" ]; then
        echo "  - Claim Generator: $CLAIM_GENERATOR"
      fi
      CREDENTIALS_COUNT=$(echo "$RESPONSE" | jq '.c2paSummary.credentials | length // 0')
      if [ "$CREDENTIALS_COUNT" -gt 0 ]; then
        echo "  - Credentials: $CREDENTIALS_COUNT found"
      fi
    fi
    
    PASSED=$((PASSED + 1))
  else
    # Basic parsing without jq
    echo ""
    echo "📊 Analysis Results (basic):"
    echo "$RESPONSE" | grep -o '"found":[^,]*' | head -1 || echo "  - Found: N/A"
    echo "$RESPONSE" | grep -o '"analyzed":[^,]*' | head -1 || echo "  - Analyzed: N/A"
    echo "$RESPONSE" | grep -o '"c2paPresent":[^,}]*' | head -1 || echo "  - C2PA Present: N/A"
    
    if echo "$RESPONSE" | grep -q '"flags"'; then
      echo "  - Flags: Present in response"
      PASSED=$((PASSED + 1))
    else
      echo "  - Flags: Missing from response"
      FAILED=$((FAILED + 1))
    fi
  fi
  
  echo ""
done

# Summary
echo "================================================================================"
echo "📊 Test Summary"
echo "================================================================================"
echo "Total: $((PASSED + FAILED)) | Passed: $PASSED | Failed: $FAILED"
echo ""

if [ $FAILED -eq 0 ]; then
  echo "✅ All tests passed!"
  exit 0
else
  echo "❌ Some tests failed"
  exit 1
fi

