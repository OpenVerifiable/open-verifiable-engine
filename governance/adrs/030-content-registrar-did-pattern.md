# ADR 030: Content Registrar DID Pattern

**Status**: Proposed  
**Date**: 2025-01-15  
**Deciders**: Core Engineering Team

## Context

Open Verifiable Engine (OVE) needs a way to discover and query Content Registration credentials across the ecosystem for duplicate detection. We need:
1. **Centralized discovery**: Single point to query for all registered content
2. **Decentralized storage**: Content stored by entities/custodians, not centralized
3. **Verifiable references**: DLRs provide cryptographic proof of registration
4. **Efficient querying**: Fast lookup by hash or perceptual hash

Options considered:
1. **Centralized database**: Single database of all registrations (rejected: centralization)
2. **Federated query**: Query multiple DIDs (rejected: inefficient)
3. **Content Registrar DID**: Single DID that indexes all registrations (chosen)

## Decision

We implement a **Content Registrar DID Pattern** where:
1. **Single Content Registrar DID**: `did:cheqd:testnet:content-registrar` (or mainnet for production)
2. **DLRs as Index Entries**: Each Content Registration stored as DLR on this DID
3. **Minimal DLR Data**: DLR contains reference to object storage URI, not full credential
4. **Postgres Index**: Fast local index for querying (synced from DLRs)

### Architecture

```
┌─────────────────────────────────────────────────────────┐
│         Content Registrar DID                           │
│    did:cheqd:testnet:content-registrar                  │
│                                                         │
│  ┌─────────────────────────────────────────────────┐   │
│  │  DLR: content-registration-{hash-prefix}        │   │
│  │  Type: content-registration                     │   │
│  │  Data: {                                         │   │
│  │    storage_uri: "s3://...",                     │   │
│  │    content_hash: "...",                         │   │
│  │    entity_id: "...",                            │   │
│  │    registered_at: "..."                        │   │
│  │  }                                               │   │
│  └─────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────┐   │
│  │  DLR: content-registration-{hash-prefix}        │   │
│  │  ... (more registrations)                       │   │
│  └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
         ↓                                    ↓
    Object Storage                      Postgres Index
    (full envelope)                     (queryable metadata)
```

### DLR Structure

**DLR Resource**:
- **Name**: `content-registration-{hash-prefix}` (first 16 chars of hash)
- **Type**: `content-registration` or `ov:ContentRegistrationCredential`
- **Data**: Minimal reference data (base64-encoded JSON):
  ```json
  {
    "storage_uri": "s3://ove-envelopes/entities/{entity_id}/{object_id}.json",
    "content_hash": "sha256-abc123...",
    "entity_id": "did:cheqd:testnet:creator123",
    "registered_at": "2025-01-14T10:00:00Z"
  }
  ```

**Why Minimal DLR Data?**
- Full credential is in object storage (envelope)
- DLR provides verifiable proof of registration
- DLR enables discovery and duplicate detection
- Keeps DLRs small and efficient

## Query Flow

### Fast Path (Postgres Index)
```
User Query (hash)
  ↓
Query Postgres Index (fast)
  ↓
Get storage_uri and dlr_id
  ↓
Fetch envelope from object storage
```

### Verification Path (Cheqd DLR)
```
User Query (hash)
  ↓
Query Postgres Index
  ↓
Verify DLR exists on Cheqd (optional)
  ↓
Fetch envelope from object storage
```

## Implementation

### Content Registrar DID Setup
```typescript
// Create or configure Content Registrar DID
const contentRegistrarDid = process.env.CHEQD_CONTENT_REGISTRAR_DID || 
                           'did:cheqd:testnet:content-registrar';

// Verify DID exists and is resolvable
const didDoc = await resolveDid(contentRegistrarDid);
```

