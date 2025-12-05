#!/usr/bin/env python3
"""
PDF Signing Script for @ove/c2pa
This script wraps c2pie functionality to sign PDF files with C2PA manifests.
It is called from the TypeScript signer when handling PDF files.
"""

import argparse
import hashlib
import json
import struct
import sys
from pathlib import Path

try:
    from c2pie.interface import (
        c2pie_EmplaceManifest,
        c2pie_GenerateHashDataAssertion,
        c2pie_GenerateManifest,
        c2pie_GenerateTrustmarkSoftBinding,
    )
    from c2pie.c2pa.assertion import ActionsAssertion
    from c2pie.c2pa_injection.pdf_injection import extract_existing_manifest_from_pdf, remove_existing_manifest_from_pdf
    from c2pie.utils.content_types import C2PA_ContentTypes
except ImportError as e:
    print(f"ERROR: c2pie is not installed. Please install it with: pip install c2pie", file=sys.stderr)
    sys.exit(1)


def load_manifest_options(manifest_json_path: Path) -> dict:
    """Load manifest options from JSON file."""
    try:
        with open(manifest_json_path, 'r') as f:
            return json.load(f)
    except Exception as e:
        print(f"ERROR: Failed to load manifest options: {e}", file=sys.stderr)
        sys.exit(1)


