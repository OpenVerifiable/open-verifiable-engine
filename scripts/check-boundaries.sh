#!/bin/bash
set -e

echo "🔍 Checking OVE/OriginVault boundaries..."

# Check OVE packages for OriginVault references
# (This is already done in the workflow, but we check again for completeness)
echo "Checking packages/ for OriginVault contamination..."
matches=$(grep -r "originvault\|OriginVault" packages/ \
  --exclude-dir=node_modules \
  --exclude-dir=dist \
  --exclude-dir=coverage \
  --exclude="*.md" \
  --exclude="*.jpg" \
  --exclude="*.jpeg" \
  --exclude="*.png" \
  --exclude="*.gif" \
  --exclude="*.pdf" \
  --exclude="*.zip" \
  --exclude="*.bin" \
  2>/dev/null | grep -v "binary file" || true)

if [ -n "$matches" ]; then
  echo "❌ FAIL: OriginVault references found in OVE packages"
  echo "$matches"
  echo "See ADR-087 for boundary rules"
  exit 1
fi

# Check for product concept leaks (exclude tests, docs, examples)
echo "Checking for product concepts..."
product_matches=$(grep -r "newsroom\|contributor\|creator" packages/ \
  --exclude-dir=node_modules \
  --exclude-dir=dist \
  --exclude-dir=coverage \
  --exclude="*.test.ts" \
  --exclude="*.spec.ts" \
  --exclude="*.md" \
  --exclude-dir=__tests__ \
  --exclude-dir=examples \
  2>/dev/null | grep -v "binary file" || true)

if [ -n "$product_matches" ]; then
  echo "⚠️  WARNING: Product concepts in infrastructure code"
  echo "$product_matches"
  echo "Consider generic Entity terminology (ADR-001)"
  # Don't fail, just warn
fi

# Check import directions - OVE must not import OriginVault packages
echo "Checking import boundaries..."
import_matches=$(grep -r "@originvault/" packages/ \
  --exclude-dir=node_modules \
  --exclude-dir=dist \
  --exclude-dir=coverage \
  2>/dev/null | grep -v "binary file" || true)

if [ -n "$import_matches" ]; then
  echo "❌ FAIL: OVE importing OriginVault packages"
  echo "$import_matches"
  echo "Dependency direction must be: OriginVault → OVE (not reverse)"
  exit 1
fi

echo "✅ Boundary checks passed"