### DLR Creation
```typescript
async function createContentRegistrationDLR(
  envelope: OVEEnvelope,
  credential: ContentRegistrationCredential
): Promise<{ dlrId: string; resourceId: string }> {
  // Create minimal DLR data
  const dlrData = {
    storage_uri: envelope.storage_uri,
    content_hash: envelope.content_hash,
    entity_id: envelope.entity_id,
    registered_at: envelope.created_at,
  };
  
  // Create DLR on Content Registrar DID
  const dlr = await studioClient.createResource(
    contentRegistrarDid,
    {
      name: `content-registration-${envelope.content_hash.substring(0, 16)}`,
      type: 'content-registration',
      data: Buffer.from(JSON.stringify(dlrData)).toString('base64'),
      encoding: 'base64',
    }
  );
  
  return {
    dlrId: dlr.dlrId,
    resourceId: dlr.resourceId,
  };
}
```

### Querying DLRs
```typescript
async function queryContentRegistrations(
  hash?: string,
  perceptualHash?: string
): Promise<ContentRegistrationMatch[]> {
  // 1. Query Postgres index (fast)
  const indexMatches = await indexService.queryByHash(hash);
  
  // 2. Optionally verify DLRs on Cheqd
  for (const match of indexMatches) {
    const dlr = await studioClient.getResource(
      contentRegistrarDid,
      match.resource_id
    );
    // Verify DLR matches index
  }
  
  // 3. Fetch full envelopes from object storage
  const envelopes = await Promise.all(
    indexMatches.map(match => 
      objectStorage.getEnvelope(match.storage_uri)
    )
  );
  
  return envelopes.map(parseContentRegistration);
}
```

## Why Not Centralized Database?

### Centralized Database
**Could work for:**
- ✅ Fast queries
- ✅ Strong consistency

**Painful for:**
- ❌ Single point of failure
- ❌ Centralization contradicts user sovereignty
- ❌ Hard to verify registrations
- ❌ Vendor lock-in

### Content Registrar DID
**Benefits:**
- ✅ Decentralized (on Cheqd blockchain)
- ✅ Verifiable (DLRs provide proof)
- ✅ Discoverable (single DID to query)
- ✅ Efficient (Postgres index for fast queries)

## Consequences

### Positive
- ✅ **Decentralized**: No single point of control
- ✅ **Verifiable**: DLRs provide cryptographic proof
- ✅ **Discoverable**: Single DID for ecosystem-wide queries
- ✅ **Efficient**: Postgres index enables fast queries
- ✅ **Portable**: DLRs can be replicated/mirrored

### Negative
- ⚠️ **DLR Query Cost**: Querying Cheqd DLRs has latency/cost
- ⚠️ **Index Sync**: Must keep Postgres index in sync with DLRs
- ⚠️ **Single DID**: Could become bottleneck (mitigated by index)

### Trade-offs
- **Decentralization vs Performance**: DLRs vs fast local queries
- **Verifiability vs Efficiency**: Verify DLRs vs trust local index
- **Discovery vs Control**: Single DID vs distributed discovery

## Alternatives Considered

1. **Centralized Database** (Rejected)
   - Reason: Contradicts user sovereignty, single point of failure

2. **Federated Query** (Rejected)
   - Reason: Inefficient, requires querying many DIDs

3. **IPFS-Only** (Deferred)
   - Reason: Good for content addressing, but needs index layer anyway
   - Future: Could use IPFS for DLR storage

## Integration Points

- **ADR 018**: cheqd-studio Integration - uses cheqd-studio for DLR operations
- **ADR 020**: Proof Anchoring DLRs - similar pattern for proof anchoring
- **ADR 028**: Two-Tier Storage Architecture - DLRs reference object storage
- **ADR 029**: Entity/Custodian Envelope Pattern - envelopes stored in object storage

## Mission Alignment

- **Trust First**: DLRs provide verifiable proof of registration
- **User Sovereignty**: Entities control their registrations
- **Modular & Open-Source**: Standard DLR format, no vendor lock-in
- **Resilience by Design**: DLRs on blockchain, index for performance

## References

- [Cheqd DLR Documentation](https://docs.cheqd.io/identity/credential-service/did-linked-resources)
- ADR 018: cheqd-studio Integration
- ADR 020: Proof Anchoring DLRs
- ADR 028: Two-Tier Storage Architecture

---

**This ADR establishes the Content Registrar DID Pattern that enables decentralized, verifiable discovery of Content Registration credentials for duplicate detection.**




