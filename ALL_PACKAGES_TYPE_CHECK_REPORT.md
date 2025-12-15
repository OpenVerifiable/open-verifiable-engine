# All Packages TypeScript Error Report

## Summary

Checked all packages in the OpenVerifiable engine for TypeScript errors. Results below.

---

## ✅ Packages with No Errors

1. **@ove/c2pa** ✅
   - Status: **PASSES** - 0 errors
   - All fixes from BUILD_FIX_PLANS.md successfully applied

2. **@ove/schemas** ✅
   - Status: **PASSES** - 0 errors

3. **@ove/vault-config** ✅
   - Status: **PASSES** - 0 errors

---

## ⚠️ Packages with Errors

### 1. @ove/risk
**Status:** Has errors (but original BUILD_FIX_PLANS.md errors were fixed)

**Critical Issue Found:**
- **Problem:** RiskFlag type still requires `message` property, but we removed it from objects
- **Error Count:** 20+ errors all saying "Property 'message' is missing in type ... but required in type 'RiskFlag'"
- **Root Cause:** The JSON schema has `message` in the `required` array, but the generated type doesn't match our usage

**Errors:**
- `src/analyzers/device/device-authentication-analyzer.ts` (4 errors)
- `src/analyzers/graph/endorsement-analyzer.ts` (3 errors)
- `src/analyzers/integrity/duplicate-detection-analyzer.ts` (1 error)
- `src/analyzers/metadata/exif-ip-analyzer.ts` (1 error)
- `src/analyzers/ml/deepfake-analyzer.ts` (2 errors)
- `src/risk-analyzer.ts` (3 errors)
- `src/__tests__/duplicate-detection-analyzer.test.ts` (2 errors - metadata.evidence type)
- `src/risk-analyzer.ts` (1 error - digitalSourceType type mismatch)

**Fix Needed:**
- Remove `message` from `required` array in `packages/ove-schemas/schemas/common/risk-flag.json`
- Regenerate types: `cd packages/ove-schemas && pnpm generate-types`

---

### 2. @ove/engine-core
**Status:** Has errors

**Error Categories:**
1. **Dependency Issues (18 errors):**
   - `@cheqd/ts-proto` package has type errors with `globalThis` index signature
   - These are in `node_modules` - external dependency issue

2. **Missing Module (1 error):**
   - `Cannot find module '@credo-ts/core'` - missing dependency

3. **Type Mismatches (9 errors):**
   - Storage provider mock type issues
   - Credential type issues (missing `id` property)
   - OCA overlay type issues
   - CaptureBase type issues

**Total:** ~28 errors

---

### 3. @ove/storage
**Status:** Has errors

**Error Categories:**
1. **Dependency Issues (18 errors):**
   - Same `@cheqd/ts-proto` globalThis issues as engine-core

2. **Type Definition Issues (10+ errors):**
   - `storage_uri` property doesn't exist on `OVEEnvelope` type
   - Missing properties on `ContentRegistrationIndexEntry` (`content_type`, `size`, `tags`, `labels`, `projection`)

3. **Module Issues:**
   - Cannot find module `@veramo/core`
   - File path issues with `open-verifiable-id-sdk` adapter import

4. **Test Mock Issues:**
   - `__mocks` property doesn't exist on mocked types

**Total:** ~30+ errors

---

### 4. @ove/studio-client
**Status:** Has errors

**Error Categories:**
1. **Import Issues (4 errors):**
   - Cannot find module `./logo.png` (needs type declaration)
   - Relative import paths need explicit file extensions
   - JSON imports need `type: "json"` import attribute

2. **Type Mismatches (2 errors):**
   - Missing properties on `Snapshot` type
   - Delete operator on non-optional property

**Total:** ~6 errors

---

### 5. @ove/vc
**Status:** Has errors

**Error Categories:**
1. **Missing Properties (30+ errors):**
   - `AccessCredential` type missing: `id`, `issuer`, `issuanceDate`, `validFrom`, `proof`, `@context`
   - `TenantMembershipCredential` type missing: `id`, `issuer`
   - Credential builder output missing standard VC properties

2. **Configuration Issues (1 error):**
   - `AnonCredsModuleConfigOptions` missing `anoncreds` property

3. **Type Safety (1 error):**
   - String | undefined not assignable to string

**Total:** ~32 errors

---

## Critical Issues Summary

### High Priority
1. **@ove/risk - RiskFlag schema mismatch**
   - Schema requires `message` but code doesn't use it
   - **Fix:** Remove `message` from required array in schema, regenerate types

2. **@ove/vc - Missing credential properties**
   - Generated credential types missing standard VC properties
   - **Fix:** Update schema definitions or type extensions

3. **@ove/storage - Missing type properties**
   - `OVEEnvelope` and `ContentRegistrationIndexEntry` missing properties
   - **Fix:** Update type definitions

### Medium Priority
4. **@ove/engine-core - Missing dependencies**
   - `@credo-ts/core` not found
   - **Fix:** Add dependency or update imports

5. **@ove/storage - Missing dependencies**
   - `@veramo/core` not found
   - **Fix:** Add dependency or update imports

### Low Priority (External Dependencies)
6. **@cheqd/ts-proto type errors**
   - These are in node_modules - external package issue
   - May need to suppress or wait for upstream fix

---

## Recommended Fix Order

1. **Fix RiskFlag schema** (quick fix, high impact)
   - Remove `message` from required in `risk-flag.json`
   - Regenerate types
   - This will fix 20+ errors in @ove/risk

2. **Fix credential type definitions** in @ove/vc
   - Add missing properties to credential schemas
   - Regenerate types

3. **Fix storage type definitions** in @ove/storage
   - Add missing properties to envelope and registration types

4. **Add missing dependencies**
   - Add `@credo-ts/core` and `@veramo/core` if needed
   - Or update code to not require them

5. **Fix import/module issues**
   - Add type declarations for image imports
   - Fix JSON import attributes
   - Fix relative import paths

---

## Next Steps

1. Fix RiskFlag schema issue (should be quick)
2. Review and fix credential type definitions
3. Review and fix storage type definitions
4. Address missing dependencies
5. Fix import/module resolution issues

