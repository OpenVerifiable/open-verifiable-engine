# API Self-Credential and OpenAPI Documentation

## Overview

The Open Verifiable Engine now exposes OpenAPI/Swagger documentation and can issue a self-credential containing API metadata, version, and a reference to the OpenAPI spec (which can be anchored as a DLR on cheqd-testnet).

## Endpoints

### 1. API Self-Presentation (Well-Known)
**GET `/.well-known/presentation.json`**

Returns a Verifiable Presentation containing the API credential. Follows RFC 5785 well-known URI pattern.

**Response:**
```json
{
  "@context": ["https://www.w3.org/2018/credentials/v1"],
  "type": ["VerifiablePresentation"],
  "verifiableCredential": [
    {
      "@context": ["https://www.w3.org/2018/credentials/v1"],
      "id": "urn:uuid:...",
      "type": ["VerifiableCredential", "APICredential"],
      "issuer": "did:web:localhost:ove-engine",
      "issuanceDate": "2025-01-28T...",
      "validFrom": "2025-01-28T...",
      "credentialSubject": {
        "id": "http://localhost:3000/whoami",
        "apiVersion": "0.0.1",
        "apiEndpoint": "http://localhost:3000",
        "specDlrId": "did:cheqd:testnet:...",
        "specUrl": "http://localhost:3000/api/v1/api/spec",
        "presentationUrl": "http://localhost:3000/.well-known/presentation.json"
      },
      "proof": {
        "type": "Ed25519Signature2018",
        "created": "2025-01-28T...",
        "verificationMethod": "did:key:...",
        "proofPurpose": "assertionMethod",
        "jws": "..."
      }
    }
  ]
}
```

**Headers:**
- `Cache-Control: public, max-age=3600` (recommended for well-known endpoints)

### 2. API Identity (Whoami)
**GET `/whoami`**

Returns API identity information, including the credential from `.well-known/presentation.json`.

**Response:**
```json
{
  "credential": { ... },
  "presentationUrl": "http://localhost:3000/.well-known/presentation.json",
  "apiVersion": "0.0.1",
  "apiEndpoint": "http://localhost:3000",
  "specUrl": "http://localhost:3000/api/v1/api/spec",
  "specDlrId": "did:cheqd:testnet:..."
}
```

### 3. OpenAPI Spec (JSON)
- API version
- API endpoint
- OpenAPI spec URL
- Spec DLR ID (if anchored on cheqd-testnet)

**Response:**
```json
{
  "@context": ["https://www.w3.org/2018/credentials/v1"],
  "id": "urn:uuid:...",
  "type": ["VerifiableCredential", "APICredential"],
  "issuer": "did:web:localhost:ove-engine",
  "issuanceDate": "2025-01-28T...",
  "validFrom": "2025-01-28T...",
  "credentialSubject": {
    "id": "http://localhost:3000/api/v1/api",
    "apiVersion": "0.0.1",
    "apiEndpoint": "http://localhost:3000",
    "specDlrId": "did:cheqd:testnet:...",
    "specUrl": "http://localhost:3000/api/v1/api/spec"
  },
  "proof": {
    "type": "Ed25519Signature2018",
    "created": "2025-01-28T...",
    "verificationMethod": "did:key:...",
    "proofPurpose": "assertionMethod",
    "jws": "..."
  }
}
```

### 3. OpenAPI Spec (JSON)
**GET `/api/v1/api/spec`**

Returns the OpenAPI 3.0 specification in JSON format.

### 4. OpenAPI Spec (YAML)
**GET `/api/v1/api/spec.yaml`**

Returns the OpenAPI 3.0 specification in YAML format.

### 5. Anchor OpenAPI Spec
**POST `/api/v1/api/spec/anchor`**

Anchors the OpenAPI spec as a DLR on cheqd-testnet. Requires:
- `CHEQD_STUDIO_URL` environment variable
- Issuer DID configured (`OVE_SERVICE_DID` or `CHEQD_DID`)

**Response:**
```json
{
  "success": true,
  "dlrId": "did:cheqd:testnet:...",
  "txHash": "...",
  "specUrl": "http://localhost:3000/api/v1/api/spec"
}
```

## Swagger UI

The API documentation is available at:
- **Swagger UI**: `http://localhost:3000/docs`
- **OpenAPI JSON**: `http://localhost:3000/api/v1/api/spec`
- **OpenAPI YAML**: `http://localhost:3000/api/v1/api/spec.yaml`

## Tags

The OpenAPI spec includes the following tags:
- `ingestion` - Asset upload and ingestion
- `verification` - Asset verification and retrieval
- `registries` - Trust registry management
- `api` - API metadata and verification

## Testing

### Unit Tests (Mocked)
Unit tests use mocked `fetch` calls and don't require a running Studio instance:
```bash
cd packages/ove-studio-client
npm test
```

### Integration Tests (Real cheqd-studio)
Integration tests connect to a real cheqd-studio instance. They automatically skip if Studio is not available:
```bash
cd packages/ove-studio-client
npm run test:integration
```

**Note**: Integration tests use `it.skipIf()` to conditionally skip when Studio is unavailable. This ensures tests work without mocking the testnet workflow while gracefully handling environments where Studio isn't running.

## Configuration

### Environment Variables

- `OVE_SERVICE_DID` - Service DID for issuing credentials (defaults to `did:web:localhost:ove-engine`)
- `CHEQD_DID` - Alternative issuer DID
- `CHEQD_STUDIO_URL` - Base URL for cheqd-studio (required for anchoring)
- `OVE_PUBLIC_ENDPOINT` - Public API endpoint (defaults to `http://localhost:3000`)
- `OVE_SIGNING_KEY` - Private key for signing credentials (PEM format)
- `ENCRYPTION_KEY` - Fallback signing key if `OVE_SIGNING_KEY` not set

### Workflow

1. **Initial Setup**: During `ove init`, the engine can anchor its OpenAPI spec:
   ```bash
   curl -X POST http://localhost:3000/api/v1/api/spec/anchor
   ```

2. **Verification**: Clients can verify the API by:
   - Fetching the presentation: `GET /.well-known/presentation.json` (follows RFC 5785)
   - Or using the whoami endpoint: `GET /whoami`
   - Verifying the credential signature in the presentation
   - Resolving the spec DLR ID to get the OpenAPI spec
   - Comparing the resolved spec with the current spec

## Standards Compliance

### RFC 5785 - Defining Well-Known Uniform Resource Identifiers
The `.well-known/presentation.json` endpoint follows RFC 5785 for well-known URIs:
- Located at `/.well-known/presentation.json`
- Returns JSON content
- Includes appropriate cache headers (`Cache-Control: public, max-age=3600`)
- Content-Type: `application/json`

### Verifiable Presentation Format
The presentation follows W3C Verifiable Presentation specification:
- Contains `@context` and `type` fields
- Includes `verifiableCredential` array with the API credential
- Can be extended with holder proof if needed

3. **Version Tracking**: The credential includes the API version, allowing clients to verify they're using a compatible version.

## Implementation Details

### Credential Structure

The API credential follows the same structure as PoU credentials but with:
- Type: `["VerifiableCredential", "APICredential"]`
- Subject: API metadata (version, endpoint, spec reference)
- Proof: Ed25519Signature2018 (same as other engine credentials)

### DLR Anchoring

When anchoring the OpenAPI spec:
1. The spec is serialized to JSON
2. A hash is computed
3. The spec is anchored as a DLR via cheqd-studio
4. The DLR ID is stored and included in future credentials

### Registry Integration

The API credential can be added to the Engine Identity Registry (created during `ove init`) to enable federated trust verification.

