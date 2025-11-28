# EPIC 4: Visual Risk Rubric (ERR v1)

**Goal**: Provide objective risk flags for a content asset. This supports trust scores, education, and downstream verifications.

**Status**: ✅ Complete (delivered as part of EPIC 1)

**Dependencies**: EPIC 1

---

## 🔍 Story Group A: Risk Flag Schema
**Target Location**: `packages/ove-risk/src/types/`

### Story 4.1 — Risk Flag Schema (Public vs Private)
*   **As a system**, I want a schema for risk flags.
*   **Acceptance Criteria**:
    *   Flag types defined
    *   Flags categorized as `public` or `private`
    *   Severity levels: `info`, `warning`, `error`
    *   **Code Location**: `packages/ove-risk/src/types/flags.ts`

---

## 🔍 Story Group B: Pixel Integrity Checks
**Target Location**: `packages/ove-risk/src/analyzers/pixel/`

### Story 4.2 — Duplicate Detection
*   **As a system**, I want to detect duplicate or near-duplicate assets.
*   **Acceptance Criteria**:
    *   Perceptual hash comparison
    *   Flag: `duplicate_or_near_duplicate`
    *   Threshold configurable
    *   **Code Location**: `packages/ove-risk/src/analyzers/pixel/duplicate-detector.ts`

### Story 4.3 — AI Generation Detection (Stub)
*   **As a system**, I want to detect AI-generated content.
*   **Acceptance Criteria**:
    *   Flag: `ai_generated_suspected`
    *   Stub implementation (full ML integration in EPIC 11)
    *   **Code Location**: `packages/ove-risk/src/analyzers/pixel/ai-detector.ts`

---

## 🔍 Story Group C: Metadata Integrity Checks
**Target Location**: `packages/ove-risk/src/analyzers/metadata/`

### Story 4.4 — C2PA Missing Flag
*   **As a system**, I want to flag assets without C2PA manifests.
*   **Acceptance Criteria**:
    *   Flag: `c2pa_missing`
    *   Public flag (visible to verifiers)
    *   **Code Location**: `packages/ove-risk/src/analyzers/metadata/c2pa-checker.ts`

### Story 4.5 — EXIF Timestamp Mismatch
*   **As a system**, I want to detect EXIF timestamp anomalies.
*   **Acceptance Criteria**:
    *   Flag: `exif_timestamp_mismatch`
    *   Compare EXIF timestamp to upload timestamp
    *   Threshold: > 1 hour difference
    *   **Code Location**: `packages/ove-risk/src/analyzers/metadata/exif-analyzer.ts`

---

## 🔍 Story Group D: Device Environment Flags
**Target Location**: `packages/ove-risk/src/analyzers/device/`

### Story 4.6 — Device Unverified Flag (Stub)
*   **As a system**, I want to flag assets without device verification.
*   **Acceptance Criteria**:
    *   Flag: `device_unverified`
    *   Stub implementation (full device authentication in EPIC 11)
    *   **Code Location**: `packages/ove-risk/src/analyzers/device/device-checker.ts`

---

## 🔍 Story Group E: Risk Severity Scoring
**Target Location**: `packages/ove-risk/src/`

### Story 4.7 — Risk Severity Scoring
*   **As a system**, I want to assign severity to risk flags.
*   **Acceptance Criteria**:
    *   Severity levels: `info`, `warning`, `error`
    *   Scoring algorithm (simple sum)
    *   Trust score calculation
    *   **Code Location**: `packages/ove-risk/src/risk-analyzer.ts`

---

## 🔍 Story Group F: Integration with PoU VC and Verifier API
**Target Location**: `packages/ove-vc/src/pou/`, `apps/server-cloud/src/routes/`

### Story 4.8 — Flags Included in PoU VC
*   **As a system**, I want risk flags in the Proof-of-Upload VC.
*   **Acceptance Criteria**:
    *   Public flags included in VC
    *   Private flags excluded
    *   Flags as verifiable claims
    *   **Code Location**: `packages/ove-vc/src/pou/builder.ts`

### Story 4.9 — Flags Returned in Verifier API
*   **As a verifier**, I want risk flags in the verification response.
*   **Acceptance Criteria**:
    *   `GET /api/verify/<hash>` includes flags
    *   Public flags visible
    *   Private flags hidden
    *   **Code Location**: `apps/server-cloud/src/routes/api/verify.ts`

---

## 🔍 Story Group G: Frontend Integration
**Target Location**: `apps/put-web/src/components/risk/`

### Story 4.10 — Flag UI
*   **As a creator**, I want to see my risk flags.
*   **Acceptance Criteria**:
    *   Flag badges displayed
    *   Color-coded by severity
    *   Tooltips with explanations
    *   **Code Location**: `apps/put-web/src/components/risk/RiskFlags.tsx`

### Story 4.11 — Creator Guidance ("Clear this risk")
*   **As a creator**, I want guidance on how to clear risk flags.
*   **Acceptance Criteria**:
    *   Recommended actions per flag
    *   "Verify Identity" CTA for `device_unverified`
    *   "Add C2PA" CTA for `c2pa_missing`
    *   **Code Location**: `apps/put-web/src/components/risk/FlagRemediation.tsx`

---

## ✅ Implementation Status

All stories in EPIC 4 are complete. Basic risk flags are operational and integrated into EPIC 1.

**Note**: This is the foundational risk system. EPIC 11 (ERR v2) extends this with advanced multi-signal analysis.
