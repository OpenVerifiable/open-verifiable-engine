# Build Fix Plans by Package

## Package 1: @ove/c2pa

### Status
Build passes (test files excluded from build), but 47 TypeScript errors exist in test files that should be fixed for type checking.

### Error Summary
- 10 errors: `watermarkId` property missing from `ManifestBuilderInput`
- 12 errors: `reader` possibly null
- 20 errors: `validationResults.active_manifest.failure` type issues
- 1 error: `checkIngredientTrust` removed from `VerifyConfig`
- 2 errors: `addTrustmarkSoftBinding` type check
- 1 error: `claimGeneratorInfo[0]` indexing
- 1 error: Comparison type mismatch

### Detailed Fix Plan

#### Fix 1: Extend ManifestBuilderInput with Watermark Fields
**File:** `packages/ove-c2pa/src/builder.ts`
**Lines:** 80-91
**Action:** Add watermark-related properties to `ManifestBuilderInput` interface:
```typescript
export interface ManifestBuilderInput {
  // ... existing fields ...
  watermarkId?: string;
  hasWatermark?: boolean;
  watermark?: string;
  softBinding?: boolean;
  trustmarkVariant?: 'P' | 'Q' | 'B';
  trustmarkSchema?: 0 | 1 | 2 | 3;
  trustmarkInstance?: number;
  watermarkStrength?: number;
}
```

**Affected test files:**
- `src/__tests__/e2e-validation.test.ts` (lines 144, 194, 212, 230, 277, 326)
- `src/__tests__/ingredient-chain.test.ts` (lines 141, 169, 197)
- `src/__tests__/manifest-structure.test.ts` (line 150)
- `src/__tests__/trustmark-jpeg.test.ts` (lines 141, 214)

#### Fix 2: Add Null Checks for Reader
**Files:** Multiple test files
**Action:** Add null checks after `Reader.read()` calls:

**File:** `src/__tests__/e2e.test.ts` (line 118)
```typescript
const reader = await Reader.open(...);
if (!reader) {
  throw new Error('Reader is null');
}
const manifest = reader.getActive() as {...};
```

**File:** `src/__tests__/invalid-credential.test.ts` (lines 40, 67, 126, 153)
- Add null check before `reader.json()`
- Add null check before `reader.getActive()`

**File:** `src/__tests__/sign-and-read.test.ts` (lines 126, 143, 277, 365, 426, 427, 466)
- Add null checks before all `reader.getActive()` and `reader.json()` calls

**File:** `src/__tests__/signer.test.ts` (line 705)
- Add null check before `reader.getActive()`

#### Fix 3: Fix Validation Results Type Assertions
**Files:** `src/__tests__/invalid-credential.test.ts`, `src/__tests__/sign-and-read.test.ts`
**Action:** Add type assertion for validation results:
```typescript
const validationResults = manifestStore.validation_results as {
  active_manifest?: {
    success?: any[];
    failure?: any[];
  };
} | undefined;
```

**Specific locations:**
- `src/__tests__/invalid-credential.test.ts`: lines 40, 52, 53, 58, 60, 67, 77, 91, 93, 126, 136, 153, 168, 169
- `src/__tests__/sign-and-read.test.ts`: lines 158, 159, 172, 173, 292, 293

#### Fix 4: Remove Deprecated checkIngredientTrust
**File:** `src/__tests__/signer.test.ts`
**Line:** 62
**Action:** Remove `checkIngredientTrust: false,` from `patchVerifyConfig()` call

#### Fix 5: Fix addTrustmarkSoftBinding Type Check
**File:** `src/signer.ts`
**Lines:** 487-489
**Action:** Cast imported module to `any`:
```typescript
const trustmarkModule = await import('@contentauth/c2pa-node') as any;
if (typeof trustmarkModule.addTrustmarkSoftBinding === 'function') {
  trustmarkModule.addTrustmarkSoftBinding(builder, {...});
}
```

#### Fix 6: Fix claimGeneratorInfo Array Indexing
**File:** `src/__tests__/signer.test.ts`
**Line:** 203
**Action:** Add array check:
```typescript
const claimGeneratorInfo = manifest.claimGeneratorInfo;
const name = Array.isArray(claimGeneratorInfo) && claimGeneratorInfo.length > 0
  ? claimGeneratorInfo[0]?.name
  : undefined;
```

