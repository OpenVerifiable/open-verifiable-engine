# ADR 007: Upload Validation Policy

**Status**: Accepted  
**Date**: 2025-11-22  
**Deciders**: Core Engineering Team  

## Context

The public ingestion endpoint (`POST /ingest`) accepts files from anonymous and authenticated users. Without validation, the system is vulnerable to:
1. **Resource Exhaustion**: Large file uploads consuming disk/memory
2. **Malicious Content**: Executable files, malware, or exploits
3. **Storage Abuse**: Users uploading non-media content to bypass quotas

## Decision

We implement **server-side validation** with configurable limits and a MIME type whitelist.

### File Size Limits

```typescript
const FILE_SIZE_LIMITS = {
  ANONYMOUS: 100 * 1024 * 1024,  // 100 MB
  AUTHENTICATED: 500 * 1024 * 1024, // 500 MB (future)
  VERIFIED: 2 * 1024 * 1024 * 1024  // 2 GB (future)
};
```

**Enforcement Point**: Before reading the multipart stream, check `content-length` header or abort after threshold bytes.

### MIME Type Whitelist

```typescript
const ALLOWED_MIME_TYPES = [
  // Images
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/heic',
  // Videos
  'video/mp4', 'video/quicktime', 'video/x-msvideo',
  // Documents (for future use)
  'application/pdf'
];
```

**Rationale**: Whitelist approach is safer than blacklist (can't anticipate all malicious types).

### Validation Flow

```typescript
fastify.post('/ingest', async (req, reply) => {
  const contentLength = parseInt(req.headers['content-length'] || '0');
  const maxSize = process.env.MAX_FILE_SIZE_MB 
    ? parseInt(process.env.MAX_FILE_SIZE_MB) * 1024 * 1024 
    : 100 * 1024 * 1024;

  // 1. Size check
  if (contentLength > maxSize) {
    return reply.status(413).send({ 
      error: 'File too large', 
      code: 'FILE_TOO_LARGE',
      maxSize: `${maxSize / (1024 * 1024)} MB`
    });
  }

  const data = await req.file();
  if (!data) return reply.status(400).send({ error: 'No file uploaded' });

  // 2. MIME type check
  if (!ALLOWED_MIME_TYPES.includes(data.mimetype)) {
    return reply.status(415).send({ 
      error: 'Unsupported file type', 
      code: 'UNSUPPORTED_MEDIA_TYPE',
      allowed: ALLOWED_MIME_TYPES
    });
  }

  // 3. Proceed with ingestion
  const result = await engine.ingest(...);
});
```

### Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `FILE_TOO_LARGE` | 413 | Exceeds size limit |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | MIME type not allowed |
| `MISSING_FILE` | 400 | No file in request |

## Consequences

### Positive:
- **Security**: Prevents malicious file uploads
- **Cost Control**: Limits storage consumption
- **User Feedback**: Clear error messages guide users

### Negative:
- **Flexibility**: May block legitimate edge cases (e.g., `image/tiff`)
- **Maintenance**: Whitelist requires updates as new formats emerge

## Future Enhancements

1. **Magic Number Validation**: Verify file signature matches MIME type (prevent spoofing)
2. **Virus Scanning**: Integrate ClamAV or VirusTotal API (Epic 4)
3. **Rate Limiting**: Per-IP and per-entity upload quotas (Epic 2)

## References
- OriginVault Validation: `ov-content-manager/packages/ov-storage/src/app/routes/anonymous.ts` (lines 20-24)
- OriginVault Size Checks: `ov-vault-agent/src/services/putVcService.ts` (line 186)
- RFC 7231 Status Codes: https://tools.ietf.org/html/rfc7231



