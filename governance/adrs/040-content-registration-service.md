# ADR 040: Content Registration Service Architecture

**Status**: Accepted  
**Date**: 2025-01-14  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine needs a specialized service for managing Content Registration credentials. These credentials represent registered content with:
1. **Content Identity**: Cryptographic hashes (SHA-256, perceptual hashes)
2. **Ownership**: Entity DID (creator/owner)
3. **Storage**: Object storage URIs and DLR references
4. **Discoverability**: Public URLs vs private storage paths
5. **Duplicate Detection**: Query by exact and perceptual hashes

Content Registration credentials differ from generic OVE objects because they:
- Have specialized query patterns (hash lookups, similarity searches)
- Support multiple hash types (exact, perceptual soft/medium/precise)
- Include public accessibility flags
- Enable duplicate detection workflows
- Power the Content Registrar DID pattern

We needed a specialized service that:
- Provides fast hash-based queries
- Supports perceptual similarity searches
- Maintains both object storage (envelopes) and index (metadata)
- Integrates with DLR creation for blockchain anchoring
- Follows the Entity/Custodian envelope pattern

## Decision

We implement a **Content Registration Service** with:
1. **Specialized Index Table**: `content_registration_index` with hash columns
2. **RegistrationRegistryService**: High-level service for create/query operations
3. **IndexService**: Low-level database queries for metadata
4. **Dual Storage**: Object storage (envelopes) + Postgres (queryable metadata)
5. **DLR Integration**: Each registration creates a DLR on Registration Registry DID

### Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                     Client Application                        │
│              (Upload + Registration Flow)                     │
└────────────────┬─────────────────────────────────────────────┘
                 │
                 ▼
         ┌──────────────────┐
         │  API Route        │
         │  /api/v1/content  │
         └────────┬──────────┘
                  │
                  ▼
   ┌──────────────────────────────────────────┐
   │   RegistrationRegistryService            │
   │  (High-Level Orchestration)              │
   ├──────────────────────────────────────────┤
   │ - createContentRegistration()            │
   │ - getContentRegistration()               │
   │ - queryContentRegistrations()            │
   └──┬───────────────┬───────────────┬───────┘
      │               │               │
      ▼               ▼               ▼
┌─────────┐  ┌──────────────┐  ┌─────────────┐
│ Object  │  │   Studio     │  │    Index    │
│ Storage │  │   Client     │  │   Service   │
│         │  │  (DLR        │  │  (Postgres  │
│ (S3/    │  │   creation)  │  │   queries)  │
│  MinIO) │  │              │  │             │
└─────────┘  └──────────────┘  └─────────────┘
     │               │               │
     │               │               │
     ▼               ▼               ▼
