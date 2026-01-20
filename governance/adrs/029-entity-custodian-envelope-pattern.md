# ADR 029: Entity/Custodian Envelope Pattern

**Status**: Proposed  
**Date**: 2025-01-15  
**Deciders**: Core Engineering Team

## Context

Open Verifiable Engine (OVE) needs a canonical format for storing all types of digital content (credentials, manifests, media, ERR records) that:
1. **Separates identity concerns**: Who the data is *about* (entity) vs who *holds* it (custodian)
2. **Enables portability**: Same content can live with different custodians
3. **Supports encryption**: Envelope can be encrypted while metadata remains queryable
4. **Works across schemas**: Single format for all content types
5. **Enables signing**: Entire envelope can be signed as a unit

Traditional approaches conflate ownership, storage, and identity. OVE needs clear separation.

## Decision

We adopt an **Entity/Custodian Envelope Pattern** where every OVE object is structured as:

```typescript
interface OVEEnvelope {
  // Identity
  id: string;                    // urn:ove:object:uuid
  entity_id: string;             // DID of content creator/owner (who it's ABOUT)
  custodian_id: string;          // DID of storage provider (who HOLDS it)
  
  // Schema
  schema_uri: string;            // Schema identifier
  schema_version?: string;        // Schema version
  
  // Lifecycle
  created_at: string;            // ISO-8601 timestamp
  updated_at: string;            // ISO-8601 timestamp
  status: 'active' | 'archived' | 'revoked' | 'deleted_marker';
  
  // Content metadata (queryable)
  content_type?: string;         // MIME type
  size?: number;                 // Size in bytes
  content_hash?: string;         // SHA-256 hash
  storage_uri: string;           // s3://, file://, ipfs://, https://
  tags?: string[];               // Searchable tags
  labels?: Record<string, unknown>;  // Key-value labels
  projection?: Record<string, unknown>; // Schema-specific queryable fields
  
  // Encrypted payload (opaque)
  payload_b64: string;           // Base64-encoded encrypted schema instance
  crypto: {
    enc_alg: string;             // e.g., "XChaCha20-Poly1305"
    kdf: string;                 // e.g., "HKDF-SHA256"
    dek_id: string;              // Data encryption key identifier
    key_binding: string;         // "entity-local" | "device-local" | "custodian-managed"
    aad: string;                 // Additional authenticated data
  };
}
```

### Key Concepts

**Entity (`entity_id`)**:
- The subject the data is *about*
- A person, organization, namespace, vault, app, etc.
- Example: `did:cheqd:testnet:creator123`

**Custodian (`custodian_id`)**:
- Whoever currently *holds* / serves the data
- A platform, storage provider, app instance, home server, etc.
- Example: `did:web:storage.originvault.me`

**Envelope**:
- Flat JSON structure containing metadata + encrypted payload
- Can be stored in any object store (S3, IPFS, filesystem)
- Can be signed as a whole unit
- Can be moved between custodians without changing structure

## Why Entity/Custodian Separation?

### Traditional Approach (Conflated)
```
"vault object owned by X"
```
Problems:
- Ownership and storage are conflated
- Hard to move data between providers
- Identity tied to storage location

### OVE Approach (Separated)
```
"An OpenVerifiable object about {entity} and held by {custodian}"
```
Benefits:
- Clear separation of concerns
- Easy to move between custodians
- Multiple custodians can hold same content
- Identity independent of storage

## Use Cases

### 1. Content Registration Credential
```json
{
  "id": "urn:ove:object:abc123",
  "entity_id": "did:cheqd:testnet:creator123",
  "custodian_id": "did:web:storage.originvault.me",
  "schema_uri": "https://schemas.ove.dev/content-registration/v1",
  "storage_uri": "s3://ove-envelopes/entities/creator123/abc123.json",
  "content_hash": "sha256-def456...",
  "projection": {
    "registration_status": "published",
    "is_public": true
  },
  "payload_b64": "BASE64(encrypted_content_registration_credential)",
  "crypto": { /* encryption metadata */ }
}
```

### 2. C2PA Manifest
```json
{
  "id": "urn:ove:object:xyz789",
  "entity_id": "did:cheqd:testnet:creator123",
  "custodian_id": "did:web:storage.originvault.me",
  "schema_uri": "https://schemas.ove.dev/c2pa-manifest/v1",
  "storage_uri": "s3://ove-envelopes/entities/creator123/xyz789.json",
  "content_hash": "sha256-ghi789...",
  "projection": {
    "has_ai_generated": true,
    "signature_valid": true
  },
  "payload_b64": "BASE64(encrypted_c2pa_manifest)",
  "crypto": { /* encryption metadata */ }
}
```

