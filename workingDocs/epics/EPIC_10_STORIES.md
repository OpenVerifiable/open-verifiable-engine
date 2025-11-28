# EPIC 10: End-to-End "Creator to AI" Pipeline (Verification Economy)

**Goal**: Demonstrate how creators earn income from verifications, unlocks, and promises-of-use.

**Status**: 🆕 New Epic

**Dependencies**: EPIC 3, EPIC 9

---

## 🔍 Story Group A: Full Pipeline Flow
**Target Location**: `apps/server-cloud/src/services/pipeline/`

### Story 10.1 — Upload → x402 → Payment → Unlock Flow
*   **As a creator**, I want a complete pipeline from upload to payment.
*   **Acceptance Criteria**:
    *   Upload asset (EPIC 1)
    *   Generate x402 offer (EPIC 3)
    *   Receive payment (EPIC 3)
    *   Unlock dossier (EPIC 3)
    *   Track earnings
    *   **Code Location**: `apps/server-cloud/src/services/pipeline/pipeline-service.ts`

### Story 10.2 — Pipeline State Machine
*   **As a system**, I want to track pipeline state.
*   **Acceptance Criteria**:
    *   States: `uploaded`, `offer_created`, `payment_pending`, `payment_received`, `unlocked`
    *   State transitions
    *   State persistence
    *   **Code Location**: `apps/server-cloud/src/services/pipeline/state-machine.ts`

---

## 🔍 Story Group B: Earnings Dashboard
**Target App**: `apps/put-web`

### Story 10.3 — Earnings Dashboard UI
*   **As a creator**, I want to see my earnings.
*   **Acceptance Criteria**:
    *   Total earnings display
    *   Earnings by asset
    *   Earnings over time (chart)
    *   Payment status per asset
    *   **Code Location**: `apps/put-web/src/pages/EarningsPage.tsx`

### Story 10.4 — Earnings Analytics
*   **As a creator**, I want analytics on my earnings.
*   **Acceptance Criteria**:
    *   Revenue trends
    *   Top-performing assets
    *   Verifier demographics (if available)
    *   **Code Location**: `apps/put-web/src/components/earnings/Analytics.tsx`

---

## 🔍 Story Group C: Payout Management
**Target Location**: `apps/server-cloud/src/services/payouts/`

### Story 10.5 — Payout Service
*   **As a creator**, I want to receive payouts.
*   **Acceptance Criteria**:
    *   Payout threshold configuration
    *   Payout method selection (USDC, bank transfer, etc.)
    *   Payout request flow
    *   Payout history
    *   **Code Location**: `apps/server-cloud/src/services/payouts/payout-service.ts`

### Story 10.6 — Payout UI
*   **As a creator**, I want to manage my payouts.
*   **Acceptance Criteria**:
    *   View payout balance
    *   Request payout
    *   View payout history
    *   Configure payout method
    *   **Code Location**: `apps/put-web/src/pages/PayoutsPage.tsx`

---

## 🔍 Story Group D: "Verified Training Example" Semantics
**Target Location**: `packages/ove-schemas/src/`

### Story 10.7 — Verified Training Example Credential
*   **As an AI company**, I want proof that content is verified for training.
*   **Acceptance Criteria**:
    *   Credential schema for verified training examples
    *   Links to PoU VC, payment receipt, FPC (if applicable)
    *   Issued upon payment unlock
    *   **Code Location**: `packages/ove-schemas/src/verified-training-example.ts`

### Story 10.8 — Training Dataset Verification
*   **As an AI company**, I want to verify my training dataset.
*   **Acceptance Criteria**:
    *   Batch verification of training examples
    *   Verification report
    *   Compliance certificate
    *   **Code Location**: `packages/ove-cli/src/commands/verify-dataset.ts`

---

## 🔍 Story Group E: Integration with EPIC 3 & 9
**Target Location**: Various

### Story 10.9 — X.402 Payment Integration
*   **As a system**, I want to integrate x402 payments into the pipeline.
*   **Acceptance Criteria**:
    *   Use x402 offers from EPIC 3
    *   Track payments from EPIC 3
    *   Unlock dossiers from EPIC 3
    *   **Code Location**: Integration with `packages/ove-x402/`

### Story 10.10 — Platform SDK Integration
*   **As a platform**, I want to integrate the full pipeline via SDK.
*   **Acceptance Criteria**:
    *   SDK methods for pipeline flow
    *   Webhook support for state changes
    *   Example integrations
    *   **Code Location**: Integration with `packages/ove-sdk/`

---

## 📝 Notes

- **Monetization**: Enables creators to earn from verifications
- **AI Training**: Provides verified training examples for AI companies
- **Full Value Chain**: Demonstrates complete creator-to-AI pipeline
- **Integration Epic**: Combines EPIC 3 (x402) and EPIC 9 (SDK) into a complete flow
