# ADR 028: Two-Tier Storage Architecture (Object Storage + Postgres Index)

**Status**: Proposed  
**Date**: 2025-01-15  
**Deciders**: Core Engineering Team

## Context

Open Verifiable Engine (OVE) needs to store user-owned digital content (images, videos, credentials, manifests) in a way that:
1. **Enables portability** between custodians (users can move their data)
2. **Supports end-to-end encryption** (custodians cannot read plaintext)
3. **Allows efficient querying** without querying inside ciphertext
4. **Scales to large media files** (photos, videos, PDFs)
5. **Is self-hostable** by communities and creators

We considered three approaches:
1. **Encrypted document DB only** (like Verida) - problematic for large media and portability
2. **Relational DB with BLOBs** - problematic for very large files and portability
3. **Hybrid: Object storage + relational index** - best fit for our requirements

## Decision

We implement a **two-tier storage architecture**:
1. **Object Storage (MinIO/S3/IPFS)**: Stores full OVE envelopes (encrypted blobs)
2. **Postgres Index**: Stores only queryable metadata for fast filtering

### Architecture Pattern

```
┌─────────────────────────────────────────────────────────┐
│                    OVE Envelope                         │
│  ┌───────────────────────────────────────────────────┐  │
│  │  Metadata (indexable):                             │  │
│  │  - entity_id, custodian_id                        │  │
│  │  - schema_uri, content_hash                       │  │
│  │  - tags, labels, projection                       │  │
│  └───────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────┐  │
│  │  payload_b64 (encrypted, opaque):                 │  │
│  │  - Full credential/manifest data                  │  │
│  │  - Encrypted with entity-controlled keys          │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
         ↓                                    ↓
    Object Storage                      Postgres Index
    (MinIO/S3/IPFS)                    (metadata only)
```

### Storage Locations

**Object Storage** (full envelope):
- Stores complete OVE envelope as JSON
- Includes encrypted `payload_b64` with full credential/manifest data
- Supports multiple backends: MinIO, S3, filesystem (dev), IPFS (future)
- Storage URI format: `s3://ove-envelopes/entities/{entity_id}/{object_id}.json`

**Postgres Index** (metadata only):
- Stores only queryable fields: `entity_id`, `custodian_id`, `schema_uri`, `content_hash`, `tags`, `labels`, `projection`
- Does NOT store encrypted payload
- Enables fast filtering and querying
- Links to object storage via `storage_uri`

## Why Not Encrypted Document DB?

### Encrypted Document DB (Verida-style)
**Could work for:**
- ✅ End-to-end encryption
- ✅ Schema-aware data
- ✅ Per-user silos

