#!/usr/bin/env python3
"""
Test script to sign a PDF twice using c2patool and verify the results.
This helps us understand how c2pa-rs expects multiple manifests to be handled.
"""
import subprocess
import json
import tempfile
from pathlib import Path

def main():
    # Paths
    test_dir = Path(__file__).parent
    input_pdf = test_dir / "sample-1.pdf"
    first_signed = test_dir / "sample-1-c2patool-1.pdf"
    second_signed = test_dir / "sample-1-c2patool-1-1.pdf"
    
    # Certificate paths
    cert_dir = test_dir / "fixtures" / "certs"
    key_path = cert_dir / "private_key.pk8.pem"
    cert_path = cert_dir / "certificate.pem"
    
    # Manifest JSON for first signing
    manifest_json_1 = test_dir / "manifest_c2patool_1.json"
    manifest_json_2 = test_dir / "manifest_c2patool_2.json"
    
    print("=" * 80)
    print("TEST: Double Sign PDF using c2patool (c2pa-rs reference implementation)")
    print("=" * 80)
    
    # Create manifest JSON for first signing
    manifest_data_1 = {
        "claim_generator": "OpenVerifiable/1.0",
        "format": "application/pdf",
        "title": "First Signing",
        "assertions": [
            {
                "label": "c2pa.actions.v2",
                "data": {
                    "actions": [
                        {
                            "action": "c2pa.opened"
                        }
                    ]
                }
            }
        ]
    }
    
    with open(manifest_json_1, 'w') as f:
        json.dump(manifest_data_1, f, indent=2)
    
    # First signing
    print("\n[1/3] Signing sample-1.pdf with c2patool (first time)...")
    try:
        result = subprocess.run(
            [
                "c2patool",
                str(input_pdf),
                "--manifest", str(manifest_json_1),
                "--output", str(first_signed),
                "--sign-cert", str(cert_path),
                "--sign-key", str(key_path),
            ],
            capture_output=True,
            text=True,
            check=True
        )
        print(f"✅ First signing successful: {first_signed}")
        if result.stdout:
            print(f"stdout: {result.stdout}")
    except subprocess.CalledProcessError as e:
        print(f"❌ First signing failed: {e}")
        print(f"stderr: {e.stderr}")
        return 1
    except FileNotFoundError:
        print("❌ c2patool not found. Please install it first.")
        return 1
    
    # Verify first signing
    print("\n[1.5/3] Verifying first signed PDF...")
    try:
        result = subprocess.run(
            ["c2patool", str(first_signed)],
            capture_output=True,
            text=True,
            check=True
        )
        data = json.loads(result.stdout)
        manifests = data.get("manifests", {})
        print(f"✅ Found {len(manifests)} manifest(s) in first signed PDF")
        for manifest_id, manifest_data in manifests.items():
            ingredients = manifest_data.get("ingredients", [])
            print(f"   Manifest {manifest_id}: {len(ingredients)} ingredient(s)")
            for ing in ingredients:
                print(f"     - {ing.get('title', 'unknown')}")
    except Exception as e:
        print(f"⚠️  Verification failed: {e}")
    
    # Create manifest JSON for second signing
    manifest_data_2 = {
        "claim_generator": "OpenVerifiable/1.0",
        "format": "application/pdf",
        "title": "Second Signing",
        "assertions": [
            {
                "label": "c2pa.actions.v2",
                "data": {
                    "actions": [
                        {
                            "action": "c2pa.opened"
                        }
                    ]
                }
            }
        ]
    }
    
    with open(manifest_json_2, 'w') as f:
        json.dump(manifest_data_2, f, indent=2)
    
    # Second signing
    print("\n[2/3] Signing sample-1-c2patool-1.pdf with c2patool (second time)...")
    try:
        result = subprocess.run(
            [
                "c2patool",
                str(first_signed),
                "--manifest", str(manifest_json_2),
                "--output", str(second_signed),
                "--sign-cert", str(cert_path),
                "--sign-key", str(key_path),
            ],
            capture_output=True,
            text=True,
            check=True
        )
        print(f"✅ Second signing successful: {second_signed}")
        if result.stdout:
            print(f"stdout: {result.stdout}")
    except subprocess.CalledProcessError as e:
        print(f"❌ Second signing failed: {e}")
        print(f"stderr: {e.stderr}")
        return 1
    
    # Verify with c2patool
    print("\n[3/3] Verifying double-signed PDF with c2patool...")
    try:
        result = subprocess.run(
            ["c2patool", str(second_signed)],
            capture_output=True,
            text=True,
            check=True
        )
        
        output = result.stdout
        print("\n" + "=" * 80)
        print("C2PATOOL OUTPUT:")
        print("=" * 80)
        print(output)
        
        # Parse JSON output
        try:
            data = json.loads(output)
            
            # Check manifests
            manifests = data.get("manifests", {})
            print(f"\n✅ Found {len(manifests)} manifest(s) in the chain")
            
            # Check ingredients
            for manifest_id, manifest_data in manifests.items():
                print(f"\n📄 Manifest: {manifest_id}")
                print(f"   Title: {manifest_data.get('title', 'N/A')}")
                ingredients = manifest_data.get("ingredients", [])
                print(f"   Ingredients: {len(ingredients)}")
                for idx, ing in enumerate(ingredients):
                    title = ing.get("title", "unknown")
                    print(f"     [{idx}] Title: {title}")
                    if "active_manifest" in ing:
                        print(f"         Active Manifest: {ing['active_manifest']}")
            
            # Check validation status
            validation_state = data.get("validation_state", "Unknown")
            print(f"\n🔍 Validation State: {validation_state}")
            
            if validation_state == "Valid":
                print("✅ PDF is VALID according to c2patool!")
            else:
                print("⚠️  PDF validation issues found:")
                validation_status = data.get("validation_status", [])
                for status in validation_status:
                    print(f"   - {status.get('code')}: {status.get('explanation')}")
            
            # Check validation results
            validation_results = data.get("validation_results", {})
            active_manifest_results = validation_results.get("activeManifest", {})
            if active_manifest_results:
                failures = active_manifest_results.get("failure", [])
                if failures:
                    print(f"\n❌ Failures in active manifest:")
                    for failure in failures:
                        print(f"   - {failure.get('code')}: {failure.get('explanation')}")
                else:
                    print(f"\n✅ No failures in active manifest validation")
            
        except json.JSONDecodeError:
            print("⚠️  Could not parse c2patool output as JSON")
            print("Raw output:")
            print(output)
        
    except subprocess.CalledProcessError as e:
        print(f"❌ c2patool verification failed: {e}")
        print(f"stderr: {e.stderr}")
        return 1
    
    print("\n" + "=" * 80)
    print("TEST COMPLETE")
    print("=" * 80)
    return 0

if __name__ == "__main__":
    import sys
    sys.exit(main())

