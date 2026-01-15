# Watermark File Comparison

## Overview
This document compares the watermarked C2PA files in the test directory with the example files from ContentAuth.

## Files Compared

### Example Files (ContentAuth/trustmark/c2pa/)
- **example.jpg** (18KB) - Original image, no watermark, no C2PA
- **example_wm.jpg** (16KB) - Watermarked image, no C2PA signature
- **example_wm_signed.jpg** (65KB) - Watermarked + C2PA signed

### Test Files (OpenVerifiable/ove-c2pa/tests/watermark/)
- **TAY06399 2025-12-03 - 21.48.58 - Cr.jpg** (8.4MB) - Likely original or watermarked image
- **signed-TAY06399(3).jpg** (11MB) - Watermarked + C2PA signed

## Key Differences

### 1. File Size
- **Example files**: Small test images (16-65KB)
- **Test files**: Large real-world images (8.4MB-11MB)
  - The signed file is ~30% larger than the original, indicating substantial C2PA manifest data

### 2. C2PA Manifest Structure (from example_wm_signed.jpg)

#### Assertions Found:
1. **c2pa.soft-binding**
   - Algorithm: `com.adobe.trustmark.Q`
   - Format: `{schema}*{watermark_id}` (e.g., `2*00000010010100000100001111011011010011100010011101000010100000001110`)
   - Schema: `2` (BCH_4 encoding)
   - Scope: `{}` (full image)

2. **stds.schema-org.CreativeWork**
   - Author: "Walter Mark"
   - Type: CreativeWork

#### Actions:
- `c2pa.watermarked` - Indicates the image was watermarked

#### Claim Generator:
- `python_trustmark/c2pa c2patool/0.7.0 c2pa-rs/0.28.5`

### 3. Implementation Comparison

#### Example Implementation (ContentAuth):
```python
# Uses Python TrustMark library
tm = TrustMark(verbose=True, model_type='Q', encoding_type=TrustMark.Encoding.BCH_4)
watermark_id = uuidgen(bitlen)  # Random binary string
encoded = tm.encode(rgb, watermarkID, MODE='binary')

# Soft-binding format: "{schema}*{watermark_id}"
soft_binding_value = f"{TM_SCHEMA_CODE}*{watermarkID}"
```

#### OpenVerifiable Implementation:
```python
# Uses c2pie library with SoftBindingAssertion
soft_binding = c2pie_GenerateTrustmarkSoftBinding(
    watermark_id=watermark_id,
    variant="Q",  # or "P", "B"
    schema=2,     # BCH_4
    instance=0
)
# Format: "{schema}*{watermark_id}" (same format)
```

### 4. Expected Structure in signed-TAY06399(3).jpg

Based on the OpenVerifiable codebase, the signed file should contain:

1. **c2pa.soft-binding assertion**
   - Algorithm: `com.adobe.trustmark.{variant}` (likely "Q")
   - Value format: `{schema}*{binary_watermark_id}`
   - Scope: `{}` (full image)

2. **c2pa.actions.v2** (or c2pa.actions)
   - Should include `c2pa.watermarked` action

3. **c2pa.hash.data**
   - SHA-256 hash of the asset (excluding manifest)

4. **stds.schema-org.CreativeWork** (optional)
   - May include author/creator information

## Verification Steps

To verify the test file matches the example structure:

1. **Check for soft-binding assertion:**
   ```bash
   c2patool "signed-TAY06399(3).jpg" | grep -i "soft-binding"
   ```

2. **Verify watermark is decodable:**
   ```python
   from trustmark import TrustMark
   from PIL import Image
   
   tm = TrustMark(model_type='Q', encoding_type=TrustMark.Encoding.BCH_4)
   img = Image.open("signed-TAY06399(3).jpg").convert('RGB')
   wm_id, wm_present, wm_schema = tm.decode(img, 'binary')
   
   if wm_present:
       print(f"Watermark found: {wm_id}")
       print(f"Schema: {wm_schema}")
   ```

3. **Extract soft-binding value from manifest:**
   - The soft-binding value should match the decoded watermark ID
   - Format should be: `{schema}*{watermark_id}`

## Potential Issues to Check

1. **Watermark encoding/decoding mismatch**
   - Ensure the same TrustMark variant (Q/P/B) is used for encoding and decoding
   - Ensure the same schema (BCH_4/BCH_5/etc.) is used

2. **Soft-binding format**
   - Value must be in format: `{schema}*{binary_string}`
   - Schema number must match the encoding schema used

3. **C2PA manifest structure**
   - Soft-binding should use CBOR encoding
   - Label should be exactly `c2pa.soft-binding` (or `c2pa.soft-binding__{n}` for multiple)

4. **File size increase**
   - Signed file should be larger than original
   - The 30% increase in test file suggests substantial manifest data

## Recommendations

1. **Verify watermark presence** in the signed file using TrustMark decoder
2. **Compare soft-binding values** between what's in the manifest and what's decoded from the image
3. **Check manifest structure** matches C2PA specification
4. **Validate signature** using c2patool or c2pa-rs reader

## Code References

- Example implementation: `ContentAuth/trustmark/c2pa/c2pa_watermark_example.py`
- OpenVerifiable implementation: `OpenVerifiable/open-verifiable-c2pie/c2pie/c2pa/assertion.py`
- Soft-binding generation: `OpenVerifiable/open-verifiable-c2pie/c2pie/interface.py::c2pie_GenerateTrustmarkSoftBinding`





