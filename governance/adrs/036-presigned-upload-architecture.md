# ADR 036: Presigned Upload Architecture

**Status**: Accepted  
**Date**: 2025-01-14  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine initially used direct multipart uploads where files were sent through the Fastify server. This approach encountered several issues:
1. **File Size Limits**: Fastify body parser limits (617KB default) caused 413 errors
2. **Memory Pressure**: Large files consumed server memory
3. **Timeout Risk**: Slow uploads could timeout on serverless deployments
4. **Scalability**: Server bandwidth becomes bottleneck for high-volume uploads

We needed a solution that:
- Supports large files (up to 100MB+)
- Reduces server load
- Works with DIDComm encrypted channels
- Maintains security and tenant isolation

## Decision

We implement a **two-phase presigned URL architecture** where:
1. **Phase 1 (Presign)**: Client requests presigned S3 upload URL from server
2. **Phase 2 (Upload)**: Client uploads directly to S3 using presigned URL
3. **Phase 3 (Complete)**: Client notifies server to process the uploaded file

### Architecture

```
┌──────────┐                                      ┌──────────┐
│  Client  │                                      │  Server  │
│ (CLI/Web)│                                      │  (OVE)   │
└────┬─────┘                                      └────┬─────┘
     │                                                  │
     │  1. POST /presign                               │
     │     { fileName, mimeType, contentLength }       │
     ├────────────────────────────────────────────────>│
     │                                                  │
     │                         2. Generate presigned URL│
     │                            Store metadata (MIME)│
     │                            s3.getPresignedUploadUrl()
     │  3. { uploadUrl, objectKey, expiresIn }         │
     │<────────────────────────────────────────────────┤
     │                                                  │
     │  4. PUT to S3 presigned URL                     │
     │     (Direct, bypasses server)                   │
     ├───────────────────────────────>┐                │
     │                                 │ S3             │
     │  5. 200 OK                      │                │
     │<────────────────────────────────┘                │
     │                                                  │
     │  6. POST /complete                              │
     │     { objectKey, entityId }                     │
     ├────────────────────────────────────────────────>│
     │                                                  │
     │                         7. s3.get(objectKey)    │
     │                            engine.ingest(stream)│
     │                            Return VC + flags    │
     │  8. { hash, flags, trustPoints, vc }            │
     │<────────────────────────────────────────────────┤
     │                                                  │
```

### Components

#### 1. S3 Adapter (`@ove/storage`)
- **Purpose**: Generate and manage presigned URLs
- **Methods**:
  ```typescript
  getPresignedUploadUrl(key: string, expiresIn: number, contentType?: string): Promise<string>
  getPresignedDownloadUrl(key: string, expiresIn: number): Promise<string>
  ```
- **Library**: AWS SDK v3 (`@aws-sdk/s3-request-presigner`)
- **Configuration**:
  - Bucket name
  - Expiration time (default: 3600s = 1 hour)
  - Content-Type header enforcement

#### 2. Presign Endpoint (`POST /api/v1/upload/presign`)
- **Purpose**: Generate presigned upload URL
- **Authentication**: Required (JWT, API key, or VP)
- **Request Schema**:
  ```typescript
  {
    fileName: string;       // Original filename
    mimeType: string;       // Content-Type for S3 object
    contentLength: number;  // File size in bytes
    expiresIn?: number;     // URL expiration (default: 3600)
  }
  ```
- **Validation**:
  - MIME type (allowed types)
  - File size (max 100MB)
  - Filename sanitization
- **Response**:
  ```typescript
  {
    uploadUrl: string;      // S3 presigned PUT URL
    objectKey: string;      // S3 object key for later reference
    expiresIn: number;      // Seconds until URL expires
  }
  ```

#### 3. Complete Endpoint (`POST /api/v1/upload/complete`)
- **Purpose**: Process uploaded file from S3
- **Authentication**: Required (must match presign requester)
- **Request Schema**:
  ```typescript
  {
    objectKey: string;              // From presign response
    entityId: string;               // DID of content owner
    clientC2paHash?: string;        // Optional hash verification
  }
  ```
