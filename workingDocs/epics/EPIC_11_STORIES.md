# EPIC 11: Enhanced Risk Engine (ERR v2)

**Goal**: Upgrade risk analysis from simple flags to a multi-signal model with graph signals, metadata anomalies, and community endorsements.

**Status**: 🟢 86% Complete (6/7 stories)

**Dependencies**: EPIC 1, EPIC 4

---

## 🔍 Story Group A: Metadata & Anomaly Detection
**Target Package**: `packages/ove-risk/src/analyzers/metadata`

### Story 11.1 — EXIF/IP Mismatch Detection
*   **As a system**, I want to detect if the upload location (IP geo) matches the EXIF GPS data.
*   **Acceptance Criteria**:
    *   Extract GPS from EXIF.
    *   Resolve uploader IP to geolocation (using MaxMind or similar).
    *   Flag `location_mismatch` if distance > 100km.
    *   **Code Location**: `RiskAnalyzer.analyze()` in `packages/ove-risk/src/risk-analyzer.ts`.

### Story 11.2 — Device Authentication & Fingerprinting
*   **As a system**, I want to verify device-bound cryptographic signing and attestation (the strongest form of device fingerprinting).
*   **Acceptance Criteria**:
    *   Verify WebAuthn device-bound signatures (ECDSA P-256).
    *   Extract device attestation facts (AAGUID, attestation type, device type, backup state).
    *   **Crucial**: No numeric trust score is embedded in the credential. Credentials contain only verifiable facts. Scoring is policy-driven and computed locally by `TrustPolicyEngine`.
    *   Check device continuity (same key over time) and track known device keys per DID for multi-device support.
    *   Flag `device_proof_verified` when present and let `TrustPolicyEngine` apply a device trust boost based on `DeviceBindingTrustPolicy` (typically 10-24 points, configurable per tenant).
    *   Flag `device_signing_change` if device key changes. (Severity: **Info** initially for normal device switching; **Warning** only if combined with high-risk signals like high velocity, IP anomalies, or very new accounts).
    *   **Code Location**: New `DeviceAuthenticationAnalyzer` class in `packages/ove-risk/src/analyzers/device` (returns facts only; scoring delegated to `TrustPolicyEngine`).
    *   **Implementation Guide**: See `DEVICE_WALLET_SIGNING_IMPLEMENTATION.md`.
    *   **Note**: Device-wallet signing IS device fingerprinting. Prefer WebAuthn + attestation over EXIF metadata. AAGUID mappings and device trust weights live in policy config, not in analyzer code.

### Story 11.3 — Velocity Checks
*   **As a system**, I want to detect if an entity is uploading faster than humanly possible.
*   **Acceptance Criteria**:
    *   Track upload rate per DID.
    *   Flag `high_velocity_upload` if > 10 uploads/minute.
    *   **Code Location**: `RateLimiter` middleware in `apps/server-cloud`.

## 🔍 Story Group B: Graph Signals
**Target Package**: `packages/ove-risk/src/analyzers/graph`

### Story 11.4 — History Signal Extraction (Entity Lifecycle Signals)
*   **As a system**, I want to derive neutral, factual history signals about an entity's lifecycle (age, activity, prior events, continuity) so that contextual risk policies can use these signals locally, without maintaining any social or normative "reputation score".
*   **Acceptance Criteria**:
    *   For each DID, compute the following **entity history signals**:
        *   `accountAgeDays`
        *   `totalUploads`
        *   `verifiedUploads`
        *   `priorRiskEvents`
        *   `lastRiskEventAt`
        *   `hasVerifiedPersonCredential`
        *   `hasDeviceBindingCredential`
        *   `deviceContinuityCount`
        *   `deviceChangesLast30Days`
        *   `velocityBuckets`
    *   Store signals as **derived facts**, not as any scalar reputation index.
    *   Expose signals to `TrustPolicyEngine` for local, contextual use in risk adjustments.
    *   Do **not** embed any scores, rankings, or social reputation in credentials or manifests.
    *   **Code Location**: `packages/ove-risk/src/analyzers/graph/HistorySignalsAnalyzer.ts`.

### Story 11.5 — Endorsement Verification
*   **As a system**, I want to check if the uploader has valid endorsements (VECs).
*   **Acceptance Criteria**:
    *   Query Cheqd/Veramo for `EndorsementCredential`.
    *   Boost trust score if endorsed by a Tier 1 TAO.
    *   **Code Location**: `VerificationService` in `apps/server-cloud`.

## 🔍 Story Group C: ML Detection (Stub/Integration)
**Target Package**: `packages/ove-risk/src/analyzers/ml`

### Story 11.6 — Deepfake Detection Integration
*   **As a system**, I want to call an external ML service to detect deepfakes.
*   **Acceptance Criteria**:
    *   Send asset to `plugin-deepfake-detector` (see Epic 10).
    *   Receive confidence score.
    *   Flag `ai_generated_high_confidence`.
    *   **Code Location**: `PluginManager` hook in `packages/ove-risk`.

## 🔍 Story Group D: Risk Dashboard
**Target App**: `apps/put-web`

### Story 11.7 — Visualization of Risk Factors
*   **As a creator**, I want to see *why* my trust score is what it is, based on verifiable facts.
*   **Acceptance Criteria**:
    *   Radar chart showing: Integrity, Provenance, Identity, Graph.
    *   Render "Device Details" using **RJSF + MUI** with OCA-style overlays for friendly labels.
    *   Display local trust score calculation (opinion) separately from the verifiable credential data (facts).
    *   Clickable flags with remediation steps.
    *   **Code Location**: `RiskBadge.tsx`, `DeviceDetails.tsx`, and `RiskDashboard.tsx` in `apps/put-web`.
