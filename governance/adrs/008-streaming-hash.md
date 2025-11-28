# ADR 008: Streaming Hash Architecture

**Status**: Accepted  
**Date**: 2025-11-22  
**Deciders**: Core Engineering Team  

## Context

The current implementation buffers the entire upload into memory before computing the SHA-256 hash. This works for small files (<50MB) but is inefficient for large videos or high-resolution images, potentially causing:
1. **Memory Pressure**: 10 concurrent 500MB uploads = 5GB RAM
2. **Latency**: Users wait for full buffer before processing starts
3. **Scalability**: Horizontal scaling limited by memory per instance

## Decision

We adopt a **hybrid streaming approach**:
- **SHA-256**: Computed via streaming hash (no buffering)
- **pHash/EXIF**: Requires full buffer (acceptable for images, deferred for videos)
- **S3 Upload**: Passthrough stream to storage

### Architecture

```typescript
async ingest(fileStream: Readable, entityId: string, mimeType: string) {
  const hash = createHash('sha256');
  const chunks: Buffer[] = []; // Only for pHash/EXIF
  const isImage = mimeType.startsWith('image/');
  
  // Tee the stream: hash + optional buffering
  for await (const chunk of fileStream) {
    hash.update(chunk);
    if (isImage && chunks.length < 100) { // Cap at ~50MB for pHash
      chunks.push(chunk);
    }
  }
  
  const sha256 = hash.digest('hex');
  const buffer = isImage ? Buffer.concat(chunks) : null;
  
  // Image analysis (only if buffered)
  const imageAnalysis = buffer 
    ? await imageProcessor.analyze(buffer, mimeType)
    : {};
  
  // C2PA (only if buffered)
  const c2paInfo = buffer
    ? await c2paReader.read(buffer)
    : { hasManifest: false };
  
  // Store asset (re-stream from storage or use buffer)
  await storage.put(`assets/${sha256}`, buffer || sha256);
  
  // Continue with VC issuance...
}
```

### Trade-offs

| Approach | Memory | Latency | Complexity | Choice |
|----------|--------|---------|------------|--------|
| Full Buffer | High | High | Low | ❌ Current |
| Full Stream | Low | Low | High | ❌ Complex |
| **Hybrid** | **Medium** | **Medium** | **Medium** | ✅ **Chosen** |

**Rationale**: 
- Videos >100MB: Stream hash, skip pHash/EXIF (not critical for MVP)
- Images <50MB: Buffer for full analysis
- Future: Streaming pHash using frame sampling (Epic 5)

### Implementation Details

#### Option A: PassThrough Stream (Chosen)
```typescript
import { PassThrough } from 'stream';

const pass = new PassThrough();
const hashStream = createHash('sha256');

fileStream.pipe(pass); // Send to S3
pass.on('data', chunk => hashStream.update(chunk));

await Promise.all([
  storage.put(key, pass),
  new Promise(resolve => pass.on('end', resolve))
]);

const hash = hashStream.digest('hex');
```

#### Option B: Temp File Fallback
For systems without stream support, write to `/tmp` and process in chunks.

## Consequences

### Positive:
- **Scalability**: 10x reduction in memory footprint for large files
- **Responsiveness**: Hash computation starts immediately
- **S3 Efficiency**: Direct stream upload (no double buffering)

### Negative:
- **Image Analysis**: Still requires buffering for pHash/EXIF (acceptable for images)
- **Complexity**: More error paths (stream failures, partial uploads)
- **Testing**: Requires mocking Readable streams correctly

## Future Enhancements

1. **Video pHash**: Sample frames at intervals, compute per-frame hashes (Epic 5)
2. **Chunked Upload**: Support resumable uploads for >1GB files (Epic 7)
3. **Edge Processing**: Hash computation in CDN/edge workers (Epic 9)

## Alternatives Considered

1. **Full Buffering (Rejected)**: Current approach, doesn't scale
2. **Worker Threads (Deferred)**: Offload hashing to separate thread, adds complexity without major benefit
3. **WASM Hashing (Deferred)**: Faster but requires WASM build pipeline

## References
- Node.js Crypto Streams: https://nodejs.org/api/crypto.html#class-hash
- OriginVault Streaming: `ov-content-manager` uses buffering, not streaming (technical debt we're fixing)
- PassThrough Streams: https://nodejs.org/api/stream.html#class-streampassthrough



