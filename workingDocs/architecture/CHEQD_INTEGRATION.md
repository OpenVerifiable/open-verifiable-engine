# Cheqd Integration Strategy

**Goal:** OVE talks to cheqd-testnet *only* through cheqd-studio + `ove-studio-client`, ensuring a unified path for DID, VC, StatusList, and x402 operations.

## Architecture

### Services

1.  **`cheqd-studio` (Internal)**
    *   Runs in the same Docker network as OVE.
    *   Handles chain access, fee payment, DID anchoring, and status-lists.
    *   Abstracts the complexity of direct Cosmos SDK interaction.

2.  **`ove-studio-client` (Existing OVE Package)**
    *   **Role:** The typed HTTP client for `cheqd-studio`.
    *   **Communication:** Talks only to `cheqd-studio` (HTTP).
    *   **Responsibilities:**
        *   Issue Credentials (via Studio).
        *   Register/update OV namespace DID(s).
        *   Create DIDs for issuers/verifiers (where appropriate).
        *   Anchor PoU/manifest hashes as DLRs (DID Linked Resources).
        *   Handle x402/payment proofs.

## Data Flow (Happy Path)

1.  **Completion:** PUT pipeline finishes Proof of Upload (PoU) VC creation.
2.  **Anchoring (`ove-studio-client`):**
    *   Receives `assetHash` (or VC hashlink).
    *   Calls `studioClient.anchorProof({ assetHash, issuerDid, type: 'pou' })`.
    *   Studio submits transaction to `cheqd-testnet`.
3.  **Response:**
    *   Client returns `dlrId`, `TAA`, and `transaction hash`.
4.  **Persistence:**
    *   TrustRecord stores: `assetHash`, `pouVcId`, `dlrId`, `cheqdTxHash`.

## Implementation Sketch

```typescript
// packages/ove-studio-client/src/index.ts

export interface AnchorProofOptions {
  type: 'pou' | 'c2pa';
  assetHash: string;
  issuerDid: string;
  network?: string;
}

export interface AnchorProofResult {
  dlrId: string;
  txHash: string;
  taa?: string;
}

export class CheqdStudioClient {
  // ... existing code ...

  async anchorProof(options: AnchorProofOptions): Promise<AnchorProofResult> {
    const url = `${this.baseUrl}/proof/anchor`;
    // ... implementation ...
  }
}
```

## Integration Points

*   **PoU Flow:** Call `CheqdStudioClient.anchorProof` after VC signing.
*   **TrustRecord Repository:** Update schema to include `dlrId` and `cheqdTxHash`.

