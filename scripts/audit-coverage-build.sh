#!/bin/bash
# Quick audit script for coverage and build status

set -e

cd "$(dirname "$0")/.."

echo "=== Open Verifiable Engine - Quick Audit ==="
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 1. Check build status
echo -e "${BLUE}📦 Build Status${NC}"
echo "Running build..."
if pnpm build 2>&1 | grep -q "ERROR"; then
    echo -e "${RED}❌ Build failures detected${NC}"
    pnpm build 2>&1 | grep "ERROR\|error\|failed" | head -5
else
    echo -e "${GREEN}✅ Build successful${NC}"
fi
echo ""

# 2. Check test status
echo -e "${BLUE}🧪 Test Status${NC}"
if pnpm test 2>&1 | grep -q "failed\|FAIL"; then
    echo -e "${RED}❌ Test failures detected${NC}"
    pnpm test 2>&1 | grep -A 3 "failed\|FAIL" | head -10
else
    echo -e "${GREEN}✅ All tests passing${NC}"
fi
echo ""

# 3. Build sizes
echo -e "${BLUE}📊 Build Sizes${NC}"
echo "Package build outputs:"
du -sh packages/*/dist apps/*/dist 2>/dev/null | sort -h | while read size path; do
    pkg=$(basename $(dirname $path))
    if [[ $size == *"M"* ]]; then
        echo -e "${YELLOW}  $pkg: $size${NC}"
    else
        echo -e "${GREEN}  $pkg: $size${NC}"
    fi
done
echo ""

# 4. Coverage configuration check
echo -e "${BLUE}📈 Coverage Configuration${NC}"
packages_with_coverage=0
packages_without_coverage=0

for pkg in packages/* apps/*; do
    if [ -f "$pkg/vitest.config.ts" ]; then
        if grep -q "thresholds" "$pkg/vitest.config.ts" 2>/dev/null; then
            packages_with_coverage=$((packages_with_coverage + 1))
            echo -e "${GREEN}  ✅ $(basename $pkg) - has thresholds${NC}"
        else
            packages_without_coverage=$((packages_without_coverage + 1))
            echo -e "${YELLOW}  ⚠️  $(basename $pkg) - no thresholds${NC}"
        fi
    fi
done

echo ""
echo "Summary:"
echo "  Packages with coverage thresholds: $packages_with_coverage"
echo "  Packages without coverage thresholds: $packages_without_coverage"
echo ""

# 5. Node modules sizes
echo -e "${BLUE}📦 Node Modules Sizes${NC}"
echo "Largest node_modules:"
du -sh node_modules packages/*/node_modules apps/*/node_modules 2>/dev/null | sort -h | tail -5
echo ""

# 6. Source code stats
echo -e "${BLUE}📝 Source Code Statistics${NC}"
ts_files=$(find packages apps -name "*.ts" -not -path "*/node_modules/*" -not -path "*/dist/*" 2>/dev/null | wc -l)
tsx_files=$(find packages apps -name "*.tsx" -not -path "*/node_modules/*" -not -path "*/dist/*" 2>/dev/null | wc -l)
test_files=$(find packages apps -name "*.test.ts" -o -name "*.spec.ts" 2>/dev/null | wc -l)

echo "  TypeScript files: $ts_files"
echo "  TSX files: $tsx_files"
echo "  Test files: $test_files"
echo ""

echo "=== Audit Complete ==="
echo ""
echo "For detailed analysis, see: COVERAGE_BUILD_AUDIT.md"



