# ADR 019: Evidence Storage & Selective Disclosure Model

**Status**: Accepted  
**Date**: 2025-01-28  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine processes sensitive metadata (EXIF data, perceptual hashes, raw detection signals) that should not be exposed in public Verifiable Credentials. However, we need to:
- **Preserve Privacy**: Sensitive metadata should not be in public credentials
- **Enable Verification**: Verifiers need access to evidence for trust assessment
- **Support Selective Disclosure**: Users should control what evidence is revealed
- **Maintain User Sovereignty**: Users own their data and credentials

We considered several approaches:
1. **Everything in VC**: Include all metadata in credential (privacy risk)
2. **Hash-Only in VC**: Only include hashes, store full data separately (verification complexity)
3. **Evidence Packages**: Separate public descriptor from private evidence (selected)
4. **Zero-Knowledge Proofs**: Use ZKPs for selective disclosure (future phase)

## Decision

We will implement a **three-layer evidence storage model** with **privacy-preserving credential structure** and **phased selective disclosure support**.

### Storage Model

1. **User's Credential Wallet (Client-Side)**
   - Stores the full PoU VC (unencrypted)
   - Implementation: Browser IndexedDB, Native Wallet, or External Wallet App
   - User has full control and portability

2. **User-Owned S3 Bucket / Namespace**
   - **Credential Storage** (optional): Encrypted VC payload
     - Path: `s3://user-vaults/<user-id>/credentials/pou/<assetHash>.json.enc`
   - **Evidence Storage**: Encrypted evidence packages
     - Path: `s3://user-vaults/<user-id>/evidence/<assetHash>.json.enc`
   - **Engine Storage**: Only stores references (`assetHash`, `vcHash`, `evidenceRef`, `s3Key`)
   - Backend: Real S3, SeaweedFS, or user-provided storage

3. **Evidence Package Structure**
   - **Public Descriptor**: Non-sensitive metadata (hash, size, public risk flags)
   - **Private Evidence Package**: Sensitive data (EXIF, pHash, raw detection signals)
   - Encrypted with user-derived key or engine-managed key (user-controlled)

### Credential Structure

The PoU credential uses a **privacy-preserving structure**:

```typescript
{
  credentialSubject: {
    id: string,
    assetSha256: string,        // Public
    mediaType: string,          // Public
    size: number,               // Public
    timestamp: string,          // Public
    trustPoints?: number,       // Public
    evidenceRef?: string,       // Opaque reference (S3 key)
    publicRiskFlags?: string[]  // Public flags only
  }
}
```

**Sensitive data excluded from credential**:
- EXIF metadata (GPS, camera settings)
- Perceptual hash (pHash)
- Raw detection signals
- Full risk analysis details

### Issue Flow

1. **Engine Side**:
   - Build PoU VC with minimal public claims
   - Build private evidence blob (EXIF, pHash, signals)
   - Encrypt evidence with user-derived key
   - Upload encrypted evidence to user's S3 bucket
   - Store in TrustRecord: `assetHash`, `pouVcHash`, `evidenceRef`, `vcRef` (optional)

2. **User Side**:
   - Receive full VC (unencrypted) over secure channel
   - Store in wallet
   - Can access evidence package if needed (with decryption key)

### Selective Disclosure Phases

#### Phase 1: "Poor Man's" Selective Disclosure (Current)
- **Mechanism**: SD-JWT-like structure or redacted VC
- **User Action**: Creates redacted VC with only needed claims
- **Proof**: Evidence package contains hash of original VC for integrity check
- **Limitation**: Verifier can see what claims are hidden (not true ZKP)

#### Phase 2: AnonCreds / Zero-Knowledge Proofs (Future)
- **Mechanism**: AnonCreds-style issuance with ZK proofs
- **Capability**: True selective disclosure without revealing hidden values
- **Migration**: Same data model can feed AnonCreds issuance

## Rationale

### Privacy by Design

- **Minimal Public Data**: Only non-sensitive metadata in public credentials
- **User Control**: Users control access to evidence packages
- **Encryption**: Evidence encrypted at rest
- **Selective Disclosure**: Users choose what to reveal

### User Sovereignty

- **User-Owned Storage**: Evidence stored in user's S3 bucket
- **Portability**: Credentials can be moved between wallets
- **Control**: Users can delete evidence packages
- **No Lock-in**: Evidence format is standard (encrypted JSON)

### Verification Flexibility

- **Public Verification**: Can verify basic claims without evidence
- **Deep Verification**: Can request evidence package for detailed analysis
- **Consent-Based**: Evidence access requires user consent
- **Audit Trail**: Evidence package hash ensures integrity

## Consequences

### Positive

- **Privacy**: Sensitive data not exposed in public credentials
- **Flexibility**: Supports both public and private verification
- **User Control**: Users own and control their evidence
- **Scalability**: Engine stores only references, not full data
- **Future-Proof**: Structure supports ZKP-based selective disclosure

### Negative

- **Complexity**: More complex than including everything in VC
- **Storage Management**: Need to manage user S3 buckets
- **Key Management**: Need to handle encryption keys securely
- **Verification Latency**: Evidence access requires additional fetch/decrypt

## Implementation Details

### Evidence Store Service

```typescript
// packages/ove-storage/src/services/evidence-store.ts
export class EvidenceStore {
  async storeEvidence(userId: string, assetHash: string, metadata: any): Promise<{ key: string }>
  async storeVc(userId: string, assetHash: string, vc: any): Promise<{ key: string }>
  async retrieveEvidence(userId: string, evidenceRef: string): Promise<any>
}
```

### Credential Building

```typescript
// packages/ove-vc/src/vc-builder.ts
const evidenceRef = await evidenceStore.storeEvidence(userId, assetHash, {
  exif, phash, rawFlags
});

const vc = await vcBuilder.buildPoU({
  assetHash,
  mimeType,
  size,
  flags: publicFlagsOnly,
  evidenceRef: evidenceRef.key  // Opaque reference
});
```

### Database Schema

```sql
-- trust_records table includes:
assetHash VARCHAR(64)
pouVcHash VARCHAR(64)
evidenceRef TEXT  -- S3 key or reference
vcRef TEXT        -- Optional S3 key for encrypted VC
```

## Alternatives Considered

1. **Everything in VC**
   - **Rejected**: Privacy risk, credential bloat, no selective disclosure

2. **Hash-Only in VC**
   - **Rejected**: Verification complexity, no way to access evidence

3. **Centralized Evidence Store**
   - **Rejected**: Doesn't support user sovereignty, creates lock-in

4. **IPFS for Evidence**
   - **Deferred**: Could add IPFS support later, S3 is more accessible

## References

- **W3C Verifiable Credentials**: https://www.w3.org/TR/vc-data-model-2.0/
- **Selective Disclosure**: https://www.w3.org/TR/vc-data-model-2.0/#selective-disclosure
- **AnonCreds**: https://anoncreds.org/
- **Implementation**: `packages/ove-storage/src/services/evidence-store.ts` (planned)
- **Related ADRs**: ADR-003 (Encryption Strategy), ADR-005 (Storage Abstraction), ADR-009 (Custody Control Model)













