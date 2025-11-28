#!/usr/bin/env python3
"""
PDF Signing Script for @ove/c2pa
This script wraps c2pie functionality to sign PDF files with C2PA manifests.
It is called from the TypeScript signer when handling PDF files.
"""

import argparse
import hashlib
import json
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
    from c2pie.c2pa_injection.pdf_injection import extract_existing_manifest_from_pdf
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
    
    # Check if PDF has existing manifest and extract as ingredient
    ingredients = []
    existing_ingredient_data = extract_existing_manifest_from_pdf(raw_bytes)
    if existing_ingredient_data:
        # extract_existing_manifest_from_pdf now returns (ingredient_dict, manifest_store_bytes)
        ingredients.append(existing_ingredient_data)
    
    # Generate assertions
    # 1. HashData assertion (for hard binding)
    # For PDFs, the offset is the length of the original content
    cai_offset = len(raw_bytes)
    asset_hash = hashlib.sha256(raw_bytes).digest()
    hash_data_assertion = c2pie_GenerateHashDataAssertion(
        cai_offset=cai_offset,
        hashed_data=asset_hash,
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
    
    # Generate manifest with claim_generator and ingredients
    manifest = c2pie_GenerateManifest(
        assertions=assertions,
        private_key=private_key,
        certificate_chain=certificate_chain,
        claim_generator=claim_generator,
        ingredients=ingredients if ingredients else None,
    )
    
    # Embed manifest into PDF
    try:
        signed_bytes = c2pie_EmplaceManifest(
            format_type=C2PA_ContentTypes.pdf,
            content_bytes=raw_bytes,
            c2pa_offset=cai_offset,
            manifests=manifest,
        )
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
    )


if __name__ == '__main__':
    main()