#### Fix 7: Fix Comparison Type Mismatch
**File:** `src/__tests__/signer.test.ts`
**Line:** 203
**Action:** Already covered by Fix 6

---

## Package 2: @ove/risk

### Status
Build fails with 100+ TypeScript errors blocking dependent packages.

### Error Summary
- 15+ errors: Missing Node.js types (`global`, `Buffer`, `process`, `fs`, `path`, `url`)
- 40+ errors: Missing properties on `RiskFlag` (`flagId`, `metadata`)
- 30+ errors: Type mismatches for severity levels (`"warning"`, `"info"` not allowed)
- 25+ errors: Type mismatches for category types (`"identity"`, `"integrity"`, `"provenance"` not allowed)
- 10+ errors: Missing `pHash` property on `AssetMetadata`
- 5 errors: Missing `riskPenalties` in `TrustPolicy` test objects
- 3 errors: Cannot find modules `@ove/c2pa` and `@ove/storage`
- 1 error: Comparison type mismatch

### Detailed Fix Plan

#### Fix 1: Add Node.js Type Definitions
**File:** `packages/ove-risk/package.json`
**Action:** Add `@types/node` to devDependencies:
```json
{
  "devDependencies": {
    "typescript": "^5.0.0",
    "vitest": "^4.0.0",
    "@types/node": "^20.0.0"
  }
}
```

**Affected files:**
- `src/__tests__/analyzer.test.ts` (lines 6, 65, 70, 81, 95)
- `src/__tests__/exif-ip-analyzer.test.ts` (lines 6, 46, 80, 106)
- `src/analyzers/device/device-authentication-analyzer.ts` (lines 188, 191, 192, 200, 210, 228, 248)
- `src/analyzers/ml/deepfake-analyzer.ts` (lines 25, 63)
- `src/risk-analyzer.ts` (line 40)
- `../ove-schemas/src/schema-registry.ts` (lines 4, 5, 6, 175, 188, 189, 191)

#### Fix 2: Update RiskFlag Type Definition
**Issue:** Generated `RiskFlag` type from JSON schema doesn't match actual usage. Code uses `flagId` and `metadata` which aren't in the generated type.

**Option A (Recommended):** Update the JSON schema to include missing fields
**File:** `packages/ove-schemas/schemas/common/risk-flag.json`
**Action:** Add missing properties:
```json
{
  "properties": {
    "flagId": {
      "type": "string",
      "description": "Flag identifier"
    },
    "severity": {
      "type": "string",
      "enum": ["low", "medium", "high", "critical", "warning", "info", "pass"],
      "description": "Risk severity level"
    },
    "category": {
      "type": "string",
      "enum": ["editing", "tool", "signature", "ingredient", "validation", "identity", "integrity", "provenance", "graph"],
      "description": "Risk category"
    },
    "metadata": {
      "type": "object",
      "description": "Evidence metadata",
      "additionalProperties": true
    },
    // ... existing fields ...
  },
  "required": ["flagId", "severity", "category", "message"]
}
```

**Then regenerate types:**
```bash
cd packages/ove-schemas && pnpm generate-types
```

**Option B (Alternative):** Create a type extension in risk package
**File:** `packages/ove-risk/src/types/risk-flag.ts` (new file)
**Action:** Create extended type:
```typescript
import type { RiskFlag as BaseRiskFlag } from '@ove/schemas';

export interface RiskFlag extends BaseRiskFlag {
  flagId: string;
  metadata?: Record<string, unknown>;
  severity: 'critical' | 'warning' | 'info' | 'pass' | 'low' | 'medium' | 'high';
  category: 'integrity' | 'provenance' | 'identity' | 'graph' | 'editing' | 'tool' | 'signature' | 'ingredient' | 'validation';
}
```

**Then update imports in:**
- `src/risk-analyzer.ts`
- `src/analyzers/integrity/duplicate-detection-analyzer.ts`
- `src/analyzers/graph/endorsement-analyzer.ts`

**Affected files (40+ errors):**
- All test files accessing `flag.flagId` or `flag.metadata`
- All analyzer files creating RiskFlag objects

