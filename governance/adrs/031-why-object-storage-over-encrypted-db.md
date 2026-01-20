# ADR 031: Why Object Storage + Index Over Encrypted Document DB

**Status**: Proposed  
**Date**: 2025-01-15  
**Deciders**: Core Engineering Team

## Context

When designing OVE's storage architecture, we evaluated multiple approaches for storing user-owned digital content with end-to-end encryption. The key question: **Should we use encrypted document databases (like Verida) or object storage + relational index?**

This decision affects:
- **Security**: How well we protect against custodian compromise
- **Portability**: How easily users can move data between custodians
- **Performance**: How efficiently we can query and scale
- **Complexity**: How many moving parts we need to secure

## Decision

We choose **Object Storage + Postgres Index** over **Encrypted Document DB** because:
1. **Smaller attack surface** when custodian is compromised
2. **Natural fit for end-to-end encryption** (encrypt-then-store pattern)
3. **Better portability** between custodians
4. **Simpler security model** (dumb storage + smart agents)

## Threat Model Analysis

### Primary Threats
1. **Custodian compromise**: Storage node gets hacked / insider goes rogue
2. **Multi-tenant leakage**: One user's data exposed to others
3. **Metadata leakage**: Even if content encrypted, metadata reveals too much
4. **Implementation complexity**: More complex = more likely to mess up crypto

## Security Comparison

### Object Storage + Index (Chosen)

**Attack Surface:**
- Object store: Coarse auth (prefix-based), opaque blobs
- Postgres index: Queryable metadata only (no encrypted payloads)
- Application layer: Handles encryption/decryption, access control

**If Custodian Compromised:**
- Attacker gets: Opaque ciphertext blobs + minimal metadata
- Attacker cannot: Decrypt content without entity keys
- Metadata exposed: Only what's in index (entity_id, custodian_id, schema_uri, tags)
- **Risk Level**: Low (ciphertext + minimal metadata)

**Security Strengths:**
- ✅ **Small, dumb attack surface**: Object store only needs coarse auth
- ✅ **End-to-end encryption natural**: Encrypt on client/agent, store ciphertext
- ✅ **Easy to make immutable**: Content-addressed storage + versioned envelopes
- ✅ **Portable keys**: Crypto decoupled from storage engine

**Security Risks:**
- ⚠️ **Access control in application layer**: If app has bug, can over-decrypt
- ⚠️ **Bucket misconfig fatal**: But envelope encryption prevents plaintext exposure
- ⚠️ **Coarse-grained semantics**: Per-field sharing needs more complex schemes

### Encrypted Document DB (Rejected)

**Attack Surface:**
- Database: Query engine, ORM, indexing, query planners
- Encryption layer: Field-level or document-level encryption
- Access control: Row-level security, views, policies
- **Much larger attack surface**

**If Custodian Compromised:**
- Attacker gets: Structured metadata for many users + potentially plaintext if encryption missed
- Attacker can: Exploit bugs in decryption/permission logic to pull more than they should
- Metadata exposed: Rich structured data (schemas, relationships, query patterns)
- **Risk Level**: Medium-High (structured data + potential plaintext)

**Security Strengths:**
- ✅ **Fine-grained access control**: Per-row or per-tenant constraints
- ✅ **Centralized auditing**: Databases good at tracking who touched what
- ✅ **Structured metadata for policy**: Can express complex policies

**Security Risks:**
- ❌ **Much larger attack surface**: Query engines, ORMs, SQL injection risks
- ❌ **End-to-end encryption trickier**: If encrypt everything, DB loses querying power
- ❌ **Multi-tenant isolation subtle**: Misconfigurations can leak rows across tenants
- ❌ **Backups are heavier**: Compromised DB backup gives attacker structured context

## Compromised Custodian Scenario

### Scenario: Full Custodian Compromise
A storage node is fully compromised. Attacker has:
- Full access to storage systems
- Database credentials
- Application code
- Logs and backups

### Object Storage + Index Response

**What Attacker Sees:**
```
Object Storage:
  - Opaque ciphertext blobs (s3://ove-envelopes/entities/.../abc123.json)
  - Cannot decrypt without entity keys
  
Postgres Index:
  - entity_id: did:cheqd:testnet:creator123
  - custodian_id: did:web:storage.originvault.me
  - schema_uri: https://schemas.ove.dev/content-registration/v1
  - content_hash: sha256-abc123...
  - tags: ["content-registration", "image"]
  - NO payload_b64 (encrypted data not in index)
```

**Attacker Cannot:**
- Decrypt content (needs entity-controlled keys)
- See full credential data (in encrypted envelope)
- Access user's private keys

**Attacker Can:**
- See metadata correlations (which entities registered what)
- See registration patterns (timestamps, counts)
- Potentially infer some relationships from tags/labels

**Mitigation:**
- Encrypt sensitive metadata fields in index (optional)
- Use row-level security (RLS) for multi-tenant isolation
- Shard indexes by entity or custodian

