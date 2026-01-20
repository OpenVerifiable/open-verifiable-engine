#!/usr/bin/env python3
"""
Test script to sign a PDF twice and verify with c2patool.
"""
import sys
import subprocess
import json
import tempfile
import shutil
from pathlib import Path

# Add the parent directory to the path so we can import sign_pdf
sys.path.insert(0, str(Path(__file__).parent.parent / "python"))

from sign_pdf import sign_pdf

def main():
    # Paths
    test_dir = Path(__file__).parent
    input_pdf = test_dir / "sample-1.pdf"
    first_signed = test_dir / "sample-1-1-test.pdf"
    second_signed = test_dir / "sample-1-1-1-test.pdf"
    
    # Certificate paths
    cert_dir = test_dir / "fixtures" / "certs"
    key_path = cert_dir / "private_key.pk8.pem"
    cert_path = cert_dir / "certificate.pem"
    
    # Manifest JSON path (temporary)
    manifest_json = test_dir / "manifest_test.json"
    
    # Create manifest JSON
    manifest_data = {
        "title": "OpenVerifiable Manifest",
        "claimGenerator": "OpenVerifiable/1.0",
        "vendor": "openverifiable",
        "format": "application/pdf",
        "originalFilename": "sample-1.pdf",  # Original filename
    }
    
    with open(manifest_json, 'w') as f:
        json.dump(manifest_data, f, indent=2)
    
    print("=" * 80)
    print("TEST: Double Sign PDF and Verify with c2patool")
    print("=" * 80)
    
    # First signing
    print("\n[1/3] Signing sample-1.pdf (first time)...")
    try:
        sign_pdf(
            input_path=input_pdf,
            output_path=first_signed,
            key_path=key_path,
            cert_path=cert_path,
            manifest_json_path=manifest_json,
            tsa_url="https://freetsa.org/tsr"
        )
        print(f"✅ First signing successful: {first_signed}")
    except Exception as e:
        print(f"❌ First signing failed: {e}")
        return 1
    
    # Update manifest JSON for second signing
    manifest_data["originalFilename"] = "sample-1-1-test.pdf"
    with open(manifest_json, 'w') as f:
        json.dump(manifest_data, f, indent=2)
    
    # Second signing
    print("\n[2/3] Signing sample-1-1-test.pdf (second time)...")
    try:
        sign_pdf(
            input_path=first_signed,
            output_path=second_signed,
            key_path=key_path,
            cert_path=cert_path,
            manifest_json_path=manifest_json,
            tsa_url="https://freetsa.org/tsr"
        )
        print(f"✅ Second signing successful: {second_signed}")
    except Exception as e:
        print(f"❌ Second signing failed: {e}")
        return 1
    
    # Verify with c2patool
    print("\n[3/3] Verifying with c2patool...")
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
            
        except json.JSONDecodeError:
            print("⚠️  Could not parse c2patool output as JSON")
            print("Raw output:")
            print(output)
        
    except subprocess.CalledProcessError as e:
        print(f"❌ c2patool verification failed: {e}")
        print(f"stderr: {e.stderr}")
        return 1
    except FileNotFoundError:
        print("❌ c2patool not found. Please install it first.")
        return 1
    
    print("\n" + "=" * 80)
    print("TEST COMPLETE")
    print("=" * 80)
    return 0

if __name__ == "__main__":
    sys.exit(main())