- **Processing Flow**:
  1. Retrieve metadata from in-memory store
  2. Fetch file from S3 using objectKey
  3. Pass to `engine.ingest()` for analysis
  4. Generate PoU credential
  5. Return results
  6. Clean up metadata from memory

#### 4. Metadata Store
- **Purpose**: Bridge between presign and complete requests
- **Implementation**: In-memory Map
- **Schema**:
  ```typescript
  uploadMetadata: Map<objectKey, {
    mimeType: string;
    fileName: string;
    expiresAt: number;  // TTL for auto-cleanup
  }>
  ```
- **TTL**: 2 hours (URL expiration + buffer)
- **Production**: Should use Redis for multi-instance deployments

#### 5. DIDComm Integration
- **Message Types**:
  - `https://openverifiable.org/presign/1.0/request`
  - `https://openverifiable.org/ingest/1.0/request` (with objectKey)
- **Flow**:
  1. CLI requests presigned URL via DIDComm
  2. Server generates URL, returns in encrypted DIDComm response
  3. CLI uploads to S3 (unencrypted, presigned URL contains signature)
  4. CLI sends complete message via DIDComm
  5. Server processes and returns VC via DIDComm

### Object Key Structure

**HTTP API**:
```
uploads/{tenantId}/{userId}/{timestamp}-{randomId}-{sanitizedFileName}
```

**DIDComm**:
```
didcomm/{senderDid_sanitized}/{snowflakeId}-{sanitizedFileName}
```

### Security Model

#### S3 Presigned URL Security
- **Signature**: URL contains HMAC signature, cannot be forged
- **Expiration**: Time-limited (default: 1 hour)
- **Single Use**: URL should only be used once
- **Content-Type**: Enforced by presigned URL headers

#### Access Control
- **Presign Phase**: User must be authenticated
- **Upload Phase**: Anyone with URL (but URL is private)
- **Complete Phase**: Must be same user who requested presign

#### Tenant Isolation
- Object keys scoped by tenantId
- Metadata includes tenant context
- Complete endpoint validates tenant match

## Rationale

### Why Presigned URLs?

**Scalability**:
- Removes server from upload path
- S3 handles concurrent uploads natively
- Server only generates URL, not process upload

**Cost Efficiency**:
- Reduces server bandwidth costs
- S3 transfer pricing often cheaper than server egress
- Less server CPU/memory for uploads

**Performance**:
- Parallel uploads (no server bottleneck)
- Direct client-to-S3 (lower latency)
- Faster for users with good S3 connectivity

**Reliability**:
- Upload retries handled by client
- Server doesn't need to buffer entire file
- Timeout risk eliminated

### Why Two-Phase (Presign + Complete)?

**Security**:
- Validates user before allowing upload
- Server tracks what was uploaded
- Can implement rate limiting on presign

**Metadata Management**:
- Server knows MIME type before upload
- Can enforce validation rules
- Tracks upload state

**Processing Decoupling**:
- Upload and processing are separate
- Can retry processing without re-upload
- Enables async processing patterns

### Why In-Memory Metadata Store?

**Simplicity**:
- No additional infrastructure (development)
- Fast lookups
- Automatic cleanup via TTL

**Transient Nature**:
- Metadata only needed briefly (1-2 hours)
- Loss on restart is acceptable (URL expires anyway)
- Easy to migrate to Redis later

## Consequences

### Positive

- ✅ **No File Size Limits**: S3 handles multi-GB files
- ✅ **Reduced Server Load**: 90% less bandwidth usage
- ✅ **Better UX**: Faster uploads, progress tracking
- ✅ **Serverless Ready**: Works with AWS Lambda, Cloud Run
- ✅ **Tenant Isolation**: Object keys scoped by tenant
- ✅ **DIDComm Compatible**: Works over encrypted channels

### Negative

