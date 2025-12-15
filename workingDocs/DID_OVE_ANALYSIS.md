# Analysis of `did:ove` Usage in Open Verifiable Engine

## Executive Summary

`did:ove` is **not a real DID method** - it's used as an **internal placeholder identifier format** throughout the codebase. It serves as a fallback/default value when real DIDs are not available, and is explicitly **not supported** by external services like Cheqd Studio.

## Key Findings

### 1. **No Resolver Implementation**
- There is **no DID resolver** for `did:ove` in the codebase
- The `DIDResolutionService` uses a universal resolver pattern but doesn't handle `did:ove` specifically
- `did:ove` DIDs cannot be resolved to DID documents

### 2. **Usage Patterns**

#### A. Anonymous/Default Identifiers
- **`did:ove:anonymous`** - Used as a fallback when no entity ID is provided
  - Location: `apps/server-cloud/src/server.ts` (lines 1181, 1329)
  - Used in upload endpoints when `x-entity-id` header is missing

#### B. Test Identifiers
- **`did:ove:test`** - Used in test scenarios
  - Location: `test-didcomm-flow.ts`, `test-didcomm-flow.mjs`
  - Location: `apps/server-cloud/src/__e2e__/server-didcomm.e2e.test.ts`
- **`did:ove:test-client`** - Used for test client scenarios
  - Location: `test-didcomm-flow.ts`, `test-didcomm-flow.mjs`

#### C. User Identifiers
- **`did:ove:user:${timestamp}`** - Generated user identifiers
  - Location: `apps/put-web/src/pages/UploadPage.tsx` (lines 2092, 2176)
  - Location: `apps/put-verifiable/src/components/widgets/ContentUploadWidget.tsx` (lines 91, 190)
  - **Note**: Comments indicate "In production, use actual user DID"
  - Generated using `Date.now()` timestamp

#### D. System Identifiers
- **`did:ove:engine`** - Used as verifier DID for evidence access
  - Location: `apps/server-cloud/src/routes/evidence.ts` (line 80)
- **`did:ove:verifier`** - Default verifier DID for presentation requests
  - Location: `packages/ove-vc/src/vp/presentation-handler.ts` (line 38)

#### E. User ID Conversion
- **`did:ove:user:${userId}`** - Converted from plain user IDs
  - Location: `packages/ove-storage/src/services/tenant-service.ts` (line 203)
  - Converts non-DID user IDs to `did:ove` format
  - Comment: "In production, this should resolve the actual DID from the user's identity"

### 3. **Explicit Limitations**

The codebase explicitly notes that `did:ove` is **not supported** by external services:

```typescript
// From apps/server-cloud/src/server.ts (lines 800, 815, 839)
// "Studio doesn't support did:ove or did:key"
// "Only use DIDs that are cheqd DIDs (Studio doesn't support did:ove or did:key)"
```

```typescript
// From apps/server-cloud/src/routes/signing.ts (line 184)
// "Only anchor if we have a valid cheqd DID (Studio doesn't support did:ove or did:key)"
```

### 4. **Current Usage Statistics**

| Pattern | Count | Primary Use Case |
|---------|-------|-----------------|
| `did:ove:anonymous` | 4 | Default/fallback entity ID |
| `did:ove:user:*` | 6 | Temporary user identifiers |
| `did:ove:test*` | 4 | Test scenarios |
| `did:ove:engine` | 1 | System verifier |
| `did:ove:verifier` | 1 | Default verifier |

## Issues and Concerns

### 1. **Production Readiness**
- Multiple comments indicate `did:ove` is temporary/placeholder
- User identifiers use timestamps, which are not stable or unique
- No actual DID resolution or validation

### 2. **Inconsistency**
- Some places use `did:ove:user:${timestamp}` (timestamp-based)
- Others use `did:ove:user:${userId}` (ID-based)
- No standardized format or validation

### 3. **Security Implications**
- `did:ove:anonymous` allows unauthenticated access
- No verification that `did:ove` identifiers are legitimate
- Could be spoofed easily

### 4. **Integration Limitations**
- Cannot be used with Cheqd Studio for anchoring
- Cannot be resolved to DID documents
- Not compatible with standard DID resolvers

## Recommendations

### Short-term
1. **Document the placeholder nature** - Add clear documentation that `did:ove` is internal-only
2. **Standardize format** - Choose one format for user identifiers (either timestamp or user ID)
3. **Add validation** - Reject `did:ove` DIDs in production environments where real DIDs are required

### Medium-term
1. **Replace with real DIDs** - Migrate to actual DID methods (`did:key`, `did:web`, `did:cheqd`)
2. **Implement proper user DID management** - Store and retrieve actual user DIDs from identity system
3. **Remove anonymous fallback** - Require authentication and real DIDs for all operations

### Long-term
1. **Implement `did:ove` resolver** (if keeping the method) - Create a proper DID method specification and resolver
2. **OR deprecate `did:ove`** - Remove all usage and migrate to standard DID methods

## Code Locations

### Server-side
- `apps/server-cloud/src/server.ts` - Default entity IDs (lines 1181, 1329)
- `apps/server-cloud/src/routes/evidence.ts` - Engine verifier (line 80)
- `apps/server-cloud/src/routes/signing.ts` - Comments about limitations (line 184)
- `packages/ove-storage/src/services/tenant-service.ts` - User ID conversion (line 203)
- `packages/ove-vc/src/vp/presentation-handler.ts` - Default verifier (line 38)

### Client-side
- `apps/put-web/src/pages/UploadPage.tsx` - User identifiers (lines 2092, 2176)
- `apps/put-verifiable/src/components/widgets/ContentUploadWidget.tsx` - User identifiers (lines 91, 190)

### Tests
- `test-didcomm-flow.ts` - Test identifiers (lines 57, 126)
- `test-didcomm-flow.mjs` - Test identifiers (lines 57, 125)
- `apps/server-cloud/src/__e2e__/server-didcomm.e2e.test.ts` - Test identifiers (line 196)
- `apps/server-cloud/src/__tests__/presigned-upload.test.ts` - Anonymous identifier (lines 105, 154)

## Conclusion

`did:ove` is currently a **placeholder identifier system** that should not be used in production. It serves as a temporary solution for development and testing, but lacks:
- DID resolution capability
- External service support
- Production-grade security
- Standardization

The codebase should migrate to real DID methods (`did:key`, `did:web`, `did:cheqd`) for production use, or implement a proper `did:ove` DID method specification and resolver if this method is to be maintained.