#### Fix 3: Update Severity and Category Enum Values
**Issue:** Code uses `"warning"`, `"info"`, `"pass"` for severity and `"identity"`, `"integrity"`, `"provenance"`, `"graph"` for category, but generated type only allows limited values.

**Action:** This is covered by Fix 2 (updating the JSON schema). After regenerating types, all severity/category mismatches will be resolved.

**Affected files (55+ errors):**
- `src/analyzers/device/device-authentication-analyzer.ts` (lines 67, 68, 99, 100, 120, 121, 142, 143)
- `src/analyzers/graph/endorsement-analyzer.ts` (lines 123, 124, 142, 143, 157, 158)
- `src/analyzers/integrity/duplicate-detection-analyzer.ts` (lines 115, 116)
- `src/analyzers/metadata/exif-ip-analyzer.ts` (lines 159, 160)
- `src/analyzers/ml/deepfake-analyzer.ts` (lines 85, 86, 98, 99)
- `src/risk-analyzer.ts` (lines 303, 304, 342, 343, 402, 403, 419, 420, 438, 439, 460, 461, 485, 486, 497, 498, 509, 510, 542, 543, 626, 627, 641, 642)
- `src/analyzers/graph/history-signals-analyzer.ts` (line 252)

#### Fix 4: Add pHash to AssetMetadata
**File:** `packages/ove-risk/src/types/metadata.ts`
**Line:** 42
**Action:** Add `pHash` property:
```typescript
export interface AssetMetadata {
  mimeType?: string;
  size?: number;
  exif?: Record<string, unknown>;
  uploadTimestamp?: string;
  deviceAttestation?: DeviceAttestationMetadata;
  deviceSignature?: DeviceSignatureMetadata;
  previousDeviceKey?: string;
  uploaderIP?: string;
  pHash?: string;  // Perceptual hash for duplicate detection
}
```

**Affected files (10+ errors):**
- `src/analyzers/integrity/duplicate-detection-analyzer.ts` (lines 77, 78, 83, 84)
- `src/__tests__/duplicate-detection-analyzer.test.ts` (lines 52, 108, 138, 161)

#### Fix 5: Add riskPenalties to TrustPolicy Test Objects
**File:** `packages/ove-risk/src/__tests__/trust-policy.test.ts`
**Lines:** 31, 42, 55, 66, 77
**Action:** Add `riskPenalties: {}` to all test policy objects:
```typescript
const validation = engine.validateTrustPolicy({
  presence: { base: -1 },
  deviceBinding: { base: 15, aaguidBonus: {}, attestationBonus: {} },
  upload: { base: 5, c2paBonus: { min: 3, max: 8 } },
  anchoring: { bonus: 10 },
  riskPenalties: {}  // Add this
});
```

#### Fix 6: Fix Missing Module Dependencies
**Issue:** `@ove/c2pa` and `@ove/storage` cannot be found.

**Action:** These are workspace dependencies. Ensure:
1. `@ove/c2pa` is built before `@ove/risk` (fix c2pa errors first)
2. Add `@ove/storage` to dependencies if it exists, or remove the import if not needed

**Files:**
- `src/__tests__/duplicate-detection-analyzer.test.ts` (line 4)
- `src/analyzers/integrity/duplicate-detection-analyzer.ts` (lines 3, 4)

**Check if `@ove/storage` exists:**
```bash
ls packages/ove-storage  # or find packages -name "*storage*"
```

If it doesn't exist, remove the import and any usage.

#### Fix 7: Fix Comparison Type Mismatch
**File:** `src/analyzers/graph/history-signals-analyzer.ts`
**Line:** 252
**Action:** Fix the comparison - likely comparing severity to wrong type. Check the context and ensure types match.

---

## Implementation Order

1. **Fix @ove/c2pa first** (test file errors, doesn't block build but should be fixed)
2. **Fix @ove/risk** (blocks other packages):
   - Add `@types/node` (quick fix)
   - Update RiskFlag schema in `@ove/schemas` and regenerate
   - Add `pHash` to AssetMetadata
   - Fix TrustPolicy test objects
   - Fix module dependencies
3. **Rebuild all packages** to verify fixes

---

## Notes

- The RiskFlag type conflict suggests the JSON schema needs to be updated to match actual usage
- Consider whether to use the generated types or the Zod schema types - they should be aligned
- Some fixes may require regenerating types in `@ove/schemas` package

