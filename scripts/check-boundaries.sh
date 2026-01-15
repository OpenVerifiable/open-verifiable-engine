#!/bin/bash
set -e

echo "🔍 Checking OVE/OriginVault boundaries..."

# Check OVE packages for OriginVault references
echo "Checking packages/ for contamination..."
if grep -r "originvault\|OriginVault" packages/ --exclude-dir=node_modules --exclude-dir=dist 2>/dev/null; then
  echo "❌ FAIL: OriginVault references found in OVE packages"
  echo "See ADR-087 for boundary rules"
  exit 1
fi

# Check for product concept leaks (exclude tests, docs, examples)
echo "Checking for product concepts..."
if grep -r "newsroom\|contributor\|creator\|vault.*product" packages/**/*.ts \
  --exclude="*.test.ts" \
  --exclude="*.md" \
  --exclude-dir=__tests__ \
  --exclude-dir=node_modules \
  --exclude-dir=dist 2>/dev/null; then
  echo "⚠️  WARNING: Product concepts in infrastructure code"
  echo "Consider generic Entity terminology (ADR-001)"
fi

# Check import directions
echo "Checking import boundaries..."
if grep -r "@originvault/" packages/ --exclude-dir=node_modules --exclude-dir=dist 2>/dev/null; then
  echo "❌ FAIL: OVE importing OriginVault packages"
  echo "Dependency direction must be: OriginVault → OVE (not reverse)"
  exit 1
fi

echo "✅ Boundary checks passed"