def sign_pdf(
    input_path: Path,
    output_path: Path,
    key_path: Path,
    cert_path: Path,
    manifest_json_path: Path,
    tsa_url: str | None = None,
) -> None:
    """Sign a PDF file with a C2PA manifest using c2pie."""
    
    # Load the PDF file
    try:
        with open(input_path, 'rb') as f:
            raw_bytes = f.read()
    except Exception as e:
        print(f"ERROR: Failed to read input PDF: {e}", file=sys.stderr)
        sys.exit(1)
    
    # Load key and certificate
    try:
        with open(key_path, 'rb') as f:
            private_key = f.read()
        with open(cert_path, 'rb') as f:
            certificate_chain = f.read()
    except Exception as e:
        print(f"ERROR: Failed to load key or certificate: {e}", file=sys.stderr)
        sys.exit(1)
    
    # Load manifest options
    manifest_options = load_manifest_options(manifest_json_path)
    
    # Extract claim_generator from manifest options
    # If not provided, try environment variable with "/1.0" suffix, then default to "Open Verifiable Engine/1.0"
    claim_generator = manifest_options.get('claimGenerator')
    if not claim_generator:
        import os
        engine_name = os.getenv('OVE_ENGINE_NAME', 'Open Verifiable Engine')
        # Add "/1.0" suffix to match non-PDF behavior
        claim_generator = f"{engine_name}/1.0"
    
    # Check if PDF has existing manifest and extract ALL ingredients from the chain
    # This ensures we always show the full ingredient chain, like when there's no manifest
    ingredients = []
    print(f"[sign_pdf] Checking for existing manifest in PDF ({len(raw_bytes)} bytes)", file=sys.stderr)
    # Use original filename from manifest options, or fallback to input_path.name
    pdf_filename = manifest_options.get('originalFilename') or input_path.name
    existing_ingredient_data = extract_existing_manifest_from_pdf(raw_bytes, pdf_filename=pdf_filename)
    old_manifest_exclusion = None
    
    if existing_ingredient_data:
        # extract_existing_manifest_from_pdf now returns (ingredient_dict, manifest_store_bytes, exclusion_dict)
        if len(existing_ingredient_data) == 3:
            ingredient_dict, manifest_store_bytes, old_manifest_exclusion = existing_ingredient_data
            existing_ingredient_data = (ingredient_dict, manifest_store_bytes)
        else:
            # Backward compatibility: if only 2 elements, no exclusion
            old_manifest_exclusion = None
        
        # REFACTORED: Extract ALL ingredients from the manifest chain recursively
        # This ensures we show the full chain, not just the immediate parent
        # First, add the immediate parent manifest as an ingredient
        ingredients.append(existing_ingredient_data)
        print(f"[sign_pdf] ✅ Extracted immediate parent ingredient", file=sys.stderr)
        
        # Now extract all nested ingredients from the manifest store
        # Parse the manifest store to find ingredient assertions
        try:
            import cbor2
            # Look for ingredient assertions in the manifest store
            # Ingredient assertions have label "c2pa.ingredient.v3" or "c2pa.ingredient.v3__N"
            ingredient_pattern = b"c2pa.ingredient.v3"
            offset = 0
            nested_ingredients = []
            
            while offset < len(manifest_store_bytes):
                pos = manifest_store_bytes.find(ingredient_pattern, offset)
                if pos == -1:
                    break
                
                # Try to find the CBOR box containing this ingredient
                cbor_marker = b"cbor"
                search_start = max(0, pos - 200)
                cbor_pos = manifest_store_bytes.rfind(cbor_marker, search_start, pos)
                
                if cbor_pos != -1:
                    try:
                        # Read box size and extract CBOR
                        if cbor_pos + 8 <= len(manifest_store_bytes):
                            box_size_bytes = manifest_store_bytes[cbor_pos + 4:cbor_pos + 8]
                            box_size = int.from_bytes(box_size_bytes, byteorder='big')
                            cbor_start = cbor_pos + 8
                            cbor_end = min(cbor_start + box_size - 8, len(manifest_store_bytes))
                            
                            if cbor_end > cbor_start:
                                cbor_data = manifest_store_bytes[cbor_start:cbor_end]
                                nested_ingredient = cbor2.loads(cbor_data)
                                if isinstance(nested_ingredient, dict) and "dc:title" in nested_ingredient:
                                    # Found a nested ingredient - add it to the chain
                                    # Note: We don't have the nested manifest store bytes here,
                                    # but we can still show the ingredient in the chain
                                    nested_ingredients.append(nested_ingredient)
                                    print(f"[sign_pdf] ✅ Found nested ingredient: {nested_ingredient.get('dc:title', 'Unknown')}", file=sys.stderr)
                    except (cbor2.CBORDecodeError, ValueError, IndexError, struct.error):
                        pass
                
                offset = pos + 1
            
            # Add nested ingredients to the chain (before the parent, so oldest first)
            for nested_ing in reversed(nested_ingredients):  # Reverse to show oldest first
                # Create ingredient entry without manifest store (will show as "No Content Credential")
                nested_ingredient_entry = {
                    "dc:title": nested_ing.get("dc:title", "Ingredient"),
                    "dc:format": nested_ing.get("dc:format", "application/pdf"),
                    "relationship": nested_ing.get("relationship", "parentOf"),
                }
                if "instanceID" in nested_ing:
                    nested_ingredient_entry["instanceID"] = nested_ing["instanceID"]
                if "activeManifest" in nested_ing:
                    nested_ingredient_entry["activeManifest"] = nested_ing["activeManifest"]
                
                ingredients.insert(0, nested_ingredient_entry)  # Insert at beginning (oldest first)
                print(f"[sign_pdf] ✅ Added nested ingredient to chain: {nested_ingredient_entry.get('dc:title')}", file=sys.stderr)
            
            print(f"[sign_pdf] ✅ Extracted full ingredient chain ({len(ingredients)} total ingredients)", file=sys.stderr)
        except Exception as e:
            print(f"[sign_pdf] ⚠️  Could not extract nested ingredients: {e}", file=sys.stderr)
            import traceback
            traceback.print_exc()
        
        if old_manifest_exclusion:
            print(f"[sign_pdf] ℹ️  Old manifest exclusion: start={old_manifest_exclusion['start']}, length={old_manifest_exclusion['length']}", file=sys.stderr)
        # IMPORTANT: We do NOT remove the old manifest from the PDF.
        # Instead, we keep it and exclude it from the hash calculation.
        # This preserves the first manifest's hash validity and matches c2pa-rs behavior.
        # NO REMOVAL: raw_bytes stays as-is
    else:
        print(f"[sign_pdf] ❌ No existing manifest found in PDF", file=sys.stderr)
        # Create ingredient from the raw PDF itself (first ingredient)
        # This represents the uploaded PDF as an ingredient in the initial manifest
        # Note: For C2PA v3, only these fields are valid:
        # - dc:title, dc:format, relationship (required), instanceID, data, dataTypes,
        #   activeManifest, claimSignature, thumbnail, description, informationalURI,
        #   softBindingsMatched, softBindingAlgorithmsMatched, metadata, validationResults
        # hash and alg are NOT valid top-level fields - they belong in HashedUri structures
        
        # Use original filename from manifest options if available, otherwise fall back to input_path.name
        pdf_filename = manifest_options.get('originalFilename') or input_path.name
        
        ingredient_dict = {
            "dc:title": pdf_filename,
            "dc:format": "application/pdf",
            "relationship": "inputTo",  # The PDF is the input to this signing operation (valid C2PA v3 values: parentOf, componentOf, inputTo)
            "label": "ingredient_0",  # For ingredient_map lookup only (will be filtered out before assertion creation)
        }
        
        ingredients.append(ingredient_dict)
        print(f"[sign_pdf] ✅ Created ingredient from raw PDF: {pdf_filename}", file=sys.stderr)
        print(f"[sign_pdf]   - Relationship: inputTo", file=sys.stderr)
    
    # Generate assertions
    # 1. HashData assertion (for hard binding)
    # For PDFs, the offset is the length of the original content
    # IMPORTANT: When there's an old manifest, we keep it in the PDF (incremental update)
    # and exclude it from the hash calculation
    cai_offset = len(raw_bytes)
    
    # Calculate hash, excluding the old manifest if present
    # This ensures the hash is calculated on the actual PDF content
    if old_manifest_exclusion:
        # Calculate hash excluding the old manifest range
        old_start = old_manifest_exclusion['start']
        old_end = old_start + old_manifest_exclusion['length']
        content_before = raw_bytes[:old_start]
        content_after = raw_bytes[old_end:]
        asset_hash = hashlib.sha256(content_before + content_after).digest()
        print(f"[sign_pdf] ℹ️  Calculated hash excluding old manifest ({old_start}-{old_end})", file=sys.stderr)
    else:
        asset_hash = hashlib.sha256(raw_bytes).digest()
    
    # Prepare additional exclusions for old manifest if present
    additional_exclusions = None
    if old_manifest_exclusion:
        additional_exclusions = [old_manifest_exclusion]
        print(f"[sign_pdf] ℹ️  Adding exclusion for old manifest in hash data assertion", file=sys.stderr)
    
    hash_data_assertion = c2pie_GenerateHashDataAssertion(
        cai_offset=cai_offset,
        hashed_data=asset_hash,
        additional_exclusions=additional_exclusions,
    )
    
    # 3. Actions assertion (c2pa.actions.v2)
    # C2PA spec requires: "opened, placed and removed items must have parameters" when ingredients exist
    # We need to include ingredient parameters in the c2pa.opened action
    opened_action = {
        "action": "c2pa.opened",
    }
    
    # Include ingredient parameters if ingredients exist
    # Use ingredientIds - c2pie will automatically resolve these to HashedUri objects
    if ingredients:
        # Determine ingredient IDs (same logic as ingredient_map in c2pie_GenerateManifest)
        ingredient_ids = []
        for idx, ingredient_data in enumerate(ingredients):
            if isinstance(ingredient_data, tuple):
                ingredient_dict, _manifest_store_bytes = ingredient_data
            else:
                ingredient_dict = ingredient_data
            
            # Ensure label field is set for ingredient_map lookup (c2pa-rs prioritizes label)
            # Use format: ingredient_0, ingredient_1, etc. (matching JS side)
            if "label" not in ingredient_dict:
                ingredient_dict["label"] = f"ingredient_{idx}"
            
            # Get ingredient ID (label, instanceID, dc:title, or fallback)
            ingredient_id = (
                ingredient_dict.get("label") or
                ingredient_dict.get("instanceID") or
                ingredient_dict.get("dc:title") or
                f"ingredient_{idx}"
            )
            if ingredient_id:
                ingredient_ids.append(ingredient_id)
        
        if ingredient_ids:
            opened_action["parameters"] = {
                "ingredientIds": ingredient_ids,  # Placeholder - will be resolved by c2pie
            }
    
    # Prepare TrustMark soft-binding assertion if watermarkId is present
    # Convert watermarkId to binary string if needed (same logic as JavaScript)
    watermark_id_binary = None
    if manifest_options.get('watermarkId'):
        watermark_id = manifest_options.get('watermarkId')
        # If it's already a binary string (contains only 0s and 1s), use it as-is
        # Otherwise, treat it as a string identifier and convert to binary
        if isinstance(watermark_id, str) and all(c in '01' for c in watermark_id):
            # Already a binary string
            watermark_id_binary = watermark_id
        else:
            # Convert string to binary representation
            watermark_id_binary = ''.join(format(ord(char), '08b') for char in str(watermark_id))
    
    # Build actions list
    actions = [opened_action]
    
    # Track if soft-binding was added (so we can ensure watermarked action is also added)
    soft_binding_added = False
    
    # Add TrustMark soft-binding assertion if watermarkId is present
    if watermark_id_binary:
        try:
            variant = manifest_options.get('trustmarkVariant', 'P')
            schema = manifest_options.get('trustmarkSchema', 1)  # Default to BCH_5
            instance = manifest_options.get('trustmarkInstance', 0)
            
            # Generate TrustMark soft-binding assertion
            soft_binding_assertion = c2pie_GenerateTrustmarkSoftBinding(
                watermark_id=watermark_id_binary,
                variant=variant,
                schema=schema,
                instance=instance,
            )
            soft_binding_added = True
            print(f"✅ Added TrustMark soft-binding assertion (PDF)", file=sys.stdout)
        except Exception as e:
            print(f"⚠️ Failed to add TrustMark soft-binding assertion: {e}", file=sys.stderr)
    
    # Add c2pa.watermarked action by default for all uploads
    # This indicates that an invisible watermark has been applied to improve the Content Credential's durability
    # Include description to match Adobe's disclosure: "Applied an invisible watermark to improve this Content Credential's durability"
    # IMPORTANT: Always add the watermarked action for all signed assets (default behavior)
    actions.append({
        "action": "c2pa.watermarked",
        "description": "Applied an invisible watermark to improve this Content Credential's durability"
    })
    print(f"✅ Added c2pa.watermarked action (default for all uploads)", file=sys.stdout)
    
    actions_schema = {
        "actions": actions
    }
    
    # Create actions assertion with custom label c2pa.actions.v2
    actions_assertion = ActionsAssertion(actions_schema)
    
    # Combine assertions
    assertions = [hash_data_assertion, actions_assertion]
    
    # Add soft-binding assertion if it was created
    if soft_binding_added:
        assertions.append(soft_binding_assertion)
    
    # Get TSA URL from environment variable if not provided
    if tsa_url is None:
        import os
        tsa_url_env = os.getenv('OVE_C2PA_TSA_URL', '')
        # Default to freeTSA.org if not explicitly disabled
        if tsa_url_env == '':
            tsa_url = 'https://freetsa.org/tsr'
        elif tsa_url_env:
            tsa_url = tsa_url_env
        else:
            tsa_url = None
    
    # Generate manifest with claim_generator and ingredients
    print(f"[sign_pdf] Calling c2pie_GenerateManifest with {len(ingredients) if ingredients else 0} ingredients", file=sys.stderr)
    if tsa_url:
        print(f"[sign_pdf] Using TSA: {tsa_url}", file=sys.stderr)
    manifest = c2pie_GenerateManifest(
        assertions=assertions,
        private_key=private_key,
        certificate_chain=certificate_chain,
        claim_generator=claim_generator,
        ingredients=ingredients if ingredients else None,
        tsa_url=tsa_url,
    )
    print(f"[sign_pdf] ✅ Manifest generated successfully", file=sys.stderr)
    
    # Embed manifest into PDF
    try:
        print(f"[sign_pdf] Calling c2pie_EmplaceManifest to embed manifest", file=sys.stderr)
        if hasattr(manifest, 'ingredient_manifest_stores'):
            print(f"[sign_pdf] Manifest has ingredient_manifest_stores: {len(manifest.ingredient_manifest_stores)}", file=sys.stderr)
        signed_bytes = c2pie_EmplaceManifest(
            format_type=C2PA_ContentTypes.pdf,
            content_bytes=raw_bytes,
            c2pa_offset=cai_offset,
            manifests=manifest,
        )
        print(f"[sign_pdf] ✅ Manifest embedded successfully ({len(signed_bytes)} bytes)", file=sys.stderr)
    except Exception as e:
        print(f"ERROR: Failed to embed manifest into PDF: {e}", file=sys.stderr)
        sys.exit(1)
    
    # Write signed PDF
    try:
        with open(output_path, 'wb') as f:
            f.write(signed_bytes)
    except Exception as e:
        print(f"ERROR: Failed to write signed PDF: {e}", file=sys.stderr)
        sys.exit(1)
    
    # Success - output is written to file
    print(f"SUCCESS: PDF signed and saved to {output_path}", file=sys.stdout)