### Encrypted Document DB Response

**What Attacker Sees:**
```
Database:
  - Rich structured data for many users
  - Schema relationships and foreign keys
  - Query patterns and access logs
  - Potentially plaintext if encryption missed fields
  - Index structures reveal data patterns
```

**Attacker Can:**
- See structured metadata for many users
- Exploit bugs in decryption/permission logic
- Correlate data across users via relationships
- Potentially access plaintext if encryption incomplete

**Risk:**
- Higher exposure due to structured nature
- More attack vectors (SQL injection, ORM bugs, etc.)
- Harder to contain damage

## Portability Comparison

### Object Storage + Index
**Moving Between Custodians:**
1. Copy envelopes from old object storage to new
2. Update Postgres index (change `custodian_id` and `storage_uri`)
3. Done

**Complexity**: Low (just copy blobs + update index)

### Encrypted Document DB
**Moving Between Custodians:**
1. Export database (schema + data)
2. Transform schema if different DB engines
3. Import to new database
4. Migrate encryption keys
5. Rebuild indexes
6. Verify data integrity

**Complexity**: High (DB migration, schema compatibility, key migration)

## Performance Comparison

### Object Storage + Index
- **Query Performance**: Fast (Postgres index queries)
- **Storage Performance**: Excellent (object storage optimized for blobs)
- **Scalability**: Horizontal scaling of object storage + Postgres

### Encrypted Document DB
- **Query Performance**: Fast (native DB queries)
- **Storage Performance**: Good for documents, poor for large media
- **Scalability**: Vertical scaling or sharding complexity

## Implementation Complexity

### Object Storage + Index
**Components:**
- Object storage service (MinIO/S3)
- Postgres index
- Application encryption layer

**Complexity**: Medium (two systems, but each is simple)

### Encrypted Document DB
**Components:**
- Database engine
- Encryption layer
- Access control layer
- Query optimization
- ORM/query builder
- Multi-tenant isolation

**Complexity**: High (many integrated components)

## Decision Rationale

For OVE's use case (user-owned linked web storage of digital content), **object storage is the natural substrate** because:

1. **Core Promise**: "Custodians can't read user content" → easier with dumb storage
2. **Portability**: "Data is portable between custodians" → easier with flat objects
3. **Artifacts**: "Things you can sign and move around" → easier with envelopes

**Object storage + envelope model is easier to secure correctly** than highly dynamic multi-tenant DB because:
- Storage nodes can be **dumb and untrusted**
- They just store and serve ciphertext
- They don't need to understand schemas
- They don't need complex access control
- If compromised, attacker mostly gets noise

Sensitive parts move to:
- Entity's keys and agents
- TEEs / HSMs that do decryption and signing
- Relatively simple metadata index (which can also be partially encrypted or sharded)

## Consequences

### Positive
- ✅ **Smaller attack surface**: Dumb storage is easier to secure
- ✅ **Natural encryption**: Encrypt-then-store pattern
- ✅ **Better portability**: Easy to move between custodians
- ✅ **Simpler security model**: Less to get wrong
- ✅ **Media-friendly**: Object storage handles large files well

### Negative
- ⚠️ **Two systems**: Object storage + database to manage
- ⚠️ **Consistency complexity**: Must keep index in sync
- ⚠️ **Query limitations**: Can't query inside encrypted payload

### Trade-offs
- **Security vs Queryability**: Encrypted payloads vs rich querying
- **Simplicity vs Features**: Dumb storage vs smart database features
- **Portability vs Consistency**: Easy movement vs strong consistency

## Alternatives Considered

1. **Encrypted Document DB Only** (Rejected)
   - Reason: Larger attack surface, portability challenges, media handling issues

2. **Relational DB with BLOBs** (Rejected)
   - Reason: DB bloat, backup complexity, portability issues

3. **IPFS-Only Storage** (Deferred)
   - Reason: Good for content addressing, but needs index layer anyway
   - Future: Could use IPFS as object storage backend

## Integration Points

- **ADR 028**: Two-Tier Storage Architecture - implements this decision
- **ADR 029**: Entity/Custodian Envelope Pattern - defines envelope structure
- **ADR 005**: Storage Abstraction - abstracts storage backends

## Mission Alignment

- **Trust First**: Smaller attack surface = more trustworthy
- **User Sovereignty**: Easy portability between custodians
- **Privacy by Design**: End-to-end encryption natural fit
- **Security First**: Simpler security model = fewer mistakes

## References

- [Verida Architecture](https://verida.io/) - Encrypted document DB approach
- [MinIO Security](https://min.io/docs/minio/linux/operations/security.html)
- [Postgres Row-Level Security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- ADR 028: Two-Tier Storage Architecture

---

**This ADR documents why object storage + index provides better security, portability, and simplicity for OVE's user-owned content storage compared to encrypted document databases.**




