#!/bin/bash
# Test script to verify typecheck works locally
# This simulates what happens in CI

set -e

echo "🧹 Cleaning build artifacts..."
rm -rf packages/*/dist

echo "📦 Installing dependencies..."
pnpm install --frozen-lockfile

echo "🔨 Building dependencies first..."
pnpm --filter @ove/hashicorp-vault build
# Verify build output exists
if [ ! -f "packages/ove-hashicorp-vault/dist/index.js" ]; then
  echo "❌ Build failed - dist/index.js not found"
  exit 1
fi

echo "✅ Running typecheck..."
pnpm typecheck

echo ""
echo "✅ All typechecks passed!"
echo ""
echo "To test the full CI workflow locally:"
echo "  1. pnpm install"
echo "  2. pnpm lint"
echo "  3. pnpm typecheck"
echo "  4. pnpm build"
echo "  5. pnpm test"

