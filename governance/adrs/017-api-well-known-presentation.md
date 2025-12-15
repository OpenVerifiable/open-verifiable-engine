# ADR 017: API Self-Identity via Well-Known Presentation

**Status**: Accepted  
**Date**: 2025-01-28  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine needs to provide a way for clients to discover and verify the API's identity, version, and capabilities. This is essential for:
- **API Discovery**: Clients need to know what version of the API they're connecting to
- **Trust Verification**: Clients should be able to verify the API's authenticity
- **Specification Access**: Clients need access to the OpenAPI specification
- **Federation**: In a federated network, APIs need to prove their identity

We considered several approaches:
1. **Custom endpoint** (`/api/v1/api/credential`) - Not standard, harder to discover
2. **DID Document** (`.well-known/did.json`) - Standard but doesn't include API-specific metadata
3. **Well-Known Presentation** (`.well-known/presentation.json`) - Standard location, can include verifiable credentials
4. **Whoami endpoint** (`/whoami`) - Common pattern for service identity

## Decision

We will implement API self-identity using:

1. **`.well-known/presentation.json`** - Returns a Verifiable Presentation containing an API credential
   - Follows RFC 5785 for well-known URIs
   - Includes cache headers (`Cache-Control: public, max-age=3600`)
   - Returns standard W3C Verifiable Presentation format

2. **`/whoami`** - Returns API identity information
   - Fetches credential from `.well-known/presentation.json`
   - Provides convenient access to API metadata
   - Common pattern in service discovery

3. **OpenAPI Spec Anchoring** - The OpenAPI spec can be anchored as a DLR on cheqd-testnet
   - Spec DLR ID is included in the credential
   - Enables verifiable specification access
   - Supports federation and trust verification

### Credential Structure

The API credential (`APICredential`) contains:
- `id`: Points to `/whoami` endpoint
- `apiVersion`: Version of the API
- `apiEndpoint`: Base URL of the API
- `specUrl`: URL to OpenAPI specification
- `specDlrId`: DID-Linked Resource ID if spec is anchored
- `presentationUrl`: URL to `.well-known/presentation.json`

### Well-Known Endpoint

The `.well-known/presentation.json` endpoint:
- Returns a Verifiable Presentation (VP) containing the API credential
- Follows RFC 5785 well-known URI pattern
- Includes appropriate cache headers
- Content-Type: `application/json`

## Rationale

### Standards Compliance

- **RFC 5785**: Well-known URIs are a standard pattern for service discovery
- **W3C Verifiable Presentation**: Standard format for presenting credentials
- **DIF Well-Known DID Configuration**: Similar pattern used by DIF for DID configuration

### Discoverability

- Well-known endpoints are automatically discoverable
- Clients can fetch `/.well-known/presentation.json` without prior knowledge
- `/whoami` provides a human-friendly endpoint for API identity

### Verifiability

- Credentials are cryptographically signed
- Spec can be anchored on-chain for tamper-proof verification
- Clients can verify the API's identity and version

### Federation

- APIs can prove their identity in a federated network
- Spec DLR enables verifiable specification access
- Supports cross-API trust verification

## Consequences

### Positive

- **Standard Pattern**: Follows established web standards (RFC 5785)
- **Discoverable**: Well-known endpoints are automatically discoverable
- **Verifiable**: Credentials can be cryptographically verified
- **Cacheable**: Well-known endpoints can be cached for performance
- **Federation Ready**: Supports federated API networks

### Negative

- **Additional Endpoint**: Requires maintaining another endpoint
- **Credential Management**: Need to manage signing keys for credentials
- **Spec Anchoring**: Requires cheqd-studio for DLR anchoring (optional)

## Implementation

### Endpoints

1. **GET `/.well-known/presentation.json`**
   - Returns Verifiable Presentation with API credential
   - Cache-Control: `public, max-age=3600`
   - Content-Type: `application/json`

2. **GET `/whoami`**
   - Returns API identity information
   - Includes credential from `.well-known/presentation.json`
   - Provides API version, endpoint, spec URL, DLR ID

3. **GET `/api/v1/api/spec`**
   - Returns OpenAPI specification (JSON)

4. **GET `/api/v1/api/spec.yaml`**
   - Returns OpenAPI specification (YAML)

5. **POST `/api/v1/api/spec/anchor`**
   - Anchors OpenAPI spec as DLR on cheqd-testnet
   - Returns DLR ID and transaction hash

### Configuration

- `OVE_SERVICE_DID`: Service DID for issuing credentials
- `CHEQD_DID`: Alternative issuer DID
- `OVE_PUBLIC_ENDPOINT`: Public API endpoint
- `OVE_SIGNING_KEY`: Private key for signing credentials
- `OVE_API_SPEC_DLR_ID`: DLR ID after anchoring (set automatically)

### Testing

- Unit tests verify credential structure and signing
- Integration tests verify well-known endpoint behavior
- Tests confirm cache headers and content types
- Tests verify spec anchoring flow

## Alternatives Considered

1. **Custom Endpoint** (`/api/v1/api/credential`)
   - **Rejected**: Not standard, harder to discover

2. **DID Document Only** (`.well-known/did.json`)
   - **Rejected**: Doesn't include API-specific metadata

3. **JWT-Based Identity**
   - **Rejected**: Doesn't support verifiable credentials or federation

4. **OpenAPI Extension Only**
   - **Rejected**: Doesn't provide cryptographic verification

## References

- **RFC 5785**: Defining Well-Known Uniform Resource Identifiers
- **W3C Verifiable Presentation**: https://www.w3.org/TR/vc-data-model-2.0/#presentations
- **DIF Well-Known DID Configuration**: https://identity.foundation/well-known-did-configuration/
- **Implementation**: `apps/server-cloud/src/routes/api.ts`
- **Tests**: `apps/server-cloud/src/routes/__tests__/api.test.ts`













