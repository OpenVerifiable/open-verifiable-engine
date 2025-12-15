# Presigned Upload Implementation Comparison

## ove-storage vs ov-content-manager

### Similarities
- Both use S3-compatible storage (SeaweedFS/MinIO)
- Both generate presigned URLs for direct client-to-S3 uploads
- Both validate MIME types before upload
- Both use two-step process: presign → upload → process

### Key Differences

#### 1. **S3 Client Library**
- **ov-content-manager**: Uses MinIO client directly (`minioClient.presignedPutObject()`)
- **ove-storage**: Uses AWS SDK v3 (`@aws-sdk/s3-request-presigner` with `getSignedUrl()`)
  - ✅ More standard, works with any S3-compatible storage
  - ✅ Better TypeScript support
  - ✅ More flexible for future AWS integration

#### 2. **File Size Validation**
- **ov-content-manager**: Validates file size BEFORE generating presigned URL
  ```typescript
  if (contentLength && contentLength > maxFileSizeBytes) {
    res.status(413).json({ error: 'File too large...' });
  }
  ```
- **ove-storage**: ✅ Now validates file size in presign endpoint (added)
  - Prevents unnecessary presigned URL generation for oversized files

#### 3. **Security & Access Control**
- **ov-content-manager**: 
  - DID-based access control (`/b/:did/presign`)
  - Validates key prefixes (`users/${userId}/`)
  - User-scoped storage buckets
- **ove-storage**: 
  - Tenant/user scoping in object keys (`uploads/${tenantId}/${userId}/`)
  - ✅ Added tenant context validation
  - Uses tenant middleware for RLS

#### 4. **Metadata Storage**
- **ov-content-manager**: Uses in-memory `urlStore` with expiration
- **ove-storage**: ✅ Uses in-memory `uploadMetadata` Map with TTL
  - Stores MIME type and filename for retrieval in complete endpoint
  - Auto-cleanup of expired entries

#### 5. **Rate Limiting**
- **ov-content-manager**: Uses `express-rate-limit` on storage routes
- **ove-storage**: ⚠️ Not yet implemented (should add)

#### 6. **MIME Type Handling**
- **ov-content-manager**: Passes `contentType` in presigned URL headers
- **ove-storage**: ✅ Stores MIME type in metadata, retrieves in complete endpoint
  - More reliable than inferring from filename

#### 7. **Object Key Generation**
- **ov-content-manager**: User-scoped paths (`users/${userDID}/uploads/${name}/${fileId}`)
- **ove-storage**: Tenant/user-scoped with sanitization
  ```typescript
  const keyPrefix = tenantId 
    ? `uploads/${tenantId}${userId ? `/${userId}` : ''}`
    : 'uploads';
  const objectKey = `${keyPrefix}/${timestamp}-${randomId}-${sanitizedFileName}`;
  ```

### Improvements Made to ove-storage
1. ✅ Added file size validation in presign endpoint
2. ✅ Added metadata storage for MIME type retrieval
3. ✅ Added tenant/user scoping in object keys
4. ✅ Added filename sanitization
5. ✅ Improved error handling with specific error codes
6. ✅ Auto-cleanup of expired metadata

### Recommendations
1. ⚠️ Add rate limiting (similar to ov-content-manager)
2. ⚠️ Consider Redis/database for metadata storage in production
3. ⚠️ Add bucket size checking (ov-content-manager has TODO for this)
4. ✅ Consider adding upload progress tracking
5. ✅ Add presigned download URL endpoint (already implemented in S3Adapter)








