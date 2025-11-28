# ADR 006: Duplicate Detection Strategy

**Status**: Accepted  
**Date**: 2025-11-22  
**Deciders**: Core Engineering Team  

## Context

Users may unintentionally upload the same asset multiple times, or upload slightly modified versions of existing content. To provide trust signals and prevent storage waste, the engine must detect:
1. **Exact Duplicates**: Same SHA-256 hash
2. **Near Duplicates**: Visually similar images with different hashes (due to compression, cropping, filters)

## Decision

We implement a **dual-hash strategy** using cryptographic hashes (SHA-256) and perceptual hashes (pHash) with configurable Hamming distance thresholds.

### Hash Types

#### SHA-256 (Exact Match)
- **Purpose**: Cryptographic content identity
- **Use Case**: Detect byte-for-byte duplicates
- **Storage**: Indexed in `trust_records.hash` (unique constraint)

#### Perceptual Hash (Near Match)
- **Purpose**: Detect visually similar images
- **Algorithm**: `blockhash-core` (16x16 grid, 256-bit hash)
- **Use Case**: Flag uploads that are crops, re-exports, or filtered versions of existing content
- **Storage**: Searchable column in `trust_records` metadata

### Hamming Distance Thresholds

Based on OriginVault's empirical testing:

```typescript
const THRESHOLDS = {
  EXACT: 0,        // Identical perceptual hash
  VERY_SIMILAR: 5, // Minor edits (brightness, small crops)
  SIMILAR: 8,      // Moderate edits (filters, significant crops)
  DIFFERENT: 15+   // Different images
};
```

**Detection Rule**: Flag as duplicate if Hamming distance ≤ 8 bits.

### Implementation Flow

```typescript
// 1. Compute pHash during ingestion
const imageAnalysis = await imageProcessor.analyze(buffer, mimeType);
const pHash = imageAnalysis.pHash; // e.g., "a1b2c3d4..."

// 2. Query database for similar hashes
const similar = await db.findSimilarByPHash(pHash, THRESHOLDS.SIMILAR);

// 3. Add risk flag if duplicates found
if (similar.length > 0) {
  flags.push({
    flagId: 'duplicate_detected',
    severity: 'warning',
    category: 'integrity',
    scope: 'public',
    details: `Found ${similar.length} similar upload(s)`
  });
}
```

### Database Query (Postgres)

```sql
-- Using bit_count for Hamming distance (requires storing pHash as TEXT or BYTEA)
SELECT * FROM trust_records
WHERE bit_count(
  CAST(CAST(metadata->>'pHash' AS TEXT) AS BIT(256)) 
  # CAST('a1b2c3d4...' AS BIT(256))
) <= 8
LIMIT 10;
```

## Consequences

### Positive:
- **User Awareness**: Uploaders are notified of potential re-uploads
- **Storage Efficiency**: Can deduplicate in future (Epic 7)
- **Trust Signal**: Indicates content may have prior provenance

### Negative:
- **Performance**: Database scan for pHash similarity is O(n) without specialized indexing
- **False Positives**: Generic stock images may trigger false duplicates
- **Storage Cost**: pHash adds ~32 bytes per record

## Mitigation Strategies

1. **Indexing**: Use GiST/GIN indexes for bit operations (Postgres extension)
2. **Caching**: Cache recent pHash queries
3. **Thresholds**: Make distance configurable per tenant
4. **Async Processing**: Run duplicate detection in background job (Epic 10)

## Alternatives Considered

1. **No Near-Duplicate Detection (Rejected)**: Users would re-upload variations unknowingly
2. **AI-Based Similarity (Deferred)**: Deep learning embeddings are more accurate but require GPU infrastructure
3. **IPFS Content Addressing (Deferred)**: Would solve exact duplicates but not near-duplicates

## References
- OriginVault Duplicate Detection: `ov-content-manager/packages/ov-storage/src/server.ts` (lines 651-669)
- Hamming Distance: https://en.wikipedia.org/wiki/Hamming_distance
- Blockhash Algorithm: https://github.com/commonsmachinery/blockhash-js