### 3. Moving Between Custodians
```typescript
// Original envelope
const envelope = {
  entity_id: "did:cheqd:testnet:creator123",
  custodian_id: "did:web:storage.originvault.me",
  storage_uri: "s3://ove-envelopes/entities/creator123/abc123.json",
  // ... rest of envelope
};

// Move to new custodian
const newEnvelope = {
  ...envelope,
  custodian_id: "did:web:community-node.example",
  storage_uri: "s3://community-node/entities/creator123/abc123.json",
  updated_at: new Date().toISOString()
};

// Update index
await indexService.updateCustodian(envelope.id, newEnvelope.custodian_id, newEnvelope.storage_uri);
```

## Querying Pattern

### By Entity
```sql
SELECT * FROM ove_objects_index
WHERE entity_id = 'did:cheqd:testnet:creator123';
```
Returns: All objects about this entity, regardless of custodian

### By Custodian
```sql
SELECT * FROM ove_objects_index
WHERE custodian_id = 'did:web:storage.originvault.me';
```
Returns: All objects held by this custodian, regardless of entity

### By Entity + Custodian
```sql
SELECT * FROM ove_objects_index
WHERE entity_id = 'did:cheqd:testnet:creator123'
  AND custodian_id = 'did:web:storage.originvault.me';
```
Returns: Objects about this entity held by this custodian

### By Schema
```sql
SELECT * FROM ove_objects_index
WHERE schema_uri = 'https://schemas.ove.dev/content-registration/v1';
```
Returns: All content registration credentials, regardless of entity/custodian

## Encryption Model

### Key Binding Options

**Entity-Local**:
- Keys controlled by entity
- Custodian cannot decrypt
- Best for user sovereignty

**Device-Local**:
- Keys bound to specific device
- For device-attested content
- Used for C2PA Level 2 compliance

**Custodian-Managed**:
- Keys managed by custodian
- For shared/public content
- Less secure, but enables custodian features

### Additional Authenticated Data (AAD)
```typescript
const aad = `${id}|${entity_id}|${custodian_id}|${schema_uri}|${content_hash}`;
```
Prevents envelope tampering (metadata changes invalidate encryption)

## Consequences

### Positive
- ✅ **Clear separation**: Entity vs custodian concerns separated
- ✅ **Portability**: Easy to move between custodians
- ✅ **Multi-custodian**: Same content can live in multiple places
- ✅ **Schema-agnostic**: Works for any content type
- ✅ **Signable**: Entire envelope can be signed as unit
- ✅ **Queryable**: Metadata enables efficient filtering

### Negative
- ⚠️ **Complexity**: Two identity fields to manage
- ⚠️ **Consistency**: Must keep entity/custodian relationships consistent
- ⚠️ **Migration**: Moving between custodians requires coordination

### Trade-offs
- **Separation vs Simplicity**: Clear separation vs added complexity
- **Portability vs Consistency**: Easy movement vs consistency guarantees
- **Encryption vs Queryability**: Encrypted payload vs queryable metadata

## Alternatives Considered

1. **Single Owner Field** (Rejected)
   - Reason: Conflates ownership and storage, prevents portability

2. **Nested Structure** (Rejected)
   - Reason: Harder to query, less portable

3. **Separate Tables per Schema** (Rejected)
   - Reason: Loses schema-agnostic benefits, harder to query across types

## Integration Points

- **ADR 028**: Two-Tier Storage Architecture - uses this envelope pattern
- **ADR 001**: Entity-Native Architecture - aligns with entity model
- **ADR 005**: Storage Abstraction - stores these envelopes

## Mission Alignment

- **User Sovereignty**: Entity controls keys, can move between custodians
- **Modular & Open-Source**: Standard format, no vendor lock-in
- **Privacy by Design**: Encrypted payloads, minimal metadata exposure
- **Resilience by Design**: Multiple custodians, redundancy possible

## References

- ADR 001: Entity-Native Architecture
- ADR 028: Two-Tier Storage Architecture
- [W3C DID Core](https://w3c.github.io/did-core/) - DID identifiers
- [C2PA Specification](https://c2pa.org/specifications/) - Content authenticity

---

**This ADR establishes the Entity/Custodian Envelope Pattern that enables portable, encrypted, schema-agnostic content storage with clear identity separation.**




