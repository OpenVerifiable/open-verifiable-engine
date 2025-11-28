#!/bin/bash
# Script to check test coverage across all packages

echo "=== Open Verifiable Engine - Test Coverage Summary ==="
echo ""
echo "Checking coverage for each package..."
echo ""

cd "$(dirname "$0")"

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Function to check coverage for a package
check_package_coverage() {
    local package_dir=$1
    local package_name=$2
    
    if [ ! -d "$package_dir" ]; then
        return
    fi
    
    echo "📦 Checking $package_name..."
    cd "$package_dir" 2>/dev/null || return
    
    # Run tests with coverage and capture output
    local output=$(npm test -- --coverage --reporter=default 2>&1)
    
    # Extract coverage metrics
    local coverage=$(echo "$output" | grep -A 20 "Coverage report from v8" | grep "All files" | head -1)
    
    if [ -n "$coverage" ]; then
        echo "$coverage"
        # Check if coverage meets 80% threshold
        local stmts=$(echo "$coverage" | awk '{print $3}')
        local branches=$(echo "$coverage" | awk '{print $4}')
        local funcs=$(echo "$coverage" | awk '{print $5}')
        local lines=$(echo "$coverage" | awk '{print $6}')
        
        # Remove % sign and compare
        stmts_num=${stmts%?}
        branches_num=${branches%?}
        funcs_num=${funcs%?}
        lines_num=${lines%?}
        
        if (( $(echo "$stmts_num >= 80" | bc -l) )); then
            echo -e "${GREEN}✅ Statements: $stmts${NC}"
        else
            echo -e "${YELLOW}⚠️  Statements: $stmts (target: 80%)${NC}"
        fi
        
        if (( $(echo "$branches_num >= 80" | bc -l) )); then
            echo -e "${GREEN}✅ Branches: $branches${NC}"
        else
            echo -e "${YELLOW}⚠️  Branches: $branches (target: 80%)${NC}"
        fi
        
        if (( $(echo "$funcs_num >= 80" | bc -l) )); then
            echo -e "${GREEN}✅ Functions: $funcs${NC}"
        else
            echo -e "${YELLOW}⚠️  Functions: $funcs (target: 80%)${NC}"
        fi
        
        if (( $(echo "$lines_num >= 80" | bc -l) )); then
            echo -e "${GREEN}✅ Lines: $lines${NC}"
        else
            echo -e "${YELLOW}⚠️  Lines: $lines (target: 80%)${NC}"
        fi
    else
        echo -e "${RED}❌ No coverage data found${NC}"
    fi
    
    echo ""
    cd - > /dev/null
}

# Check each package
check_package_coverage "packages/ove-dlr-core" "@open-verifiable/core"
check_package_coverage "packages/ove-c2pa" "@ove/c2pa"
check_package_coverage "packages/ove-risk" "@ove/risk"
check_package_coverage "packages/ove-schemas" "@ove/schemas"
check_package_coverage "packages/ove-storage" "@ove/storage"
check_package_coverage "packages/ove-vc" "@ove/vc"
check_package_coverage "packages/ove-engine-core" "@ove/engine-core"
check_package_coverage "packages/ove-cli" "@openverifiable/ove-cli"
check_package_coverage "packages/ove-studio-client" "@ove/studio-client"

echo "=== Coverage Check Complete ==="

