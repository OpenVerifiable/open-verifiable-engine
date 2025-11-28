# Evidence Storage & Selective Disclosure

**Goal:** Credentials live with the user. The engine stores minimal data. Selective disclosure is enabled by separating the public descriptor from the private evidence package.

## Storage Model

### 1. User's Credential Wallet (Client-Side)
*   Stores the full PoU VC (and others).
*   Implementation: Browser IndexedDB, Native Wallet, or External Wallet App.

### 2. User-Owned S3 Bucket / Namespace
*   **Credential Storage:**
    *   VC payload encrypted (e.g., with user's public key).
    *   Path: `s3://user-vaults/<user-id>/credentials/pou/<assetHash>.json.enc`
*   **Engine Storage:**
    *   Stores only references: `assetHash`, `vcHash`, `s3Key`.
*   **Backend:** Real S3 or SeaweedFS.

### 3. Evidence Package
*   **Public Descriptor:** Non-sensitive metadata (hash, size, risk flags).
*   **Private Evidence Package:**
    *   Sensitive data: EXIF, pHash, raw detection signals.
    *   Stored as encrypted JSON/ZIP: `…/evidence/<assetHash>.json.enc`
*   **Linkage:** VP references evidence package by ID/hash.

## Issue Flow

1.  **Engine:**
    *   Build PoU VC with **minimal public claims** (`assetHash`, `mimeType`, `size`, `riskFlags`).
    *   Build **private evidence blob** (`exif`, `phash`, `signals`).
    *   Encrypt evidence with user-derived key.
    *   Upload encrypted evidence to user's S3.
    *   (Optional) Encrypt full VC and upload.
    *   Update TrustRecord with references.
2.  **User:**
    *   Receives full VC (unencrypted) over secure channel.
    *   Stores in wallet.

## Verification & Selective Disclosure

### Phase 1: "Poor Man's" Selective Disclosure (SD)
*   **Mechanism:** SD-JWT-like VC or Redacted VC.
*   **User Action:**
    *   Loads full VC.
    *   Creates redacted copy with only needed claims.
    *   Generates proof that redacted VC derives from signed parent.
*   **Evidence:** Contains hash of original VC for integrity check.

### Phase 2: Anoncreds / ZK Proofs
*   **Mechanism:** Anoncreds-style issuance.
*   **Capability:** True Zero-Knowledge Proofs (ZKPs) for selective disclosure without revealing underlying values.

## Code Structure

```typescript
// packages/ove-storage/src/evidence-store.ts

export class EvidenceStore {
  constructor(
    private s3: S3Client,
    private encryption: EncryptionService,
  ) {}

  async storeEvidence(userId: string, assetHash: string, metadata: any) {
    const plaintext = Buffer.from(JSON.stringify(metadata));
    const encrypted = await this.encryption.encrypt('evidence', plaintext);

    const key = `users/${userId}/evidence/${assetHash}.json.enc`;
    await this.s3.putObject({
      Bucket: process.env.USER_BUCKET!,
      Key: key,
      Body: Buffer.concat([encrypted.iv, encrypted.tag, encrypted.ciphertext]),
    });

    return { key };
  }
}
```