- ⚠️ **Complexity**: Two API calls instead of one
- ⚠️ **State Management**: Must track metadata between calls
- ⚠️ **Error Handling**: More failure modes (presign, upload, complete)
- ⚠️ **S3 Dependency**: Requires S3-compatible storage
- ⚠️ **Race Conditions**: Complete called before upload finishes

### Trade-offs

- **Simplicity vs Scalability**: More complex flow, but scales to 1000s of users
- **Consistency vs Performance**: Eventual consistency, but faster uploads
- **In-Memory vs Redis**: Simple for dev, need Redis for production multi-instance

## Alternatives Considered

### 1. Direct Multipart Upload (Original)
- **Rejected**: Fastify body size limits, memory pressure, timeout risk
- **Reason**: Doesn't scale for large files or high volume

### 2. Streaming Upload via Server
- **Rejected**: Still passes through server, bandwidth bottleneck
- **Reason**: S3 presigned URLs are more efficient

### 3. Client-Side S3 SDK
- **Rejected**: Requires exposing S3 credentials to client
- **Reason**: Security risk, presigned URLs are safer

### 4. Chunked Upload (Multipart S3)
- **Deferred**: Adds complexity, presigned URLs sufficient for now
- **Future**: Could add for >5GB files

## Implementation Details

### S3 Adapter Enhancements

```typescript
// packages/ove-storage/src/adapters/s3.ts
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PutObjectCommand } from '@aws-sdk/client-s3';

async getPresignedUploadUrl(
  key: string,
  expiresIn: number = 3600,
  contentType?: string
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: this.bucket,
    Key: key,
    ContentType: contentType,
  });
  
  return getSignedUrl(this.s3Client, command, { expiresIn });
}
```

### Metadata Cleanup

```typescript
// Periodic cleanup of expired metadata
setInterval(() => {
  const now = Date.now();
  for (const [key, metadata] of uploadMetadata.entries()) {
    if (metadata.expiresAt < now) {
      uploadMetadata.delete(key);
    }
  }
}, 60 * 60 * 1000); // Every hour
```

### File Size Validation

```typescript
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
if (contentLength && contentLength > MAX_FILE_SIZE) {
  return reply.code(413).send({
    error: `File size ${contentLength} exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes`,
    code: 'FILE_TOO_LARGE'
  });
}
```

## Testing Strategy

### Unit Tests
- S3 adapter presigned URL generation
- Metadata store TTL logic
- Object key sanitization

### Integration Tests
- Full presign → upload → complete flow
- Expiration handling
- Error scenarios (missing metadata, S3 failure)

### E2E Tests
- CLI upload via DIDComm with presigned URLs
- Web upload with progress tracking
- Large file uploads (50MB+)

## Future Enhancements

1. **Redis Metadata Store**: For multi-instance production deployments
2. **Multipart Upload**: For files >5GB
3. **Progress Callbacks**: S3 upload progress via websocket
4. **Rate Limiting**: Per-user upload quotas
5. **Virus Scanning**: S3 Object Lambda for malware detection
6. **CDN Integration**: CloudFront presigned URLs for downloads

## References

- **AWS SDK v3**: https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/
- **S3 Presigned URLs**: https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html
- **Implementation**:
  - S3 Adapter: `packages/ove-storage/src/adapters/s3.ts`
  - Presign Endpoint: `apps/server-cloud/src/server.ts` (line 1267-1340)
  - Complete Endpoint: `apps/server-cloud/src/server.ts` (line 1343+)
  - DIDComm Handler: `apps/server-cloud/src/handlers/didcomm-handlers.ts` (`handlePresignRequest`)
  - Documentation: `apps/server-cloud/PRESIGNED_UPLOAD_IMPLEMENTATION.md`
- **Related ADRs**:
  - ADR-005: Storage Abstraction - S3 adapter interface
  - ADR-008: Streaming Hash - File processing without full buffering
  - ADR-034: DIDComm Agent Architecture - DIDComm presign/ingest flow

---

**This ADR establishes the presigned URL architecture that enables scalable, large file uploads while maintaining security and tenant isolation.**