**Painful for:**
- ❌ Big binary media (you end up in object storage anyway)
- ❌ Moving data between custodians (DB migration complexity)
- ❌ Content-addressed linking (DB row IDs don't map to URLs/URIs)
- ❌ Signing as a unit (harder to treat "row" as canonical artifact)

### Relational DB with BLOBs
**Could work for:**
- ✅ Strong consistency & constraints
- ✅ Good querying over metadata

**Painful for:**
- ❌ Very large media (DB bloat, backup/restore pain)
- ❌ Portability between custodians (DB dumps, schema compatibility)
- ❌ Content-addressed URLs (DB row IDs aren't great artifacts)
- ❌ Simple, dumb custodians (running full DB cluster is heavier)

## Security Analysis

### Threat Model
1. **Custodian compromise**: Storage node gets hacked / insider goes rogue
2. **Multi-tenant leakage**: One user's data exposed to others
3. **Metadata leakage**: Even if content encrypted, metadata reveals too much
4. **Implementation complexity**: More complex = more likely to mess up crypto

### Two-Tier Storage Security

**Strengths:**
- ✅ **Small, dumb attack surface**: Object store only needs coarse auth
- ✅ **End-to-end encryption natural**: Encrypt on client/agent, store ciphertext
- ✅ **Easy to make immutable**: Content-addressed storage + versioned envelopes
- ✅ **Portable keys**: Crypto decoupled from storage engine

**Risks:**
- ⚠️ **Access control in application layer**: If app has bug, can over-decrypt
- ⚠️ **Bucket misconfig fatal**: But envelope encryption prevents plaintext exposure
- ⚠️ **Coarse-grained semantics**: Per-field sharing needs more complex schemes

### Compromised Custodian Scenario

**If object storage node is compromised:**
- Attacker gets: Opaque ciphertext blobs + minimal metadata
- Attacker cannot: Decrypt content without entity keys
- Metadata exposed: Only what's in index (entity_id, custodian_id, schema_uri, tags)

**If Postgres index is compromised:**
- Attacker gets: Queryable metadata for many users
- Attacker cannot: Access encrypted payloads (they're in object storage)
- Risk: Metadata correlation possible, but no plaintext content

**Mitigation:**
- Encrypt sensitive metadata fields in index (optional)
- Use row-level security (RLS) for multi-tenant isolation
- Shard indexes by entity or custodian if needed

## Implementation

### Object Storage Service
```typescript
interface ObjectStorageService {
  storeEnvelope(
    entityId: string,
    objectId: string,
    envelope: OVEEnvelope
  ): Promise<{ storageUri: string }>;
  
  getEnvelope(storageUri: string): Promise<OVEEnvelope>;
  deleteEnvelope(storageUri: string): Promise<void>;
  envelopeExists(storageUri: string): Promise<boolean>;
}
```

### Index Service
```typescript
interface IndexService {
  insertObject(indexEntry: OVEObjectIndex): Promise<void>;
  queryByHash(hash: string): Promise<OVEObjectIndex[]>;
  queryByEntity(entityId: string): Promise<OVEObjectIndex[]>;
  queryByCustodian(custodianId: string): Promise<OVEObjectIndex[]>;
}
```

### Database Schema
```sql
CREATE TABLE ove_objects_index (
  id             TEXT PRIMARY KEY,
  entity_id      TEXT NOT NULL,
  custodian_id   TEXT NOT NULL,
  schema_uri     TEXT NOT NULL,
  content_hash   TEXT,
  storage_uri    TEXT NOT NULL UNIQUE,
  tags           TEXT[],
  labels         JSONB,
  projection     JSONB,
  -- ... other queryable fields
  -- NO payload_b64 here!
);
```

## Consequences

### Positive
- ✅ **Portability**: Users can move envelopes between custodians
- ✅ **Security**: Custodians see only ciphertext
- ✅ **Scalability**: Object storage handles large files efficiently
- ✅ **Queryability**: Postgres enables fast metadata queries
- ✅ **Self-hostability**: MinIO + Postgres is approachable stack

### Negative
- ⚠️ **Two systems to manage**: Object storage + database
- ⚠️ **Consistency complexity**: Must keep index in sync with object storage
- ⚠️ **Query limitations**: Can't query inside encrypted payload

### Trade-offs
- **Portability vs Consistency**: Easy data movement vs strong consistency guarantees
- **Security vs Queryability**: Encrypted payloads vs rich querying
- **Simplicity vs Performance**: Two-tier complexity vs optimized performance

## Alternatives Considered

1. **Encrypted Document DB Only** (Rejected)
   - Reason: Poor fit for large media, portability challenges

2. **Relational DB with BLOBs** (Rejected)
   - Reason: DB bloat, backup complexity, portability issues

3. **IPFS-Only Storage** (Deferred)
   - Reason: Good for content addressing, but needs index layer anyway
   - Future: Could use IPFS as object storage backend

## Integration Points

- **ADR 005**: Storage Abstraction - implements storage backend abstraction
- **ADR 029**: Entity/Custodian Envelope Pattern - defines envelope structure
- **ADR 001**: Entity-Native Architecture - aligns with entity/custodian model

## Mission Alignment

- **Trust First**: Cryptographic verification of envelope integrity
- **User Sovereignty**: Users control keys, can move data between custodians
- **Modular & Open-Source**: Standard S3 API, no vendor lock-in
- **Privacy by Design**: End-to-end encryption, minimal metadata exposure
- **Resilience by Design**: Multiple storage backends, graceful degradation

## References

- [MinIO Documentation](https://min.io/docs/)
- [S3 API Specification](https://docs.aws.amazon.com/AmazonS3/latest/API/Welcome.html)
- [Postgres JSONB Indexing](https://www.postgresql.org/docs/current/datatype-json.html)
- ADR 005: Storage Abstraction
- ADR 029: Entity/Custodian Envelope Pattern

---

**This ADR establishes the two-tier storage architecture that enables user-owned, portable, encrypted content storage with efficient querying capabilities.**




