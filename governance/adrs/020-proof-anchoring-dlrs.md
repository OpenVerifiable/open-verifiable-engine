# ADR 020: Proof Anchoring via DID-Linked Resources (DLRs)

**Status**: Accepted  
**Date**: 2025-01-28  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine generates proofs (Proof of Upload, C2PA manifests) that need to be:
- **Tamper-Proof**: Immutably recorded to prevent modification
- **Discoverable**: Verifiable by third parties without Engine access
- **Federated**: Accessible across a federated network of engines
- **Verifiable**: Cryptographically linked to issuer DID

We considered several anchoring approaches:
1. **On-Chain Storage**: Store full proof data on blockchain (expensive, limited size)
2. **IPFS**: Store in IPFS, anchor hash on-chain (decentralized, but IPFS availability concerns)
3. **DID-Linked Resources (DLRs)**: Store as DLR on cheqd, reference in credential (selected)
4. **Centralized Database**: Store in Engine database (not tamper-proof, not federated)

## Decision

We will anchor proofs as **DID-Linked Resources (DLRs)** on the cheqd blockchain via cheqd-studio.

### Architecture

1. **DLR Creation**: When a proof is generated (PoU or C2PA), it is anchored as a DLR
   - DLR contains proof metadata (hash, type, timestamp)
   - DLR is linked to issuer DID
   - DLR ID is returned and stored in TrustRecord

2. **Integration Point**: cheqd-studio handles DLR creation
   - Engine calls `studioClient.anchorProof()`
   - Studio creates DLR transaction on cheqd-testnet/mainnet
   - Studio returns DLR ID and transaction hash

3. **Credential Reference**: DLR ID is included in credential or stored separately
   - Option 1: Include `dlrId` in credential subject
   - Option 2: Store `dlrId` in TrustRecord, reference in credential metadata
   - Current: Stored in TrustRecord, can be included in credential if needed

4. **Verification**: Verifiers can resolve DLR to verify proof
   - Resolve DLR using cheqd DID resolver
   - Verify DLR content matches proof hash
   - Verify DLR is linked to issuer DID

### Implementation

```typescript
// packages/ove-studio-client/src/index.ts
export interface AnchorProofOptions {
  type: 'pou' | 'c2pa';
  assetHash: string;
  issuerDid: string;
  network?: string;  // 'cheqd-testnet' | 'cheqd-mainnet'
}

export interface AnchorProofResult {
  dlrId: string;      // DID-Linked Resource ID
  txHash: string;     // Transaction hash
  taa?: string;        // Transaction Acceptance Agreement (if applicable)
}

async anchorProof(options: AnchorProofOptions): Promise<AnchorProofResult>
```

### Data Flow

1. **Proof Generation**: Engine generates PoU or extracts C2PA manifest
2. **Anchoring Request**: Engine calls `studioClient.anchorProof()`
3. **DLR Creation**: Studio creates DLR on cheqd blockchain
4. **Storage**: Engine stores `dlrId` and `txHash` in TrustRecord
5. **Verification**: Verifiers resolve DLR to verify proof integrity

## Rationale

### Tamper-Proof

- **Immutable**: Blockchain provides immutability
- **Cryptographic**: DLR is cryptographically linked to issuer DID
- **Verifiable**: Anyone can verify DLR without Engine access

### Federated Access

- **Decentralized**: DLRs are accessible via DID resolution
- **Network-Agnostic**: Works across federated engine network
- **Standard**: Uses W3C DID and cheqd DLR standards

### Cost Efficiency

- **Metadata Only**: DLR contains proof metadata, not full proof data
- **On-Chain Minimal**: Only essential data on-chain
- **Off-Chain Storage**: Full proof data can be stored off-chain (S3, IPFS)

### Standards Compliance

- **W3C DID**: Uses standard DID resolution
- **cheqd DLR**: Uses cheqd's DID-Linked Resource standard
- **Interoperable**: Works with other cheqd-based systems

## Consequences

### Positive

- **Tamper-Proof**: Immutable proof anchoring
- **Federated**: Accessible across network
- **Verifiable**: Third parties can verify without Engine
- **Standards-Based**: Uses W3C and cheqd standards
- **Cost-Effective**: Only metadata on-chain

### Negative

- **Dependency**: Requires cheqd-studio and blockchain access
- **Latency**: Blockchain transaction confirmation time
- **Cost**: Transaction fees (mitigated by testnet for development)
- **Complexity**: Additional integration point

## Implementation Details

### TrustRecord Schema

```sql
-- trust_records table includes:
dlrId TEXT           -- DID-Linked Resource ID
cheqdTxHash TEXT      -- Transaction hash
```

### Integration Points

- **Engine Core**: Anchors PoU proofs after credential issuance
- **C2PA Processing**: Anchors C2PA manifests after extraction
- **API Routes**: Admin endpoint for anchoring OpenAPI spec

### Error Handling

- **Studio Unavailable**: Falls back to local-only mode (no anchoring)
- **Transaction Failure**: Retries with exponential backoff
- **Network Errors**: Graceful degradation, logs error

## Alternatives Considered

1. **On-Chain Storage**
   - **Rejected**: Too expensive, size limitations, not scalable

2. **IPFS + On-Chain Hash**
   - **Rejected**: IPFS availability concerns, additional complexity

3. **Centralized Database**
   - **Rejected**: Not tamper-proof, not federated, creates lock-in

4. **Multiple Anchoring Methods**
   - **Deferred**: Could add IPFS/Arweave support later, start with DLRs

## References

- **cheqd DID-Linked Resources**: https://docs.cheqd.io/identity/guides/did-linked-resources
- **W3C DID Core**: https://www.w3.org/TR/did-core/
- **Implementation**: `packages/ove-studio-client/src/index.ts`
- **Related ADRs**: ADR-018 (cheqd-studio Integration), ADR-012 (Federated Trust Network), ADR-019 (Evidence Storage)













