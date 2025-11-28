# Open Verifiable Engine (OVE): Technical System Overview

**Version**: 1.0.0  
**Date**: November 2025  
**Status**: Epic 2 Stabilization (Multi-Tenant Foundation)  
**Repository**: `open-verifiable-engine`

---

## 1. Executive Summary

### 1.1 Mission Statement
The **Open Verifiable Engine (OVE)** is a sovereign "Trust Operating System" designed to restore confidence in digital media. By shifting the paradigm from **file-centric** storage to **entity-native** attribution, OVE provides a cryptographically verifiable chain of custody for every digital asset.

### 1.2 The Crisis of Provenance
In the age of Generative AI, traditional Digital Asset Management (DAM) systems are obsolete. They treat files as passive blobs, vulnerable to:
*   **Deepfakes**: Synthetically generated content indistinguishable from reality.
*   **Metadata Stripping**: 95% of social platforms strip EXIF/IPTC data.
*   **Identity Spoofing**: No cryptographic binding between a file and its creator.

### 1.3 The OVE Solution
OVE implements a **Layer 2 Trust Protocol** that sits above storage. It treats every file as a "TrustRecord"—a signed container that binds:
1.  **Content**: Cryptographic hashes (SHA-256, pHash) of the media.
2.  **Provenance**: C2PA manifests and editing history.
3.  **Risk**: Real-time forensic analysis and risk scoring.
4.  **Identity**: DID-based ownership and endorsements.

---

## 2. System Architecture

### 2.1 High-Level Design
OVE is designed as a set of loosely coupled microservices orchestrated by a central API gateway. It follows the **Hexagonal Architecture** pattern (Ports and Adapters), allowing core logic to remain independent of external concerns like storage (S3/Postgres) or identity networks (Cheqd/Veramo).

```mermaid
graph TD
    Client[Client Apps] --> Gateway[API Gateway / server-cloud]
    
    subgraph "Core Engine"
        Gateway --> Orchestrator[Engine Core]
        Orchestrator --> Risk[Risk Engine]
        Orchestrator --> C2PA[C2PA Parser]
        Orchestrator --> VC[VC Issuer]
    end
    
    subgraph "Adapters"
        Orchestrator --> Storage[Storage Adapter]
        Orchestrator --> DID[DID/KMS Adapter]
        Risk --> Registry[Flag Registry]
    end
    
    subgraph "Infrastructure"
        Storage --> DB[(Postgres)]
        Storage --> S3[(SeaweedFS)]
        DID --> Ledger[(Cheqd Ledger)]
    end
```

### 2.2 Monorepo Structure
The system is organized as a Turborepo with clear separation of concerns:

| Layer | Package | Description |
| :--- | :--- | :--- |
| **Application** | `apps/put-web` | React/Vite frontend. Reference implementation of a Verification Portal. |
| **API** | `apps/server-cloud` | Fastify-based REST/DIDComm API. Handles auth, rate limiting, and routing. |
| **Core Logic** | `packages/ove-engine-core` | The "Brain". Orchestrates ingestion streams and service delegation. |
| **Risk** | `packages/ove-risk` | Configurable rule engine. Evaluates signals (C2PA, EXIF, AI) to assign Risk Flags. |
| **Identity** | `packages/ove-vc` | Credential factory. Mints PoUs, ERRs, and manages keys via Veramo/Credo. |
| **Data** | `packages/ove-schemas` | Zod definitions. The "Source of Truth" for all data structures. |
| **Storage** | `packages/ove-storage` | Abstracted persistence layer (Postgres/S3) with tenant isolation. |
| **Forensics** | `packages/ove-c2pa` | Rust/WASM bindings for the Content Authenticity Initiative (CAI) specs. |

---

## 3. Data Models

The system uses strict Zod schemas (`packages/ove-schemas`) to ensure type safety across the stack.

### 3.1 TrustRecord
The central entity tracking an asset's lifecycle.

```json
{
  "id": "uuid-v4",
  "assetHash": "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "entityId": "did:web:example.com:tenant-123",
  "tenantId": "tenant-123",
  "metadata": {
    "mimeType": "image/jpeg",
    "size": 102400,
    "dimensions": { "width": 1920, "height": 1080 }
  },
  "c2paSummary": {
    "hasManifest": true,
    "signer": "Adobe Inc.",
    "claimGenerator": "Adobe Photoshop 2024"
  },
  "riskScore": 15,
  "flags": ["flag:ove:device-unverified"],
  "encryptedData": "aes-256-gcm:iv:tag:ciphertext..." // Contains raw EXIF/GPS
}
```