┌─────────┐  ┌──────────────┐  ┌─────────────┐
│ OVE     │  │   cheqd      │  │ Postgres DB │
│Envelope │  │  Blockchain  │  │  (Index)    │
│(Encrypted│  │   (DLR)      │  │             │
│  Blob)   │  │              │  │             │
└─────────┘  └──────────────┘  └─────────────┘
```

### Components

#### 1. Content Registration Index Table
- **Purpose**: Fast, queryable metadata for content registrations
- **Location**: `packages/ove-storage/src/migrations/006-content-registration-index.sql`
- **Schema**:
  ```sql
  CREATE TABLE content_registration_index (
    id UUID PRIMARY KEY,
    
    -- Entity/Custodian pattern
    entity_id TEXT NOT NULL,           -- Creator DID
    custodian_id TEXT NOT NULL,        -- Engine DID (until verified)
    
    -- Content hashes
    content_hash TEXT NOT NULL,        -- SHA-256 (indexed)
    perceptual_hash_soft TEXT,         -- 8x8 pHash
    perceptual_hash_medium TEXT,       -- 16x16 pHash
    perceptual_hash_precise TEXT,      -- 24x24 pHash
    
    -- Storage references
    storage_uri TEXT NOT NULL,         -- s3://bucket/key
    dlr_id TEXT NOT NULL,              -- DID/resources/uuid
    resource_id TEXT NOT NULL,         -- UUID
    
    -- Public accessibility
    is_publicly_accessible BOOLEAN DEFAULT FALSE,
    public_url TEXT,                   -- schema:url if public
    storage_path TEXT,                 -- ov:path for private
    
    -- Status
    registration_status TEXT,          -- pending | verified | published
    account_id TEXT,                   -- schema:accountId if public
    
    -- Timestamps
    registered_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT unique_dlr UNIQUE(dlr_id),
    CONSTRAINT unique_storage_uri_reg UNIQUE(storage_uri)
  );
  
  -- Indexes for fast queries
  CREATE INDEX idx_content_hash ON content_registration_index(content_hash);
  CREATE INDEX idx_entity_id ON content_registration_index(entity_id);
  CREATE INDEX idx_perceptual_soft ON content_registration_index(perceptual_hash_soft);
  CREATE INDEX idx_perceptual_medium ON content_registration_index(perceptual_hash_medium);
  CREATE INDEX idx_perceptual_precise ON content_registration_index(perceptual_hash_precise);
  ```

#### 2. RegistrationRegistryService
- **Purpose**: High-level orchestration for content registration
- **Location**: `packages/ove-storage/src/services/registration-registry-service.ts`
- **Key Methods**:

##### createContentRegistration()
```typescript
async createContentRegistration(
  credential: unknown,
  uploadProofDlrId?: string
): Promise<{
  storageUri: string;
  dlrId: string;
  resourceId: string;
  indexEntry: ContentRegistrationIndexEntry;
}> {
  // 1. Extract entity ID from credential
  const entityId = credential.credentialSubject.id;
  
  // 2. Build envelope (Entity/Custodian pattern)
  const envelope = this.envelopeBuilder.buildEnvelope(
    credential, 
    entityId
  );
  
  // 3. Store envelope in object storage
  const { storageUri } = await this.objectStorage.storeEnvelope(
    entityId,
    envelope.id,
    envelope
  );
  
  // 4. Create DLR on Registration Registry DID
  const dlrData = {
    storage_uri: storageUri,
    content_hash: envelope.content_hash,
    entity_id: entityId,
    upload_proof_dlr: uploadProofDlrId,
    registered_at: envelope.created_at
  };
  
  const dlr = await this.studioClient.createResource(
    this.registrationRegistryDid,
    {
      name: `registration-${envelope.content_hash.substring(0, 16)}`,
      type: 'content-registration',
      data: Buffer.from(JSON.stringify(dlrData)).toString('base64'),
      encoding: 'base64'
    }
  );
  
  const dlrId = `${this.registrationRegistryDid}/resources/${dlr.resourceId}`;
  
  // 5. Extract metadata and create index entry
  const metadata = this.envelopeBuilder.extractMetadata(credential);
  
  const indexEntry: ContentRegistrationIndexEntry = {
    id: randomUUID(),
    entity_id: entityId,
    custodian_id: this.registrationRegistryDid,
    content_hash: envelope.content_hash,
    perceptual_hash_soft: metadata.perceptual_hash_soft,
    perceptual_hash_medium: metadata.perceptual_hash_medium,
    perceptual_hash_precise: metadata.perceptual_hash_precise,
    storage_uri: storageUri,
    dlr_id: dlrId,
    resource_id: dlr.resourceId,
    is_publicly_accessible: !!metadata.public_url,
    public_url: metadata.public_url,
    storage_path: metadata.storage_path,
    registration_status: 'published',
    registered_at: envelope.created_at,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  
  // 6. Insert into index
  await this.indexService.upsertContentRegistration(indexEntry);
  
  return { storageUri, dlrId, resourceId: dlr.resourceId, indexEntry };
}
```

##### getContentRegistration()
```typescript
async getContentRegistration(contentHash: string): Promise<{
  envelope: OVEEnvelope;
  indexEntry: ContentRegistrationIndexEntry;
} | null> {
  // 1. Query index
  const indexEntry = await this.indexService.getContentRegistrationByHash(contentHash);
  if (!indexEntry) return null;
  
  // 2. Fetch envelope from object storage
  const envelope = await this.objectStorage.getEnvelope(indexEntry.storage_uri);
  
  return { envelope, indexEntry };
}
```

##### queryContentRegistrations()
```typescript
async queryContentRegistrations(
  filters: ContentRegistrationQueryFilters,
  limit = 100,
  offset = 0
): Promise<ContentRegistrationIndexEntry[]> {
  return this.indexService.queryContentRegistrations(filters, limit, offset);
}
```

#### 3. IndexService
- **Purpose**: Low-level database queries for content registration metadata
- **Location**: `packages/ove-storage/src/services/index-service.ts`
- **Key Methods**:

##### upsertContentRegistration()
```typescript
async upsertContentRegistration(entry: ContentRegistrationIndexEntry): Promise<void> {
  const query = `
    INSERT INTO content_registration_index (
      id, entity_id, custodian_id, content_hash,
      perceptual_hash_soft, perceptual_hash_medium, perceptual_hash_precise,
      storage_uri, dlr_id, resource_id,
      is_publicly_accessible, public_url, storage_path,
      registration_status, account_id,
      registered_at, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
    ON CONFLICT (dlr_id) DO UPDATE SET
      content_hash = EXCLUDED.content_hash,
      perceptual_hash_soft = EXCLUDED.perceptual_hash_soft,
      perceptual_hash_medium = EXCLUDED.perceptual_hash_medium,
      perceptual_hash_precise = EXCLUDED.perceptual_hash_precise,
      registration_status = EXCLUDED.registration_status,
      updated_at = NOW()
  `;
  
  await this.pool.query(query, [/* parameters */]);
}
```

##### queryContentRegistrations()
```typescript
async queryContentRegistrations(
  filters: ContentRegistrationQueryFilters,
  limit = 100,
  offset = 0
): Promise<ContentRegistrationIndexEntry[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  let paramIndex = 1;
  
  // Build WHERE clause dynamically
  if (filters.entity_id) {
    conditions.push(`entity_id = $${paramIndex++}`);
    params.push(filters.entity_id);
  }
  
  if (filters.content_hash) {
    conditions.push(`content_hash = $${paramIndex++}`);
    params.push(filters.content_hash);
  }
  
  if (filters.perceptual_hash_soft) {
    conditions.push(`perceptual_hash_soft = $${paramIndex++}`);
    params.push(filters.perceptual_hash_soft);
  }
  
  // ... more filters
  
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  
  const query = `
    SELECT * FROM content_registration_index
    ${whereClause}
    ORDER BY registered_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex}
  `;
  
  const result = await this.pool.query(query, [...params, limit, offset]);
  return result.rows.map(this.mapRowToContentRegistration);
}
```

##### findSimilarByPerceptualHash()
```typescript
async findSimilarByPerceptualHash(
  perceptualHash: string,
  hashType: 'soft' | 'medium' | 'precise',
  threshold = 10
): Promise<ContentRegistrationIndexEntry[]> {
  const column = `perceptual_hash_${hashType}`;
  
  // Exact match (future: Hamming distance)
  const query = `
    SELECT * FROM content_registration_index
    WHERE ${column} = $1
    ORDER BY registered_at DESC
    LIMIT 100
  `;
  
  const result = await this.pool.query(query, [perceptualHash]);
  return result.rows.map(this.mapRowToContentRegistration);
}
```

#### 4. API Routes
- **Purpose**: Expose content registration queries via REST API
- **Location**: `apps/server-cloud/src/routes/content.ts`
- **Endpoints**:

##### GET /api/v1/content/registrations
```typescript
GET /api/v1/content/registrations?entity_id=did:key:abc&limit=50

// Query content registrations by entity, hash, or perceptual hash
```

##### GET /api/v1/content/registrations/:contentHash
```typescript
GET /api/v1/content/registrations/abc123...

// Get specific content registration by hash
```

##### POST /api/v1/content/registrations/query
```typescript
POST /api/v1/content/registrations/query
{
  "perceptual_hash_soft": "abc123...",
  "threshold": 5
}

// Find similar content by perceptual hash
```

## Rationale

### Why Specialized Index?

**Query Performance**:
- Content hashes are the primary query key
- Perceptual hash searches need dedicated indexes
- Generic OVE index would be slower for these queries

**Schema Optimization**:
- Content-specific columns (perceptual hashes, public URLs)
- Optimized for duplicate detection workflow
- Clear separation of concerns

**Scalability**:
- Index table stays small (metadata only)
- Fast hash lookups (indexed columns)
- Perceptual similarity queries efficient

### Why Dual Storage (Object + Index)?

**Object Storage** (Envelopes):
- Encrypted credential blobs
- Portability (can move S3 buckets)
- Large payloads (VCs, evidence)

**Postgres Index** (Metadata):
- Fast queryable metadata
- Complex WHERE clauses
- Joins and aggregations

**Combined**:
- Query by hash (index) → fetch envelope (object storage)
- Best of both worlds

### Why DLR Per Registration?

**Tamper-Proof**:
- Each registration immutably anchored
- DLR contains storage_uri and content_hash
- Verifiable by third parties

**Discoverability**:
- Registration Registry DID lists all registrations
- DLRs resolve to metadata
- Federated access across engines

**Standards Compliance**:
- W3C DID resolution
- cheqd DLR for anchoring
- Interoperable with other systems

## Consequences

### Positive

- ✅ **Fast Queries**: Specialized index optimized for content lookups
- ✅ **Duplicate Detection**: Perceptual hash queries enable similarity search
- ✅ **Scalable**: Dual storage separates concerns
- ✅ **Verifiable**: DLRs provide blockchain anchoring
- ✅ **Portable**: Object storage can migrate
- ✅ **Discoverable**: Registration Registry DID lists all content

### Negative

- ⚠️ **Duplication**: Metadata in both index and envelope
- ⚠️ **Consistency**: Must keep index and object storage in sync
- ⚠️ **Cost**: Each registration creates a DLR (gas cost)
- ⚠️ **Complexity**: More moving parts (storage + index + DLR)

### Trade-offs

- **Performance vs Simplicity**: Specialized index vs generic table
- **Cost vs Verifiability**: DLR per registration vs batch anchoring
- **Consistency vs Availability**: Dual storage sync challenges

## Alternatives Considered

### 1. Generic OVE Index Only
- **Rejected**: Not optimized for content-specific queries
- **Reason**: Hash lookups and perceptual searches slow

### 2. Object Storage Only (No Index)
- **Rejected**: Can't query by hash without scanning all envelopes
- **Reason**: Not scalable, no fast lookups

### 3. Single DLR for All Registrations
- **Rejected**: Can't verify individual registrations
- **Reason**: Want per-registration immutability

### 4. IPFS for Storage
- **Rejected**: Availability concerns, resolution complexity
- **Reason**: Object storage more reliable and faster

## Implementation Details

### Service Initialization

```typescript
// apps/server-cloud/src/server.ts
const registrationRegistryService = new RegistrationRegistryService({
  registrationRegistryDid: process.env.REGISTRATION_REGISTRY_DID,
  objectStorage: s3Adapter,
  indexService: indexService,
  studioClient: studioClient,
  envelopeBuilder: envelopeBuilder,
  customerId: customerId
});
```

### Content Registration Flow

```typescript
// 1. Client uploads content
POST /api/v1/upload
→ Returns: { assetHash, credential }

// 2. Backend creates content registration
const result = await registrationRegistryService.createContentRegistration(
  credential,
  uploadProofDlrId
);
→ { storageUri, dlrId, resourceId, indexEntry }

// 3. Client can query by hash
GET /api/v1/content/registrations/abc123...
→ { envelope, indexEntry }

// 4. Client can find duplicates
POST /api/v1/content/registrations/query
{ "perceptual_hash_soft": "def456..." }
→ [{ indexEntry1 }, { indexEntry2 }, ...]
```

## Future Enhancements

1. **Hamming Distance Search**: Fuzzy perceptual hash matching
2. **Batch DLR Creation**: Group multiple registrations into one DLR
3. **Content Lineage**: Track parent-child relationships (derivatives)
4. **Verification Status**: Mark registrations as verified after identity check
5. **Transfer Custody**: Move envelope from Engine custodian to user custodian
6. **Public Registry API**: Discovery endpoint for registered content
7. **Mnemonic Lookup**: Query by human-readable hash mnemonic

## Testing Strategy

### Unit Tests
- Service methods (create, get, query)
- Index queries (exact, perceptual, filters)
- Envelope building and metadata extraction

### Integration Tests
- Full registration flow (credential → envelope → DLR → index)
- Query by various filters
- Perceptual similarity search
- DLR verification

### E2E Tests
- Upload → registration → query flow
- Duplicate detection workflow
- Public vs private content
- Multi-tenant isolation

## References

- **Implementation**:
  - RegistrationRegistryService: `packages/ove-storage/src/services/registration-registry-service.ts` (line 27-176)
  - IndexService: `packages/ove-storage/src/services/index-service.ts` (line 266-370)
  - Schema: `packages/ove-storage/src/migrations/006-content-registration-index.sql`
  - API Routes: `apps/server-cloud/src/routes/content.ts`
- **Related ADRs**:
  - ADR-028: Two-Tier Storage Architecture - Object storage + index pattern
  - ADR-029: Entity/Custodian Envelope Pattern - Envelope structure
  - ADR-030: Content Registrar DID Pattern - Registration Registry DID
  - ADR-006: Duplicate Detection - Perceptual hashing strategy
  - ADR-020: Proof Anchoring via DLRs - DLR creation

---

**This ADR establishes the Content Registration Service architecture that enables fast, queryable content registration with duplicate detection, verifiable anchoring, and scalable storage.**

