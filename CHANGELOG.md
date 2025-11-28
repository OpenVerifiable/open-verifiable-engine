# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2025-11-22

### Epic 1: Evidence Ingestion & Proof-of-Upload - COMPLETE

#### Added
- **Core Packages**:
  - `@ove/schemas`: Zod schemas for TrustRecord, PoUCredential, Entity, RiskFlag
  - `@ove/storage`: S3 and Postgres adapters with interface abstraction
  - `@ove/c2pa`: C2PA manifest reading using CAI library
  - `@ove/risk`: Risk analysis and Trust Policy Engine
  - `@ove/vc`: VC building with LocalSigner (Ed25519) and StudioSigner
  - `@ove/studio-client`: Cheqd Studio API integration
  - `@ove/engine-core`: Main orchestration with ImageProcessor and EncryptionService

- **Applications**:
  - `@ove/server-cloud`: Fastify API with Swagger, validation, error handling
  - `@ove/put-web`: React frontend with drag/drop, progress bar, verification page

- **Infrastructure**:
  - Docker Compose cluster (Postgres, SeaweedFS, Logto, Cheqd Studio, Caddy)
  - Database migrations with auto-initialization
  - Caddy service mesh for routing
  - GitHub Actions CI/CD pipeline

- **Features**:
  - Streaming SHA-256 hash computation
  - Perceptual hash (pHash) generation using blockhash-core
  - EXIF metadata extraction
  - Duplicate detection via Hamming distance
  - Real Ed25519 signatures (Node.js crypto)
  - AES-256-GCM encryption for sensitive data
  - File validation (size limits, MIME types)
  - Trust scoring system
  - OpenAPI/Swagger documentation

- **Documentation**:
  - 8 Architecture Decision Records (001-008)
  - Comprehensive README
  - Configuration guide (env.example)
  - Security policy
  - Contributing guidelines

#### Changed
- N/A (initial release)

#### Deprecated
- N/A

#### Removed
- N/A

#### Fixed
- N/A

#### Security
- AES-256-GCM encryption for EXIF and pHash data
- Ed25519 cryptographic signatures on VCs
- File size validation (100MB default)
- MIME type whitelist

---

## [Unreleased]

### Epic 2: Tenant Access Policies (Planned)
- Multi-tenant isolation
- Permission-based decryption
- Logto OAuth integration
- Rate limiting

---

[0.1.0]: https://github.com/OpenVerifiable/open-verifiable-engine/releases/tag/v0.1.0