### 3.2 Proof of Upload (PoU) Credential
A W3C Verifiable Credential asserting that OVE witnessed the file.

```json
{
  "@context": ["https://www.w3.org/2018/credentials/v1"],
  "type": ["VerifiableCredential", "ProofOfUploadCredential"],
  "issuer": "did:web:originvault.io",
  "issuanceDate": "2025-11-30T12:00:00Z",
  "credentialSubject": {
    "id": "urn:uuid:...",
    "assetSha256": "e3b0c4...",
    "mediaType": "image/jpeg",
    "timestamp": "2025-11-30T12:00:00Z",
    "riskFlags": ["flag:ove:c2pa-missing"]
  },
  "proof": {
    "type": "Ed25519Signature2020",
    "proofValue": "..."
  }
}
```

### 3.3 Risk Flag
Structured assessment of a specific risk factor.

```typescript
interface RiskFlag {
  flagId: string;     // e.g., "c2pa_missing"
  severity: 'critical' | 'warning' | 'info' | 'pass';
  category: 'integrity' | 'provenance' | 'identity';
  scope: 'public' | 'private'; // Whether this flag is visible in public verification
  details?: string;
}
```

---

## 4. Core Pipelines

### 4.1 Ingestion Pipeline (The "PUT" Loop)
This pipeline is designed for high throughput and minimal memory footprint using Node.js streams.

1.  **Stream Initialization**: Upload starts. `Busboy` parses the multipart request.
2.  **Parallel Processing**: The stream is teed into three consumers:
    *   **Hasher**: Calculates SHA-256 and pHash on the fly.
    *   **Storage**: Writes to S3 (SeaweedFS) temp bucket.
    *   **C2PA Parser**: Reads the first 2MB (header) and last 2MB (footer) to extract manifests without loading the full file.
3.  **Deduplication**: Once the hash is finalized, `ove-storage` checks for existence. If found, returns the existing TrustRecord (Idempotency).
4.  **Risk Analysis**: The `RiskAnalyzer` runs a multi-signal check (see Section 5).
5.  **Commit**:
    *   File moved to permanent S3 path: `s3://<tenant>/<hash>`.
    *   TrustRecord written to Postgres.
    *   PoU VC minted and stored.
6.  **Cleanup**: Temp files removed.

### 4.2 Verification Pipeline
1.  **Resolution**: Client requests `/verify/:hash`.
2.  **Lookup**: Engine retrieves TrustRecord.
3.  **Filtering**:
    *   If request is **Public**: Returns only `scope: public` flags and sanitized metadata. Encrypted evidence remains locked.
    *   If request is **Authorized** (Signed DIDComm): Returns full TrustRecord and decryption key (if permitted).
4.  **Presentation**: Returns a `VerifyResponseMessage` containing the VC and risk summary.

---

## 5. The Risk Engine (ERR v2)

The `ove-risk` package is the system's "Cortex". It moves beyond simple binary checks to a weighted trust score.

### 5.1 Signal Analyzers
*   **ExifIpAnalyzer**: Checks if the GPS in EXIF matches the uploader's IP geolocation.
*   **DeviceAuthenticationAnalyzer**: Verifies hardware attestations (e.g., Android KeyStore, iOS Secure Enclave).
*   **HistorySignalsAnalyzer**: Looks at the DID's reputation. Is this a new account? Sudden velocity spike?
*   **DeepfakeAnalyzer**: (Placeholder for Epic 4) Plugin architecture for ML-based detection.

### 5.2 Logic Flow
```typescript
// From RiskAnalyzer.ts
async analyze(metadata, c2paInfo, context) {
  let score = 0;
  const flags = [];

  // 1. C2PA Check
  if (!c2paInfo.manifest) {
    flags.push(FLAGS.C2PA_MISSING); // -20 points
  } else if (!trustedSigners.has(c2paInfo.signer)) {
    flags.push(FLAGS.UNTRUSTED_SIGNER); // -10 points
  }

  // 2. Device Check
  if (metadata.deviceAttestation) {
    score += 30; // Boost for hardware proof
  }

  // 3. History Check
  if (context.accountAge < 1) {
    flags.push(FLAGS.NEW_ACCOUNT); // Info only
  }

  return { score, flags };
}
```

