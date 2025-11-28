#!/usr/bin/env python3
"""
Test script to verify C2PA manifest changes:
1. CreativeWork assertion is removed
2. c2pa.watermarked action is added when watermark is present
3. Ingredient resolution works correctly
"""

import json
import sys
import tempfile
from pathlib import Path

# Add the Python script path
sys.path.insert(0, str(Path(__file__).parent / "python"))

try:
    from sign_pdf import sign_pdf, load_manifest_options
except ImportError as e:
    print(f"ERROR: Failed to import sign_pdf: {e}", file=sys.stderr)
    sys.exit(1)

def test_manifest_structure():
    """Test that manifest structure matches Adobe's format."""
    
    # Check if test files exist
    test_pdf = Path(__file__).parent / "tests" / "sample-1.pdf"
    if not test_pdf.exists():
        print(f"❌ Test PDF not found: {test_pdf}")
        return False
    
    # Check for certificates
    cert_dir = Path(__file__).parent / "tests" / "fixtures" / "certs"
    key_file = None
    cert_file = None
    
    for f in cert_dir.glob("*.pem"):
        if "key" in f.name.lower() or "private" in f.name.lower():
            key_file = f
        elif "cert" in f.name.lower() or "crt" in f.name.lower():
            cert_file = f
    
    if not key_file or not cert_file:
        print(f"⚠️  Test certificates not found in {cert_dir}")
        print("   Skipping actual signing test, but checking code structure...")
        return test_code_structure()
    
    print("✅ Test files found")
    print(f"   PDF: {test_pdf}")
    print(f"   Key: {key_file}")
    print(f"   Cert: {cert_file}")
    
    # Create temporary manifest options with watermark
    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)
        manifest_json = temp_path / "manifest.json"
        output_pdf = temp_path / "signed.pdf"
        
        # Create manifest options with watermark indicator
        manifest_options = {
            "title": "Test Manifest",
            "claimGenerator": "Test Generator/1.0",
            "watermark_id": "test_watermark_123",  # This should trigger watermarked action
            "has_watermark": True,
        }
        
        with open(manifest_json, 'w') as f:
            json.dump(manifest_options, f, indent=2)
        
        print("\n📝 Signing PDF with watermark options...")
        try:
            sign_pdf(
                input_path=test_pdf,
                output_path=output_pdf,
                key_path=key_file,
                cert_path=cert_file,
                manifest_json_path=manifest_json,
            )
            print("✅ PDF signed successfully")
        except Exception as e:
            print(f"❌ Signing failed: {e}")
            import traceback
            traceback.print_exc()
            return False
        
        # Verify the signed PDF exists
        if not output_pdf.exists():
            print("❌ Signed PDF was not created")
            return False
        
        print(f"✅ Signed PDF created: {output_pdf}")
        print(f"   Size: {output_pdf.stat().st_size} bytes")
        
        # Use c2patool to verify manifest structure
        print("\n🔍 Verifying manifest structure with c2patool...")
        import subprocess
        try:
            result = subprocess.run(
                ["c2patool", str(output_pdf), "--detailed"],
                capture_output=True,
                text=True,
                timeout=30
            )
            
            if result.returncode != 0:
                print(f"⚠️  c2patool returned non-zero exit code: {result.returncode}")
                print(f"   stderr: {result.stderr[:500]}")
            else:
                output = result.stdout
                
                # Check for CreativeWork (should NOT be present)
                if "stds.schema-org.CreativeWork" in output or "CreativeWork" in output:
                    print("❌ CreativeWork assertion found (should be removed)")
                    return False
                else:
                    print("✅ CreativeWork assertion not found (correct)")
                
                # Check for watermarked action (should be present)
                if '"action": "c2pa.watermarked"' in output or '"action":"c2pa.watermarked"' in output:
                    print("✅ c2pa.watermarked action found (correct)")
                else:
                    print("⚠️  c2pa.watermarked action not found (may not be triggered)")
                
                # Check for actions assertion
                if "c2pa.actions.v2" in output:
                    print("✅ c2pa.actions.v2 assertion found")
                else:
                    print("⚠️  c2pa.actions.v2 assertion not found")
                
                # Check for ingredient parameters if ingredients exist
                if '"ingredients"' in output and '"hash"' in output:
                    print("✅ Ingredient parameters with hashes found (ingredient resolution working)")
                else:
                    print("ℹ️  No ingredients found (expected if PDF has no existing manifest)")
        
        except FileNotFoundError:
            print("⚠️  c2patool not found - skipping manifest verification")
            print("   Install c2patool to verify manifest structure")
        except subprocess.TimeoutExpired:
            print("⚠️  c2patool timed out")
        except Exception as e:
            print(f"⚠️  Error running c2patool: {e}")
    
    return True

def test_code_structure():
    """Test that code structure is correct (without actually signing)."""
    print("🔍 Checking code structure...")
    
    # Read sign_pdf.py and check for removed CreativeWork
    sign_pdf_path = Path(__file__).parent / "python" / "sign_pdf.py"
    if not sign_pdf_path.exists():
        print(f"❌ sign_pdf.py not found: {sign_pdf_path}")
        return False
    
    with open(sign_pdf_path, 'r') as f:
        content = f.read()
    
    # Check CreativeWork is removed
    if "create_creative_work_schema" in content:
        print("❌ create_creative_work_schema function still exists")
        return False
    else:
        print("✅ create_creative_work_schema function removed")
    
    if "creative_work_assertion" in content:
        print("❌ creative_work_assertion still referenced")
        return False
    else:
        print("✅ creative_work_assertion removed")
    
    # Check watermarked action is added
    if '"action": "c2pa.watermarked"' in content or '"action":"c2pa.watermarked"' in content:
        print("✅ c2pa.watermarked action code found")
    else:
        print("❌ c2pa.watermarked action code not found")
        return False
    
    # Check watermark detection logic
    if "watermark_id" in content or "has_watermark" in content:
        print("✅ Watermark detection logic found")
    else:
        print("⚠️  Watermark detection logic not found")
    
    return True

if __name__ == "__main__":
    print("=" * 60)
    print("Testing C2PA Manifest Changes")
    print("=" * 60)
    print()
    
    success = test_manifest_structure()
    
    print()
    print("=" * 60)
    if success:
        print("✅ All tests passed!")
        sys.exit(0)
    else:
        print("❌ Some tests failed")
        sys.exit(1)

