#!/bin/bash
# Comprehensive C2PA Trust History Test
# Tests all example images through the production API

API_URL="https://api.openverifiable.org"
EXAMPLES_DIR="/home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/examples"
OUTPUT_DIR="/tmp/c2pa-test-results"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

mkdir -p "$OUTPUT_DIR"

echo -e "${GREEN}╔════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   C2PA Trust History Validation Test Suite           ║${NC}"
echo -e "${GREEN}║   API: ${API_URL}${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════╝${NC}\n"

# Test images
declare -a images=(
    "verified-cred-not-watermarked.png"
    "unverfied-cred-not-watermarked.jpg"
    "invalid-cred.png"
    "cred-chain-2-valid-1watermarked-1st-ai-generated.png"
    "cred-chain-3-valid-watermarked-1st-invalid.png"
)

test_image() {
    local image_name=$1
    local image_path="${EXAMPLES_DIR}/${image_name}"
    local output_file="${OUTPUT_DIR}/signed-${image_name}"
    local validation_json="${OUTPUT_DIR}/validation-${image_name}.json"
    
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}📄 Testing: ${image_name}${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"
    
    if [ ! -f "$image_path" ]; then
        echo -e "${RED}❌ File not found: ${image_path}${NC}\n"
        return 1
    fi
    
    # Step 1: Check original credentials
    echo -e "${YELLOW}1️⃣  Checking ORIGINAL credentials...${NC}"
    curl -s -X POST "${API_URL}/v1/validate" \
        -F "file=@${image_path}" > "$validation_json.original"
    
    local original_has_manifest=$(jq -r '.hasManifest' "$validation_json.original")
    local original_valid=$(jq -r '.valid' "$validation_json.original")
    local original_signer=$(jq -r '.signer.organization // "N/A"' "$validation_json.original")
    
    echo -e "   Has Manifest: ${original_has_manifest}"
    echo -e "   Valid: ${original_valid}"
    echo -e "   Signer: ${original_signer}"
    
    if [ "$original_has_manifest" = "true" ]; then
        # Show history
        local history_count=$(jq '.summary.history | length' "$validation_json.original")
        echo -e "${CYAN}   📜 Trust History (${history_count} entries):${NC}"
        jq -r '.summary.history[] | "      • \(.title // "Untitled") - \(.format) - \(.relationship)"' "$validation_json.original"
        
        # Show claims
        local claims_count=$(jq '.summary.claims | length' "$validation_json.original")
        echo -e "${CYAN}   🔍 Claims (${claims_count} entries):${NC}"
        jq -r '.summary.claims[] | "      • \(.label)"' "$validation_json.original"
    else
        echo -e "${YELLOW}   ℹ️  No existing manifest${NC}"
    fi
    echo ""
    
    # Step 2: Sign with our server
    echo -e "${YELLOW}2️⃣  Signing with Open Verifiable Engine...${NC}"
    local sign_start=$(date +%s.%N)
    curl -s -X POST "${API_URL}/v1/sign" \
        -F "file=@${image_path}" \
        -o "$output_file" 2>&1 | head -3
    local sign_end=$(date +%s.%N)
    local sign_time=$(echo "$sign_end - $sign_start" | bc)
    
    if [ -f "$output_file" ]; then
        local orig_size=$(du -h "$image_path" | cut -f1)
        local new_size=$(du -h "$output_file" | cut -f1)
        echo -e "   Original size: ${orig_size}"
        echo -e "   Signed size: ${new_size}"
        echo -e "   Time: ${sign_time}s"
        echo -e "${GREEN}   ✅ Signed successfully${NC}"
    else
        echo -e "${RED}   ❌ Signing failed${NC}\n"
        return 1
    fi
    echo ""
    
    # Step 3: Validate signed image
    echo -e "${YELLOW}3️⃣  Validating SIGNED image...${NC}"
    curl -s -X POST "${API_URL}/v1/validate" \
        -F "file=@${output_file}" > "$validation_json"
    
    local has_manifest=$(jq -r '.hasManifest' "$validation_json")
    local valid=$(jq -r '.valid' "$validation_json")
    local signer=$(jq -r '.signer.organization // "N/A"' "$validation_json")
    
    echo -e "   Has Manifest: ${has_manifest}"
    echo -e "   Valid: ${valid}"
    echo -e "   Signer: ${signer}"
    
    if [ "$has_manifest" = "true" ] && [ "$valid" = "true" ]; then
        echo -e "${GREEN}   ✅ Validation successful${NC}"
        
        # Show complete trust history
        echo -e "\n${CYAN}   📜 COMPLETE TRUST HISTORY:${NC}"
        local history_count=$(jq '.summary.history | length' "$validation_json")
        echo -e "   ${CYAN}Found ${history_count} entries in provenance chain:${NC}\n"
        
        jq -r '.summary.history[] | "      \u001b[36m▶\u001b[0m Title: \(.title // "Untitled")\n        Format: \(.format)\n        Relationship: \(.relationship)\n        Instance ID: \(.instance_id)\n"' "$validation_json"
        
        # Show actions/edits
        echo -e "${CYAN}   🔨 ACTIONS RECORDED:${NC}"
        jq -r '.summary.claims[] | select(.label == "c2pa.actions.v2") | .data.actions[] | "      • \(.action): \(.description // .parameters | tostring)"' "$validation_json"
        echo ""
        
        # Compare original vs signed
        if [ "$original_has_manifest" = "true" ]; then
            echo -e "${CYAN}   🔄 TRUST CHAIN COMPARISON:${NC}"
            echo -e "   Original entries: $(jq '.summary.history | length' "$validation_json.original")"
            echo -e "   After signing: ${history_count}"
            echo -e "   New entries added: $((history_count - $(jq '.summary.history | length' "$validation_json.original")))"
            echo ""
        fi
        
    else
        echo -e "${RED}   ❌ Validation failed${NC}"
        echo -e "   Details:"
        jq '.' "$validation_json"
    fi
    
    echo -e "\n${GREEN}✓ Test complete for ${image_name}${NC}\n"
}

# Test all images
for image in "${images[@]}"; do
    test_image "$image"
    echo ""
done

# Summary
echo -e "${GREEN}╔════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   Test Suite Complete                                  ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════╝${NC}\n"

echo -e "${BLUE}📊 Results saved to: ${OUTPUT_DIR}${NC}"
echo -e "${BLUE}🔍 View detailed validation JSON:${NC}"
ls -lh "$OUTPUT_DIR"/*.json | awk '{print "   " $9 " (" $5 ")"}'

echo -e "\n${CYAN}📝 To view full validation details:${NC}"
echo -e "   jq . ${OUTPUT_DIR}/validation-*.json"

echo -e "\n${CYAN}🎨 Signed images available at:${NC}"
echo -e "   ${OUTPUT_DIR}/signed-*"