def main():
    """Main entry point for the script."""
    parser = argparse.ArgumentParser(
        description='Sign a PDF file with a C2PA manifest using c2pie'
    )
    parser.add_argument('--input', required=True, type=Path, help='Input PDF file path')
    parser.add_argument('--output', required=True, type=Path, help='Output PDF file path')
    parser.add_argument('--key', required=True, type=Path, help='Private key file path (PKCS#8 PEM)')
    parser.add_argument('--cert', required=True, type=Path, help='Certificate chain file path (PEM)')
    parser.add_argument('--manifest', required=True, type=Path, help='Manifest options JSON file path')
    parser.add_argument('--tsa-url', type=str, help='Time Stamping Authority URL (e.g., https://freetsa.org/tsr)')
    
    args = parser.parse_args()
    
    # Validate input file exists
    if not args.input.exists():
        print(f"ERROR: Input file does not exist: {args.input}", file=sys.stderr)
        sys.exit(1)
    
    # Validate key and cert exist
    if not args.key.exists():
        print(f"ERROR: Key file does not exist: {args.key}", file=sys.stderr)
        sys.exit(1)
    
    if not args.cert.exists():
        print(f"ERROR: Certificate file does not exist: {args.cert}", file=sys.stderr)
        sys.exit(1)
    
    # Validate manifest JSON exists
    if not args.manifest.exists():
        print(f"ERROR: Manifest JSON file does not exist: {args.manifest}", file=sys.stderr)
        sys.exit(1)
    
    # Sign the PDF
    sign_pdf(
        input_path=args.input,
        output_path=args.output,
        key_path=args.key,
        cert_path=args.cert,
        manifest_json_path=args.manifest,
        tsa_url=args.tsa_url,
    )


if __name__ == '__main__':
    main()


