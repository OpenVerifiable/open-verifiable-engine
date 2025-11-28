# EPIC 0: Local Trust Cluster (Foundational)

**Goal**: Build a local, sovereign OriginVault cluster that anyone can run (developer, creator, newsroom, enterprise).

**Status**: ✅ Complete

**Dependencies**: None (this is the base system)

---

## 🔍 Story Group A: Docker Stack
**Target Location**: `tools/dev-cluster/`

### Story 0.1 — Docker Compose Stack
*   **As a developer**, I want a one-command setup for the entire cluster.
*   **Acceptance Criteria**:
    *   `docker-compose up` starts all services
    *   Postgres, Redis, MinIO configured
    *   Health checks for all services
    *   **Code Location**: `tools/dev-cluster/docker-compose.yml`

### Story 0.2 — Local cheqd-studio Issuer
*   **As a system**, I want a local DID issuer for testing.
*   **Acceptance Criteria**:
    *   cheqd-studio running locally
    *   Test DID keys configured
    *   VC issuance endpoint available
    *   **Code Location**: `tools/dev-cluster/cheqd-studio/`

---

## 🔍 Story Group B: Storage & Database
**Target Location**: `tools/dev-cluster/`

### Story 0.3 — Postgres Database
*   **As a system**, I want persistent storage for trust records.
*   **Acceptance Criteria**:
    *   Postgres container with initialized schema
    *   Connection string configured
    *   Migration scripts ready
    *   **Code Location**: `tools/dev-cluster/postgres/`

### Story 0.4 — Redis Cache
*   **As a system**, I want fast caching for sessions and rate limiting.
*   **Acceptance Criteria**:
    *   Redis container running
    *   Connection configured
    *   **Code Location**: `tools/dev-cluster/redis/`

### Story 0.5 — MinIO Object Storage
*   **As a system**, I want S3-compatible storage for files.
*   **Acceptance Criteria**:
    *   MinIO container with buckets configured
    *   Access keys configured
    *   Buckets: `uploads`, `vaults`, `trustrecords`
    *   **Code Location**: `tools/dev-cluster/minio/`

---

## 🔍 Story Group C: Authentication
**Target Location**: `tools/dev-cluster/`, `apps/server-cloud/`

### Story 0.6 — Logto Auth Integration
*   **As a creator**, I want to authenticate with Logto.
*   **Acceptance Criteria**:
    *   Logto container running
    *   OAuth flow configured
    *   Patreon connector enabled
    *   **Code Location**: `tools/dev-cluster/logto/`, `apps/server-cloud/src/middleware/auth.ts`

---

## 🔍 Story Group D: Reverse Proxy
**Target Location**: `tools/dev-cluster/`

### Story 0.7 — Caddy Reverse Proxy
*   **As a system**, I want a reverse proxy for routing.
*   **Acceptance Criteria**:
    *   Caddy container running
    *   Routes configured for all services
    *   SSL/TLS termination
    *   **Code Location**: `tools/dev-cluster/caddy/`

---

## 🔍 Story Group E: OVE Core Packages
**Target Location**: `packages/ove-*`

### Story 0.8 — Storage Abstractions
*   **As a developer**, I want storage abstractions for MinIO.
*   **Acceptance Criteria**:
    *   Storage service interface
    *   MinIO implementation
    *   File upload/download methods
    *   **Code Location**: `packages/ove-storage/`

### Story 0.9 — VC Builders
*   **As a system**, I want to build verifiable credentials.
*   **Acceptance Criteria**:
    *   VC builder utilities
    *   Schema support
    *   Signing integration
    *   **Code Location**: `packages/ove-vc/`

### Story 0.10 — DID Utilities
*   **As a system**, I want DID creation and resolution.
*   **Acceptance Criteria**:
    *   DID generation helpers
    *   DID resolution
    *   Key management
    *   **Code Location**: `@openverifiable/open-verifiable-id-sdk` (external SDK package)
    *   **Note**: DID utilities are provided by the SDK, not a separate OVE package.

### Story 0.11 — C2PA Read Tools
*   **As a system**, I want to read C2PA manifests.
*   **Acceptance Criteria**:
    *   C2PA parser wrapper
    *   Manifest extraction
    *   Assertion parsing
    *   **Code Location**: `packages/ove-c2pa/`

---

## 🔍 Story Group F: Local Signer
**Target Location**: `packages/ove-vc/`

### Story 0.12 — TEE-like Signing Process
*   **As a system**, I want a local signing process for testing.
*   **Acceptance Criteria**:
    *   Local key management
    *   Signing service
    *   Certificate handling
    *   **Code Location**: `packages/ove-vc/src/vc-builder.ts` (LocalSigner class)

---

## ✅ Completion Status

All stories in EPIC 0 are complete. The local trust cluster is operational and provides the foundation for all other epics.