### 5.3 Flag Registry
Flags are not just strings; they are DIDs.
*   Example: `did:cheqd:mainnet:flags/c2pa-missing`
*   Allows for decentralized definition, localized descriptions, and machine-readable remediation steps.

---

## 6. Security Model

### 6.1 DIDComm v2 Messaging
All server-to-server communication uses **DIDComm v2** (Encrypted JSON).
*   **AuthCrypt**: Authenticated Encryption. Only the target DID can read the message, and they know for sure who sent it.
*   **Relationship Protocol**:
    *   Peers must exchange a `RelationshipInitRequest` before sending data.
    *   This prevents "drive-by" spam or unauthorized submissions.

### 6.2 Tenant Isolation
*   **Database**: Row-Level Security (RLS) in Postgres ensures Tenant A cannot SELECT Tenant B's records.
*   **Keys**: Each tenant has a unique KMS key (AES-256) derived from their master secret.
*   **Storage**: S3 paths are prefixed: `bucket/tenant-uuid/assets/...`.

### 6.3 API Authentication
The API supports a "Unified Auth" middleware (`unified-auth.ts`) that accepts:
1.  **Bearer Token (JWT)**: For web UI users (Logto).
2.  **x-api-key**: For legacy tools (hashed and salted).
3.  **Verifiable Presentation**: For DID-native agents (Zero-Knowledge Proof of authorization).

---

## 7. API Reference

### 7.1 Ingestion
*   `POST /api/v1/ingest/stream`
    *   **Body**: Multipart/form-data (File)
    *   **Headers**: `Authorization: Bearer <token>`, `x-entity-id: <did>`
    *   **Response**: `{ hash: "...", status: "success", vc: {...} }`

### 7.2 Verification
*   `GET /api/v1/verify/:hash`
    *   **Response**: JSON summary of TrustRecord.
*   `POST /api/v1/verify/challenge`
    *   **Body**: `{ challenge: "nonce" }`
    *   **Response**: VP request for selective disclosure.

### 7.3 Identity
*   `GET /.well-known/presentation.json`
    *   Returns the API's own identity as a Verifiable Presentation (RFC 5785).
*   `POST /api/v1/didcomm`
    *   The single endpoint for all DIDComm messages.

---

## 8. Deployment & Operations

### 8.1 Docker Cluster (`tools/dev-cluster`)
The local environment mirrors production:
*   **Postgres 15**: Main database.
*   **SeaweedFS**: S3-compatible object store (lighter than MinIO).
*   **Logto**: Identity Provider (OIDC).
*   **Cheqd Node**: Local blockchain node (optional) or Gateway.

### 8.2 Configuration
*   **Environment**: Managed via `env.example` and strict Zod parsing in `utils/config.ts`.
*   **Secrets**: Never committed. `ove init` generates local secrets into `.env.local`.

### 8.3 Scaling Strategy
*   **Stateless API**: The `server-cloud` is stateless and can be horizontally scaled.
*   **Async Workers**: Heavy lifting (e.g., video transcoding) is offloaded to a job queue (BullMQ + Redis) in the `ove-engine-core`.

---

## 9. Roadmap & Future Work

### Phase 1: Foundation (Done)
*   ✅ **Epic 0**: Infrastructure & CI/CD.
*   ✅ **Epic 1**: Ingestion Loop & Risk Flags.

### Phase 2: Stabilization (Current)
*   🚧 **Epic 2**: Multi-Tenancy.
    *   Isolation logic (Done).
    *   StatusList2021 Revocation (Done).
    *   **Remaining**: Fix linting/test suite to green.

### Phase 3: The Trust Economy (Next)
*   🔮 **Epic 3**: Monetization.
    *   Implement **X.402** payment headers.
    *   Allow creators to gate evidence behind micro-payments.
*   🔮 **Epic 4**: Enhanced Risk.
    *   Deploy Flag Registry to Cheqd Mainnet.
    *   Integrate external ML deepfake detectors.

### Phase 4: Ecosystem
*   🔮 **Epic 5**: Write capabilities (Signing C2PA).
*   🔮 **Epic 6**: Persona management & Identity Portability.
*   🔮 **Epic 10**: Service Marketplace (Plugin architecture).

---

## 10. Conclusion

The Open Verifiable Engine is a critical piece of infrastructure for the post-truth web. By combining **C2PA** (standard for file binding) with **DIDs** (standard for identity) and **Verifiable Credentials** (standard for trust), it offers a robust, scalable, and sovereign solution to the problem of digital provenance.
