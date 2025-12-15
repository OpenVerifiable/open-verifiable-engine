# EPIC 3: X.402 + USDC (Verification & Payment Gate)

**Goal**: Enable third parties (AI companies, platforms, verifiers) to pay to access provenance evidence using an open, interoperable payment protocol.

**Status**: 🆕 New Epic

**Dependencies**: EPIC 1

---

## 🔍 Story Group A: X.402 Offer Generation
**Target Location**: `packages/ove-x402/`

### Story 3.1 — X.402 Offer Creator
*   **As a system**, I want to generate X.402 offers for verification dossiers.
*   **Acceptance Criteria**:
    *   Offer structure: price, content description, payment method
    *   Offer ID generation
    *   Offer expiration handling
    *   **Code Location**: `packages/ove-x402/src/offer-builder.ts`

### Story 3.2 — Encrypted Dossier Packaging
*   **As a system**, I want to package evidence into encrypted dossiers.
*   **Acceptance Criteria**:
    *   Merkle-based dossier format
    *   AES-256 encryption
    *   Decryption key tied to payment receipt
    *   **Code Location**: `packages/ove-x402/src/dossier-builder.ts`

---

## 🔍 Story Group B: USDC Payment Integration
**Target Location**: `apps/server-cloud/src/services/payment/`

### Story 3.3 — USDC Payment via Base Testnet
*   **As a verifier**, I want to pay with USDC on Base testnet.
*   **Acceptance Criteria**:
    *   Integration with Base testnet
    *   USDC contract interaction
    *   Payment amount validation
    *   Transaction confirmation
    *   **Code Location**: `apps/server-cloud/src/services/payment/usdc-payment.ts`

### Story 3.4 — Payment Receipt → Unlock Logic
*   **As a system**, I want to unlock dossiers after payment confirmation.
*   **Acceptance Criteria**:
    *   Monitor blockchain for payment
    *   Verify payment amount and recipient
    *   Generate decryption key
    *   Unlock dossier access
    *   **Code Location**: `apps/server-cloud/src/services/payment/unlock-service.ts`

### Story 3.5 — Record of Payment in TrustRecord
*   **As a system**, I want to record payment in the trust record.
*   **Acceptance Criteria**:
    *   Payment transaction hash stored
    *   Payment timestamp recorded
    *   Verifier DID (if available) linked
    *   **Code Location**: `packages/ove-engine-core/src/trust-record/payment-recorder.ts`

---

## 🔍 Story Group C: cheqd Integration
**Target Location**: `packages/ove-cheqd/`

### Story 3.6 — Public Receiver DID (Verification Wallet)
*   **As a creator**, I want a public DID for receiving payments.
*   **Acceptance Criteria**:
    *   DID created on cheqd for payment receiver
    *   DID published in DLR
    *   DID resolvable by verifiers
    *   **Code Location**: `packages/ove-cheqd/src/payment-did.ts`

---

## 🔍 Story Group D: Verifier-Facing Endpoint
**Target Location**: `apps/server-cloud/src/routes/`

### Story 3.7 — X.402 Endpoint: `/x402/<asset-hash>`
*   **As a verifier**, I want to access X.402 offers for assets.
*   **Acceptance Criteria**:
    *   `GET /x402/<asset-hash>` returns offer
    *   Offer includes price, payment method, content description
    *   Payment instructions included
    *   **Code Location**: `apps/server-cloud/src/routes/x402.ts`

### Story 3.8 — Payment Status Endpoint
*   **As a verifier**, I want to check payment status.
*   **Acceptance Criteria**:
    *   `GET /x402/<asset-hash>/status` returns payment status
    *   Returns unlocked dossier if paid
    *   Returns payment instructions if unpaid
    *   **Code Location**: `apps/server-cloud/src/routes/x402.ts`

---

## 🔍 Story Group E: Frontend Integration
**Target Location**: `apps/put-web/src/components/payment/`

### Story 3.9 — Payment UI + Instructions
*   **As a verifier**, I want clear payment instructions.
*   **Acceptance Criteria**:
    *   Display offer details
    *   Show payment amount and method
    *   Provide wallet connection UI
    *   Show payment status
    *   **Code Location**: `apps/put-web/src/components/payment/PaymentFlow.tsx`

### Story 3.10 — Vault "Paid Unlock" View
*   **As a verifier**, I want to view unlocked content.
*   **Acceptance Criteria**:
    *   Display dossier contents after payment
    *   Show decrypted evidence
    *   Download option for dossier
    *   **Code Location**: `apps/put-web/src/pages/PaidUnlockPage.tsx`

---

## 📝 Notes

- **Payment Protocol**: X.402 is an open standard for payment-based access
- **Blockchain**: Initially Base testnet, can extend to other chains
- **Monetization**: Enables verifier-pays model for creators
- **Privacy**: Dossier encryption ensures only paying verifiers see evidence








