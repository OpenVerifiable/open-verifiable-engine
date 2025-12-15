# Phase 2: Content Registration DLR Storage

**Status**: 🆕 Not Started  
**Duration**: 2-3 weeks  
**Dependencies**: Phase 1 ✅

## Goal
Store Content Registration credentials using the two-tier storage:
1. **Full credential → Object Storage**: Complete envelope stored in MinIO/S3
2. **Index metadata → Postgres**: Queryable fields in `content_registration_index`
3. **DLR on Cheqd**: Reference stored as DLR on Content Registrar DID

## Storage Flow

```
Content Registration Credential Created
  ↓
1. Store full envelope in Object Storage (MinIO/S3)
   → Get storage_uri (s3://ove-envelopes/entities/{entity_id}/{object_id}.json)
  ↓
2. Create DLR on Cheqd Content Registrar DID
   → Store storage_uri + metadata as DLR
   → Get dlr_id
  ↓
3. Insert index entry in Postgres
   → Extract queryable fields
   → Store in content_registration_index
   → Link to storage_uri and dlr_id
```

## Implementation Tasks

### Task 2.1: Content Registrar DID Setup
- [ ] Create Content Registrar DID on cheqd-testnet
- [ ] Configure DID with service endpoints
- [ ] Document DID in environment variables
- [ ] **Code Location**: `packages/ove-studio-client/src/content-registrar-did.ts`

### Task 2.2: OVE Envelope Creation
- [ ] Create OVE envelope from Content Registration credential
- [ ] Encrypt credential data (if needed)
- [ ] Store in object storage
- [ ] Get storage_uri
- [ ] **Code Location**: `packages/ove-storage/src/services/envelope-builder.ts`

### Task 2.3: DLR Creation with Storage Reference
- [ ] Create DLR on Content Registrar DID
- [ ] Include storage_uri in DLR metadata
- [ ] Store minimal reference data in DLR
- [ ] Get dlr_id
- [ ] **Code Location**: `packages/ove-storage/src/services/content-registration-dlr.ts`

### Task 2.4: Index Synchronization
- [ ] Extract index metadata from credential
- [ ] Insert into `content_registration_index`
- [ ] Link to storage_uri and dlr_id
- [ ] Handle failures gracefully (rollback if needed)
- [ ] **Code Location**: `packages/ove-storage/src/services/content-registration-index.ts`

### Task 2.5: Registration Workflow Integration
- [ ] Integrate with existing content registration flow
- [ ] Create Content Registration credential
- [ ] Store envelope in object storage
- [ ] Create DLR on Cheqd
- [ ] Update index in Postgres
- [ ] **Code Location**: `packages/ove-engine-core/src/registration/content-registration-service.ts`

## Data Flow Example

### 1. Store Envelope in Object Storage
```typescript
const envelope: OVEEnvelope = {
  id: "urn:ove:object:0b5e7c0e-5f9a-4d74-9b2e-5a918c8a9f77",
  entity_id: "did:cheqd:testnet:creator123",
  custodian_id: "did:web:storage.originvault.me",
  schema_uri: "https://schemas.ove.dev/content-registration/v1",
  schema_version: "1.0.0",
  created_at: "2025-01-14T10:00:00Z",
  updated_at: "2025-01-14T10:00:00Z",
  status: "active",
  content_type: "application/vc+json",
  size: 2048,
  content_hash: "sha256-abc123...",
  storage_uri: "s3://ove-envelopes/entities/creator123/0b5e7c0e.json",
  tags: ["content-registration", "image"],
  labels: {
    "ove.namespace": "creator:lens",
  },
  projection: {
    registration_status: "published",
    is_public: true,
  },
  payload_b64: "BASE64(encrypted_credential_data)",
  crypto: { /* encryption metadata */ }
};

// Store in MinIO/S3
const storageUri = await objectStorage.storeEnvelope(
  envelope.entity_id,
  envelope.id,
  envelope
);
// Returns: "s3://ove-envelopes/entities/creator123/0b5e7c0e.json"
```

### 2. Create DLR on Cheqd
```typescript
// DLR contains reference to object storage
const dlrData = {
  storage_uri: storageUri,
  content_hash: envelope.content_hash,
  entity_id: envelope.entity_id,
  registered_at: envelope.created_at,
};

const dlr = await studioClient.createResource(
  contentRegistrarDid,
  {
    name: `content-registration-${envelope.content_hash.substring(0, 16)}`,
    type: 'content-registration',
    data: Buffer.from(JSON.stringify(dlrData)).toString('base64'),
    encoding: 'base64',
  }
);
// Returns: { resourceId: "...", dlrId: "did:cheqd:testnet:.../resource/..." }
```

### 3. Insert Index Entry
```typescript
await indexService.insertContentRegistration({
  entity_id: envelope.entity_id,
  custodian_id: envelope.custodian_id,
  content_hash: envelope.content_hash,
  perceptual_hash_soft: credential.credentialSubject['ov:softPerceptualHash'],
  perceptual_hash_medium: credential.credentialSubject['ov:mediumPerceptualHash'],
  perceptual_hash_precise: credential.credentialSubject['ov:precisePerceptualHash'],
  storage_uri: storageUri,
  dlr_id: dlr.dlrId,
  resource_id: dlr.resourceId,
  is_publicly_accessible: !!credential.credentialSubject['schema:url'],
  public_url: credential.credentialSubject['schema:url'],
  storage_path: credential.credentialSubject['ov:path'],
  registration_status: credential.credentialSubject['ov:status'],
  account_id: credential.credentialSubject['schema:accountId'],
  registered_at: envelope.created_at,
});
```

## Acceptance Criteria
- ✅ Content Registration credentials stored as OVE envelopes in object storage
- ✅ DLRs created on Cheqd with storage references
- ✅ Index entries created in Postgres with minimal metadata
- ✅ Full credentials retrievable from object storage via storage_uri
- ✅ Registration workflow end-to-end functional

## Metrics to Track
- **Total Content Registrations**: Count in `content_registration_index`
- **Publicly Accessible**: Count where `is_publicly_accessible = true`
- **Object Storage Utilization**: Size of stored envelopes
- **DLR Creation Success Rate**: Successful DLRs / total attempts
- **Index Sync Success Rate**: Successful index updates / envelope stores

## Related ADRs
- ADR 030: Content Registrar DID Pattern
- ADR 018: cheqd-studio Integration
- ADR 020: Proof Anchoring DLRs

## Next Phase
→ Phase 3: Duplicate Query Service (queries index + fetches from object storage)




