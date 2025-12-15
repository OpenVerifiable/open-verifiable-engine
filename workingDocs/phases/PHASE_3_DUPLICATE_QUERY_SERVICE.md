# Phase 3: Duplicate Query Service

**Status**: 🆕 Not Started  
**Duration**: 2-3 weeks  
**Dependencies**: Phase 2 ✅

## Goal
Build query service that searches for duplicates using both Postgres index (fast) and object storage (source of truth), with optional Cheqd DLR verification.

## Architecture

### Query Strategy
1. **Fast Path (Postgres Index)**: Query index for hash/perceptual hash matches
2. **Source of Truth (Object Storage)**: Fetch full credentials from object storage for matched resources
3. **DLR Verification (Optional)**: Verify DLR exists on Cheqd for additional trust
4. **DID Resolution**: Resolve DIDs to get service endpoints for content retrieval

### Query Flow
```
User Query (hash or perceptualHash)
  ↓
Query Postgres Index (fast filtering)
  ↓
Get storage_uri and dlr_id for matches
  ↓
Fetch Envelopes from Object Storage (full credentials)
  ↓
Optional: Verify DLRs on Cheqd
  ↓
Resolve DIDs (get service endpoints)
  ↓
Return matches with full metadata
```

## Implementation Tasks

### Task 3.1: Hash-Based Query Service
- [ ] Query Postgres index by exact hash match
- [ ] Fetch envelopes from object storage for matched resources
- [ ] Parse Content Registration credentials from envelopes
- [ ] **Code Location**: `packages/ove-storage/src/services/duplicate-query-service.ts`

### Task 3.2: Perceptual Hash Query Service
- [ ] Query Postgres index by perceptual hash (Hamming distance)
- [ ] Calculate similarity scores
- [ ] Fetch envelopes from object storage for matched resources
- [ ] **Code Location**: `packages/ove-storage/src/services/duplicate-query-service.ts`

### Task 3.3: Hamming Distance Calculation
- [ ] Implement efficient Hamming distance calculation
- [ ] Support all three perceptual hash levels (soft, medium, precise)
- [ ] Return similarity scores (0-1)
- [ ] **Code Location**: `packages/ove-storage/src/utils/hamming-distance.ts`

### Task 3.4: DLR Verification (Optional)
- [ ] Verify DLR exists on Cheqd for matched resources
- [ ] Cross-reference DLR metadata with index
- [ ] **Code Location**: `packages/ove-storage/src/services/dlr-verification-service.ts`

### Task 3.5: DID Resolution & Service Endpoints
- [ ] Resolve DIDs to get service endpoints
- [ ] Extract storage URLs from service endpoints
- [ ] Construct content retrieval URLs
- [ ] **Code Location**: `packages/ove-storage/src/services/did-resolution-service.ts`

### Task 3.6: API Endpoint
- [ ] Create `/api/v1/duplicates/search` endpoint
- [ ] Accept `assetHash` or `perceptualHash` parameters
- [ ] Return matches with full metadata
- [ ] **Code Location**: `apps/server-cloud/src/routes/duplicates.ts`

## Query Implementation

### Exact Hash Query
```typescript
async findExactMatches(assetHash: string): Promise<DuplicateMatch[]> {
  // 1. Query Postgres index
  const indexMatches = await db.query(`
    SELECT * FROM content_registration_index
    WHERE content_hash = $1
  `, [assetHash]);
  
  // 2. Fetch full envelopes from object storage
  const matches = await Promise.all(
    indexMatches.map(async (indexMatch) => {
      const envelope = await objectStorage.getEnvelope(indexMatch.storage_uri);
      const credential = JSON.parse(
        Buffer.from(envelope.payload_b64, 'base64').toString('utf-8')
      );
      
      return {
        did: indexMatch.entity_id,
        resourceId: indexMatch.resource_id,
        assetHash: indexMatch.content_hash,
        evidenceType: 'hash.match' as const,
        similarity: 1.0,
        // ... extract other fields from credential
      };
    })
  );
  
  return matches;
}
```

### Perceptual Hash Query
```typescript
async findSimilarMatches(
  perceptualHash: string,
  threshold: number = 8
): Promise<DuplicateMatch[]> {
  // 1. Query Postgres index with Hamming distance
  // Note: This requires a custom function or application-level filtering
  const candidates = await db.query(`
    SELECT * FROM content_registration_index
    WHERE perceptual_hash_soft IS NOT NULL
       OR perceptual_hash_medium IS NOT NULL
       OR perceptual_hash_precise IS NOT NULL
  `);
  
  // 2. Calculate Hamming distance and filter
  const matches = [];
  for (const candidate of candidates) {
    const distances = [
      candidate.perceptual_hash_soft ? 
        hammingDistance(perceptualHash, candidate.perceptual_hash_soft) : Infinity,
      candidate.perceptual_hash_medium ? 
        hammingDistance(perceptualHash, candidate.perceptual_hash_medium) : Infinity,
      candidate.perceptual_hash_precise ? 
        hammingDistance(perceptualHash, candidate.perceptual_hash_precise) : Infinity,
    ];
    
    const minDist = Math.min(...distances);
    if (minDist <= threshold) {
      const similarity = Math.max(0, 1 - (minDist / 256));
      
      // Fetch full envelope
      const envelope = await objectStorage.getEnvelope(candidate.storage_uri);
      const credential = JSON.parse(
        Buffer.from(envelope.payload_b64, 'base64').toString('utf-8')
      );
      
      matches.push({
        did: candidate.entity_id,
        resourceId: candidate.resource_id,
        assetHash: candidate.content_hash,
        perceptualHashes: {
          soft: candidate.perceptual_hash_soft,
          medium: candidate.perceptual_hash_medium,
          precise: candidate.perceptual_hash_precise,
        },
        evidenceType: 'phash.similarity' as const,
        similarity,
        // ... extract other fields
      });
    }
  }
  
  // Sort by similarity
  return matches.sort((a, b) => (b.similarity || 0) - (a.similarity || 0));
}
```

## Acceptance Criteria
- ✅ Can query duplicates by exact hash
- ✅ Can query duplicates by perceptual hash with similarity scores
- ✅ Returns full credential data from object storage
- ✅ Includes service endpoints for content retrieval
- ✅ API endpoint functional and tested
- ✅ Handles missing envelopes gracefully

## Performance Considerations
- **Index Query**: Should be < 100ms for hash lookups
- **Object Storage Fetch**: Batch fetch envelopes in parallel
- **Hamming Distance**: Consider pre-computing or using Postgres extensions for large datasets
- **Caching**: Cache frequently queried hashes

## Metrics to Track
- Query response time (index query + envelope fetch)
- Number of matches per query
- Object storage fetch success rate
- DID resolution success rate
- Average similarity scores

## Related ADRs
- ADR 006: Duplicate Detection Strategy
- ADR 028: Two-Tier Storage Architecture
- ADR 018: cheqd-studio Integration

## Next Phase
→ Phase 4: UI Integration & Match Display




