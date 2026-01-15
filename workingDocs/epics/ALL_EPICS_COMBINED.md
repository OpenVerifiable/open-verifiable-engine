# OpenVerifiable Engine - All Epics & Stories

**Last Updated:** 2025-12-28  
**Status:** Master Documentation - All Epics Combined
**Implementation Audit:** See [audits/](./audits/) directory for detailed implementation status

---

## Implementation Audit Reports

Detailed implementation audits are available for each epic:

- [EPIC_0_IMPLEMENTATION_AUDIT.md](./audits/EPIC_0_IMPLEMENTATION_AUDIT.md) - Local Trust Cluster
- [EPIC_1_IMPLEMENTATION_AUDIT.md](./audits/EPIC_1_IMPLEMENTATION_AUDIT.md) - PUT Core
- [EPIC_2_IMPLEMENTATION_AUDIT.md](./audits/EPIC_2_IMPLEMENTATION_AUDIT.md) - Patreon-Gated Vaults
- [EPIC_3_IMPLEMENTATION_AUDIT.md](./audits/EPIC_3_IMPLEMENTATION_AUDIT.md) - X.402 + USDC
- [EPIC_4_IMPLEMENTATION_AUDIT.md](./audits/EPIC_4_IMPLEMENTATION_AUDIT.md) - Visual Risk Rubric (ERR v1)
- [EPIC_5_IMPLEMENTATION_AUDIT.md](./audits/EPIC_5_IMPLEMENTATION_AUDIT.md) - C2PA Signing
- [EPIC_6_IMPLEMENTATION_AUDIT.md](./audits/EPIC_6_IMPLEMENTATION_AUDIT.md) - Creator Identity & VPC
- [EPIC_7_IMPLEMENTATION_AUDIT.md](./audits/EPIC_7_IMPLEMENTATION_AUDIT.md) - Persona DIDs & Relationships
- [EPIC_8_IMPLEMENTATION_AUDIT.md](./audits/EPIC_8_IMPLEMENTATION_AUDIT.md) - Public Verification Explorer
- [EPIC_9_IMPLEMENTATION_AUDIT.md](./audits/EPIC_9_IMPLEMENTATION_AUDIT.md) - Platform SDK + CLI
- [EPIC_10_IMPLEMENTATION_AUDIT.md](./audits/EPIC_10_IMPLEMENTATION_AUDIT.md) - End-to-End Pipeline
- [EPIC_11_IMPLEMENTATION_AUDIT.md](./audits/EPIC_11_IMPLEMENTATION_AUDIT.md) - Enhanced Risk Engine (ERR v2)
- [EPIC_12_IMPLEMENTATION_AUDIT.md](./audits/EPIC_12_IMPLEMENTATION_AUDIT.md) - Developer Ecosystem
- [EPIC_13_IMPLEMENTATION_AUDIT.md](./audits/EPIC_13_IMPLEMENTATION_AUDIT.md) - Producer Vaults

**Additional Documents:**
- [CODEBASE_DOMAIN_CLASSIFICATION.md](./audits/CODEBASE_DOMAIN_CLASSIFICATION.md) - OVE vs OriginVault separation
- [MIGRATION_PLAN.md](./audits/MIGRATION_PLAN.md) - Code migration strategy

---

## Table of Contents

1. [EPIC 0: Local Trust Cluster (Foundational)](#epic-0)
2. [EPIC 1: PUT Core (Public Utility Tool)](#epic-1)
3. [EPIC 2: Patreon-Gated Vaults](#epic-2)
4. [EPIC 3: X.402 + USDC (Verification & Payment Gate)](#epic-3)
5. [EPIC 4: Visual Risk Rubric (ERR v1)](#epic-4)
6. [EPIC 5: C2PA Signing (Write)](#epic-5)
7. [EPIC 6: Creator Identity & Verified Person Credential](#epic-6)
8. [EPIC 7: Persona DIDs & Relationship Credentials](#epic-7)
9. [EPIC 8: Public Verification Explorer](#epic-8)
10. [EPIC 9: Platform SDK + CLI](#epic-9)
11. [EPIC 10: End-to-End "Creator to AI" Pipeline](#epic-10)
12. [EPIC 11: Enhanced Risk Engine (ERR v2)](#epic-11)
13. [EPIC 12: Developer Ecosystem & Plugin Architecture](#epic-12)
14. [EPIC 13: Producer Vaults](#epic-13)

---

## EPIC 0: Local Trust Cluster (Foundational) {#epic-0}

**Goal**: Build a local, sovereign OriginVault cluster that anyone can run (developer, creator, newsroom, enterprise).

**Status**: ✅ Complete (100%)

**Code Domain**: OVE (Infrastructure)

**Dependencies**: None (this is the base system)

**Implementation Status**: See [EPIC_0_IMPLEMENTATION_AUDIT.md](./audits/EPIC_0_IMPLEMENTATION_AUDIT.md)

### Story Groups

#### Story Group A: Docker Stack
- **Story 0.1** — Docker Compose Stack (`tools/dev-cluster/docker-compose.yml`)
- **Story 0.2** — Local cheqd-studio Issuer (`tools/dev-cluster/cheqd-studio/`)

#### Story Group B: Storage & Database
- **Story 0.3** — Postgres Database (`tools/dev-cluster/postgres/`)
- **Story 0.4** — Redis Cache (`tools/dev-cluster/redis/`)
- **Story 0.5** — MinIO Object Storage (`tools/dev-cluster/minio/`)

#### Story Group C: Authentication
- **Story 0.6** — Logto Auth Integration (`tools/dev-cluster/logto/`, `apps/server-cloud/src/middleware/auth.ts`)

#### Story Group D: Reverse Proxy
- **Story 0.7** — Caddy Reverse Proxy (`tools/dev-cluster/caddy/`)

#### Story Group E: OVE Core Packages
- **Story 0.8** — Storage Abstractions (`packages/ove-storage/`)
- **Story 0.9** — VC Builders (`packages/ove-vc/`)
- **Story 0.10** — DID Utilities (`@openverifiable/open-verifiable-id-sdk`)
- **Story 0.11** — C2PA Read Tools (`packages/ove-c2pa/`)

#### Story Group F: Local Signer
- **Story 0.12** — TEE-like Signing Process (`packages/ove-vc/src/vc-builder.ts`)

**Completion Status**: All stories in EPIC 0 are complete. The local trust cluster is operational and provides the foundation for all other epics.

---

## EPIC 1: PUT Core (Public Utility Tool) {#epic-1}

**Goal**: Enable creators to verify content, generate PoU credentials, and anchor provenance.

**Status**: ✅ Complete (100%)

**Code Domain**: OVE (Generic Verification Engine)

**Dependencies**: EPIC 0

**Implementation Status**: See [EPIC_1_IMPLEMENTATION_AUDIT.md](./audits/EPIC_1_IMPLEMENTATION_AUDIT.md)

### Summary

This epic covers the core upload → proof-of-upload → trustRecord → verification flow. All 7 story groups (1.1-7.3) are implemented.

### Story Groups

#### 1. Upload + Ingestion
- **Story 1.1** — User can upload a file into the PUT (`apps/server-cloud/src/server.ts`)
- **Story 1.2** — System extracts the file's SHA-256 hash (`packages/ove-engine-core/src/index.ts`)
- **Story 1.3** — System computes a perceptual hash (pHash) (`packages/ove-engine-core/src/services/image-processor.ts`)
- **Story 1.4** — System extracts EXIF metadata (`packages/ove-engine-core/src/services/image-processor.ts`)

#### 2. C2PA Detection + Parsing
- **Story 2.1** — System detects whether the uploaded file contains a C2PA manifest (`packages/ove-c2pa/src/index.ts`)
- **Story 2.2** — System extracts C2PA manifest summary (`packages/ove-c2pa/src/index.ts`)

#### 3. Visual Risk Flags (ERR v1)
- **Story 3.1** — System generates ERR flags for pixel, metadata, and environment (Enhanced to ERR v2) (`packages/ove-risk/src/risk-analyzer.ts`)
- **Story 3.2** — Flags returned in the upload response (`apps/server-cloud/src/server.ts`, `apps/put-web/src/pages/UploadPage.tsx`)

#### 4. Proof of Upload (VC Creation)
- **Story 4.1** — System constructs an unsigned Proof-of-Upload VC (`packages/ove-vc/src/vc-builder.ts`)
- **Story 4.2** — System signs PoU VC using local cheqd-studio DID (Enhanced with multiple signers) (`packages/ove-vc/src/vc-builder.ts`)
- **Story 4.3** — Hashlink stored in DB for anchoring (`packages/ove-vc/src/vc-builder.ts`, `packages/ove-engine-core/src/index.ts`)

#### 5. Encrypted TrustRecord + Evidence Layer
- **Story 5.1** — System constructs a private TrustRecord with sensitive data (`packages/ove-engine-core/src/index.ts`)
- **Story 5.2** — TrustRecord encrypted before storage (`packages/ove-engine-core/src/services/encryption.ts`)
- **Story 5.3** — Public descriptor returned (`apps/server-cloud/src/server.ts`)

#### 6. Public Verification Page
- **Story 6.1** — A public URL exists for every upload (`apps/server-cloud/src/server.ts`, `apps/put-web/src/pages/VerifyPage.tsx`)
- **Story 6.2** — Verification page shows public fields (`apps/put-web/src/pages/VerifyPage.tsx`)
- **Story 6.3** — Verification API returns machine-readable result (`apps/server-cloud/src/server.ts`)

#### 7. PUT Minimal Frontend
- **Story 7.1** — Upload UI (`apps/put-web/src/pages/UploadPage.tsx`)
- **Story 7.2** — Result screen (`apps/put-web/src/pages/UploadPage.tsx`)
- **Story 7.3** — Verification page UI (`apps/put-web/src/pages/VerifyPage.tsx`)

**Implementation Status**: All stories in EPIC 1 are complete. The PUT core functionality is operational and provides the foundation for all other epics.

**See Also**: [EPIC_1_PROGRESS_CHECK.md](./EPIC_1_PROGRESS_CHECK.md) for detailed implementation status.

---

## EPIC 2: Patreon-Gated Vaults {#epic-2}

**Goal**: Allow creators to host a private vault where paying Patreon supporters can access verified content **and tier-based provenance evidence**, creating the first human + machine provenance economy.

**Status**: ❌ Not Started (0%)

**Code Domain**: OriginVault (Business Logic)

**Dependencies**: EPIC 1, EPIC 6 (Creator Identity & VPC), EPIC 13 (Producer Vaults), EPIC 3/14 (X.402 Evidence Disclosure)

**Implementation Status**: See [EPIC_2_IMPLEMENTATION_AUDIT.md](./audits/EPIC_2_IMPLEMENTATION_AUDIT.md)

**Note**: This epic should be implemented in OriginVault repository, not OVE. Patreon integration is platform-specific business logic.

**Strategic Value**: Unifies human access (Patreon) and machine access (X.402) under a single vault access policy, enabling creators to monetize both content and provenance insights.

### Quick Reference

**Total Duration**: 9-14 weeks (2-3.5 months)  
**Team Size**: 2-3 developers  
**Phases**: 6 phases (Vault Foundation → Patreon Integration → Access Control → Evidence Bundles → Frontend → X.402 Integration)

**Start Here**: [EPIC_2_QUICK_REFERENCE.md](./EPIC_2_QUICK_REFERENCE.md)

### Story Groups

#### Story Group A: Patreon OAuth Integration
- **Story 2.1** — Patreon OAuth Login (`apps/server-cloud/src/services/patreon/oauth.ts`)
- **Story 2.2** — Patreon Campaign + Tier Fetch (`apps/server-cloud/src/services/patreon/campaign.ts`)
- **Story 2.16** — Logto PostRegister Webhook with Patreon Identity Extraction (`apps/server-cloud/src/routes/logto-webhook.ts`)
- **Story 2.3** — Webhook Handler (Pledge Create/Update/Delete) (`apps/server-cloud/src/routes/patreon-webhook.ts`)

#### Story Group B: Vault Access Control
- **Story 2.4** — Vault Access Rules: isPatronOf(creator, tier) (`apps/server-cloud/src/services/vault/access-control.ts`)
- **Story 2.5** — Per-Creator Private Vault (`apps/server-cloud/src/services/vault/patreon-vault.ts`)
- **Story 2.6** — Asset Mapping to Vault (`apps/server-cloud/src/services/vault/asset-mapper.ts`)

#### Story Group C: Frontend Integration
- **Story 2.7** — "Unlock with Patreon" Front-End (`apps/put-web/src/components/vault/PatreonUnlock.tsx`)
- **Story 2.8** — Patreon Vault Dashboard (`apps/put-web/src/pages/PatreonVaultPage.tsx`)

#### Story Group D: Evidence Disclosure & Provenance Access
- **Story 2.9** — Evidence Bundle System (`apps/server-cloud/src/services/vault/evidence/bundles.ts`)
- **Story 2.10** — Patreon-Tier Evidence Disclosure (`apps/server-cloud/src/services/vault/evidence/disclosure-policy.ts`)
- **Story 2.11** — Tier-Based Provenance Viewer (`apps/put-web/src/components/vault/ProvenanceViewer.tsx`)
- **Story 2.12** — Unified Vault Evidence Access Rules (`apps/put-web/src/components/vault/DisclosurePolicyEditor.tsx`)
- **Story 2.13** — Evidence Access Control Integration (`apps/server-cloud/src/services/vault/access-control.ts`)

#### Story Group E: Integration with EPIC 13 & EPIC 3/14
- **Story 2.14** — Vault Infrastructure Dependency (`packages/ove-vault-manager/`)
- **Story 2.15** — X.402 Evidence Disclosure Integration (`apps/server-cloud/src/services/vault/evidence/x402-integration.ts`)
- **Story 2.17** — Integration with EPIC 6 (Patreon VPC Issuance) (`apps/server-cloud/src/services/identity/providers/patreon.ts`)

### Evidence Bundle Structure

Evidence is organized into bundles that map to access tiers:

| Bundle             | Includes                                           | Gated By       |
| ------------------ | -------------------------------------------------- | -------------- |
| `public`           | PoU summary, hash, timestamp                       | free           |
| `supporter-lite`   | duplicate count, flags summary                     | Patreon Tier 1 |
| `supporter-pro`    | partial duplicate list, partial EXIF               | Patreon Tier 2 |
| `supporter-master` | full provenance summary, C2PA summary, trust score | Patreon Tier 3 |
| `forensic`         | full evidence (trustRecord)                        | X.402 only     |

### Implementation Phases

**Phase 1: Vault Foundation** (8-10 days) - ⚠️ **CRITICAL BLOCKER**  
**Phase 2: Patreon Integration** (9-10 days)  
**Phase 3: Access Control & Tier Management** (9 days)  
**Phase 4: Evidence Bundles & Disclosure** (12 days)  
**Phase 5: Frontend & UX** (16 days)  
**Phase 6: X.402 Integration & Polish** (9 days)

### Detailed Documentation

- **Master Plan**: [EPIC_2_IMPLEMENTATION_PLAN.md](./EPIC_2_IMPLEMENTATION_PLAN.md)
- **Quick Start**: [EPIC_2_QUICK_REFERENCE.md](./EPIC_2_QUICK_REFERENCE.md)
- **Visual Roadmap**: [EPIC_2_VISUAL_ROADMAP.md](./EPIC_2_VISUAL_ROADMAP.md)
- **Index**: [EPIC_2_INDEX.md](./EPIC_2_INDEX.md)
- **Complete Package**: [EPIC_2_COMPLETE_DOCUMENTATION_PACKAGE.md](./EPIC_2_COMPLETE_DOCUMENTATION_PACKAGE.md)

**Phase Documents**:
- [Phase 1: Vault Foundation](./EPIC_2_PHASE_1_VAULT_FOUNDATION.md)
- [Phase 2: Patreon Integration](./EPIC_2_PHASE_2_PATREON_INTEGRATION.md)
- [Phase 3: Access Control](./EPIC_2_PHASE_3_ACCESS_CONTROL.md)
- [Phase 4: Evidence Bundles](./EPIC_2_PHASE_4_EVIDENCE_BUNDLES.md)
- [Phase 5: Frontend](./EPIC_2_PHASE_5_FRONTEND.md)
- [Phase 6: X.402 Integration](./EPIC_2_PHASE_6_X402_INTEGRATION.md)

---

## EPIC 3: X.402 + USDC (Verification & Payment Gate) {#epic-3}

**Goal**: Enable third parties (AI companies, platforms, verifiers) to pay to access provenance evidence using an open, interoperable payment protocol.

**Status**: ❌ Not Started (0%)

**Code Domain**: OriginVault (Business Logic)

**Dependencies**: EPIC 1

**Implementation Status**: See [EPIC_3_IMPLEMENTATION_AUDIT.md](./audits/EPIC_3_IMPLEMENTATION_AUDIT.md)

**Note**: This epic should be implemented in OriginVault repository. Payment processing and monetization are business logic, not generic infrastructure.

### Story Groups

#### Story Group A: X.402 Offer Generation
- **Story 3.1** — X.402 Offer Creator (`packages/ove-x402/src/offer-builder.ts`)
- **Story 3.2** — Encrypted Dossier Packaging (`packages/ove-x402/src/dossier-builder.ts`)

#### Story Group B: USDC Payment Integration
- **Story 3.3** — USDC Payment via Base Testnet (`apps/server-cloud/src/services/payment/usdc-payment.ts`)
- **Story 3.4** — Payment Receipt → Unlock Logic (`apps/server-cloud/src/services/payment/unlock-service.ts`)
- **Story 3.5** — Record of Payment in TrustRecord (`packages/ove-engine-core/src/trust-record/payment-recorder.ts`)

#### Story Group C: cheqd Integration
- **Story 3.6** — Public Receiver DID (Verification Wallet) (`packages/ove-cheqd/src/payment-did.ts`)

#### Story Group D: Verifier-Facing Endpoint
- **Story 3.7** — X.402 Endpoint: `/x402/<asset-hash>` (`apps/server-cloud/src/routes/x402.ts`)
- **Story 3.8** — Payment Status Endpoint (`apps/server-cloud/src/routes/x402.ts`)

#### Story Group E: Frontend Integration
- **Story 3.9** — Payment UI + Instructions (`apps/put-web/src/components/payment/PaymentFlow.tsx`)
- **Story 3.10** — Vault "Paid Unlock" View (`apps/put-web/src/pages/PaidUnlockPage.tsx`)

**Notes**: 
- Payment Protocol: X.402 is an open standard for payment-based access
- Blockchain: Initially Base testnet, can extend to other chains
- Monetization: Enables verifier-pays model for creators
- Privacy: Dossier encryption ensures only paying verifiers see evidence

---

## EPIC 4: Visual Risk Rubric (ERR v1) {#epic-4}

**Goal**: Provide objective risk flags for a content asset. This supports trust scores, education, and downstream verifications.

**Status**: ✅ Complete (100%)

**Code Domain**: OVE (Generic Risk Analysis)

**Dependencies**: EPIC 1

**Implementation Status**: See [EPIC_4_IMPLEMENTATION_AUDIT.md](./audits/EPIC_4_IMPLEMENTATION_AUDIT.md)

### Story Groups

#### Story Group A: Risk Flag Schema
- **Story 4.1** — Risk Flag Schema (Public vs Private) (`packages/ove-risk/src/types/flags.ts`)

#### Story Group B: Pixel Integrity Checks
- **Story 4.2** — Duplicate Detection (`packages/ove-risk/src/analyzers/pixel/duplicate-detector.ts`)
- **Story 4.3** — AI Generation Detection (Stub) (`packages/ove-risk/src/analyzers/pixel/ai-detector.ts`)

#### Story Group C: Metadata Integrity Checks
- **Story 4.4** — C2PA Missing Flag (`packages/ove-risk/src/analyzers/metadata/c2pa-checker.ts`)
- **Story 4.5** — EXIF Timestamp Mismatch (`packages/ove-risk/src/analyzers/metadata/exif-analyzer.ts`)

#### Story Group D: Device Environment Flags
- **Story 4.6** — Device Unverified Flag (Stub) (`packages/ove-risk/src/analyzers/device/device-checker.ts`)

#### Story Group E: Risk Severity Scoring
- **Story 4.7** — Risk Severity Scoring (`packages/ove-risk/src/risk-analyzer.ts`)

#### Story Group F: Integration with PoU VC and Verifier API
- **Story 4.8** — Flags Included in PoU VC (`packages/ove-vc/src/pou/builder.ts`)
- **Story 4.9** — Flags Returned in Verifier API (`apps/server-cloud/src/routes/api/verify.ts`)

#### Story Group G: Frontend Integration
- **Story 4.10** — Flag UI (`apps/put-web/src/components/risk/RiskFlags.tsx`)
- **Story 4.11** — Creator Guidance ("Clear this risk") (`apps/put-web/src/components/risk/FlagRemediation.tsx`)

**Implementation Status**: All stories in EPIC 4 are complete. Basic risk flags are operational and integrated into EPIC 1.

**Note**: This is the foundational risk system. EPIC 11 (ERR v2) extends this with advanced multi-signal analysis.

---

## EPIC 5: C2PA Signing (Write) {#epic-5}

**Goal**: Move from reading C2PA manifests to **issuing** them, becoming a first-class C2PA actor.

**Status**: 🟢 75% Complete

**Code Domain**: OVE (Open Standard Implementation)

**Implementation Status**: See [EPIC_5_IMPLEMENTATION_AUDIT.md](./audits/EPIC_5_IMPLEMENTATION_AUDIT.md)

**Note**: Core functionality complete. Two stories deferred (TEE key generation, remote CA signing) but current implementation is production-ready for development.

### Story Groups

#### Story Group A: Manifest Generation
- **Story 5.1** — Manifest Builder Service (`packages/ove-c2pa/src/builder.ts`)
- **Story 5.2** — Asset Hash Linking (`packages/ove-c2pa/src/processor.ts`)

#### Story Group B: Local Signing (Minimal Workflow)
- **Story 5.3** — TEE Key Generation (Deferred)
- **Story 5.4** — Manifest Signing (`packages/ove-c2pa/src/signer.ts`)

#### Story Group C: Trusted Issuer (SSL.com)
- **Story 5.5** — Remote CA Signing (Deferred)

#### Story Group D: Output & Anchoring
- **Story 5.6** — Embed Manifest in Asset (`packages/ove-c2pa/src/processor.ts`)
- **Story 5.7** — Anchor to Cheqd (`packages/ove-c2pa/src/anchor.ts`)

---

## EPIC 6: Creator Identity & Verified Person Credential {#epic-6}

**Goal**: Let creators verify themselves on their terms using multiple identity providers, enabling trust signals and identity risk clearance.

**Status**: ❌ Not Started (0%)

**Code Domain**: Mixed (OVE schemas, OriginVault business logic)

**Dependencies**: EPIC 0 (Local Trust Cluster), EPIC 13 (Producer Vaults - for vault publishing)

**Implementation Status**: See [EPIC_6_IMPLEMENTATION_AUDIT.md](./audits/EPIC_6_IMPLEMENTATION_AUDIT.md)

**Note**: VPC schemas should be in OVE (generic), identity provider integrations should be in OriginVault (creator-specific).

### Story Groups

#### Story Group A: Identity Verification Flow
- **Story 6.1** — Identity Provider Integration (`apps/server-cloud/src/services/identity/providers/`)
- **Story 6.2** — Identity Verification Session Management (`apps/server-cloud/src/services/identity/sessions/`)
- **Story 6.12** — Patreon Identity Extraction from Logto Webhook (`apps/server-cloud/src/services/identity/providers/patreon.ts`)

#### Story Group B: Verified Person Credential (VPC) Issuance
- **Story 6.3** — VPC Schema Definition (`packages/ove-schemas/src/vpc.ts`)
- **Story 6.4** — VPC Builder Service (`packages/ove-vc/src/vpc/builder.ts`)
- **Story 6.5** — VPC Publishing to Vault (`packages/ove-vault-manager/src/vpc-publisher.ts`)

#### Story Group C: Identity Risk Integration
- **Story 6.6** — Identity Risk Flag Clearance (`packages/ove-risk/src/analyzers/identity/vpc-analyzer.ts`)
- **Story 6.7** — Identity Verification Level Trust Boost (`packages/ove-risk/src/trust-policy.ts`)

#### Story Group D: Persona Switching (v0)
- **Story 6.8** — Persona Selection UI (`apps/put-web/src/pages/SettingsPage.tsx`)
- **Story 6.9** — Persona-VPC Linking (`apps/server-cloud/src/services/identity/personas.ts`)

#### Story Group E: Frontend Integration
- **Story 6.10** — Identity Verification UI Flow (`apps/put-web/src/pages/VerifyIdentityPage.tsx`)
- **Story 6.11** — Identity Badge Display (`apps/put-web/src/components/IdentityBadge.tsx`)

**Integration Points**:
- With EPIC 2: Patreon identity extracted from Logto PostRegister webhook automatically triggers VPC issuance
- With EPIC 4: Identity risk flags cleared when VPC present
- With EPIC 11: Identity signals integrated into multi-signal analysis

---

## EPIC 7: Persona DIDs & Relationship Credentials (FPP-aligned) {#epic-7}

**Goal**: Introduce contextual, pairwise, privacy-preserving identity; allow endorsements, witnessed credentials, and trust graph beginnings.

**Status**: ❌ Not Started (0%)

**Code Domain**: Mixed (OVE DID primitives, OriginVault creator workflows)

**Dependencies**: EPIC 6

**Implementation Status**: See [EPIC_7_IMPLEMENTATION_AUDIT.md](./audits/EPIC_7_IMPLEMENTATION_AUDIT.md)

**Note**: DID/credential primitives should be in OVE (generic), creator persona workflows should be in OriginVault (business logic).

### Story Groups

#### Story Group A: Multi-DID Personas
- **Story 7.1** — Multi-DID Persona Creation (`packages/ove-vc/src/personas/persona-factory.ts`)
- **Story 7.2** — Pairwise DID Generation (`packages/ove-vc/src/personas/pairwise-did.ts`)

#### Story Group B: Verifiable Relationship Credential (VRC)
- **Story 7.3** — VRC Schema Definition (`packages/ove-schemas/src/vrc.ts`)
- **Story 7.4** — VRC Builder Service (`packages/ove-vc/src/credentials/vrc-builder.ts`)

#### Story Group C: Verifiable Endorsement Credential (VEC)
- **Story 7.5** — VEC Schema Definition (`packages/ove-schemas/src/vec.ts`)
- **Story 7.6** — VEC Builder Service (`packages/ove-vc/src/credentials/vec-builder.ts`)

#### Story Group D: Witness Credentials
- **Story 7.7** — Witness Credential Schema (`packages/ove-schemas/src/witness.ts`)
- **Story 7.8** — Witness Credential Builder (`packages/ove-vc/src/credentials/witness-builder.ts`)

#### Story Group E: Graph Model in Database
- **Story 7.9** — Relationship Graph Schema (`apps/server-cloud/src/database/graph-schema.ts`)
- **Story 7.10** — Graph Query Service (`apps/server-cloud/src/services/graph/graph-query.ts`)

#### Story Group F: Frontend Integration
- **Story 7.11** — Persona Management UI (`apps/put-web/src/pages/PersonasPage.tsx`)
- **Story 7.12** — "Add Endorsement" Flow (`apps/put-web/src/components/endorsement/EndorsementFlow.tsx`)
- **Story 7.13** — Trust Graph Explorer (`apps/put-web/src/components/graph/TrustGraphExplorer.tsx`)

**Notes**: 
- FPP-aligned: Follows Functional Privacy Principles for pairwise, contextual identity
- Privacy-preserving: Pairwise DIDs prevent cross-context correlation
- Trust Graph: Foundation for reputation and trust scoring (used in EPIC 11)

---

## EPIC 8: Public Verification Explorer {#epic-8}

**Goal**: Provide a public-facing, trust-enhancing viewer for any asset hash or DID.

**Status**: 🟡 40% Complete

**Code Domain**: OVE (Generic Verification UI)

**Dependencies**: EPIC 1, EPIC 4

**Implementation Status**: See [EPIC_8_IMPLEMENTATION_AUDIT.md](./audits/EPIC_8_IMPLEMENTATION_AUDIT.md)

**Note**: Basic verification page exists (from EPIC 1). Enhanced features (anchor explorer, trust score visualization, embeddable widgets) pending.

### Story Groups

#### Story Group A: Verification Viewer
- **Story 8.1** — `/verify/<hash>` Viewer (`apps/put-web/src/pages/VerifyPage.tsx`)
- **Story 8.2** — Anchor Explorer (cheqd) (`apps/put-web/src/components/verify/AnchorExplorer.tsx`)
- **Story 8.3** — Dossier Summary (`apps/put-web/src/components/verify/DossierSummary.tsx`)

#### Story Group B: Trust Score Display
- **Story 8.4** — Trust Score Visualization (`apps/put-web/src/components/verify/TrustScore.tsx`)
- **Story 8.5** — Risk Flags Display (`apps/put-web/src/components/verify/RiskFlags.tsx`)

#### Story Group C: Creator Identity Relationship
- **Story 8.6** — Relationship to Creator Identity (`apps/put-web/src/components/verify/CreatorIdentity.tsx`)
- **Story 8.7** — Endorsement Display (`apps/put-web/src/components/verify/Endorsements.tsx`)

#### Story Group D: Permalinks & Sharing
- **Story 8.8** — Permalink Support (`apps/put-web/src/components/verify/ShareButton.tsx`)
- **Story 8.9** — Embeddable Verification Widget (`apps/put-web/src/components/verify/EmbedWidget.tsx`)

**Notes**: 
- Public-facing: No authentication required for viewing
- Privacy-respecting: Only public flags and data displayed
- Mobile-friendly: Responsive design for all devices

---

## EPIC 9: Platform SDK + CLI {#epic-9}

**Goal**: Enable platforms, developers, and apps to integrate OpenVerifiable verification.

**Status**: 🟡 60% Complete

**Code Domain**: OVE (Developer Tools)

**Dependencies**: EPIC 1, EPIC 4

**Implementation Status**: See [EPIC_9_IMPLEMENTATION_AUDIT.md](./audits/EPIC_9_IMPLEMENTATION_AUDIT.md)

**Note**: Core SDK functionality exists in `@ove/engine-core`. Missing: thin wrapper with authentication, verification CLI commands, integration examples.

### Story Groups

#### Story Group A: JavaScript SDK
- **Story 9.1** — JS SDK Package (✅ Core exists in `@ove/engine-core`, ⏳ Wrapper pending)
- **Story 9.2** — SDK Authentication (`packages/ove-sdk/src/auth.ts`)
- **Story 9.3** — SDK Verification Methods (`packages/ove-sdk/src/verification.ts`)

#### Story Group B: CLI Verifier
- **Story 9.4** — CLI Verifier Tool (✅ Engine management exists, ⏳ Verification commands pending)
- **Story 9.5** — CLI Configuration (`packages/ove-cli/src/config.ts`)

#### Story Group C: REST & GraphQL Examples
- **Story 9.6** — REST API Examples (`examples/rest/`)
- **Story 9.7** — GraphQL API (Optional) (`apps/server-cloud/src/graphql/`, `examples/graphql/`)

#### Story Group D: Platform Integration Guides
- **Story 9.8** — Patreon Integration Guide (`docs/platform-integration/patreon.md`)
- **Story 9.9** — Substack Integration Guide (`docs/platform-integration/substack.md`)
- **Story 9.10** — Instagram Integration Guide (`docs/platform-integration/instagram.md`)
- **Story 9.11** — Adobe Integration Guide (`docs/platform-integration/adobe.md`)

#### Story Group E: Dev Sandbox Environment
- **Story 9.12** — Dev Sandbox Environment (`tools/dev-sandbox/`)

**Current Status**:
- ✅ `@ove/engine-core` - Full SDK functionality (ingest, analyze, verify, getAsset)
- ✅ `open-verifiable-id-cli` - Engine management and identity CLI
- ⏳ `@openverifiable/sdk` - Thin wrapper with authentication (pending)
- ⏳ CLI verification commands (`ove verify <hash>`) (pending)

---

## EPIC 10: End-to-End "Creator to AI" Pipeline (Verification Economy) {#epic-10}

**Goal**: Demonstrate how creators earn income from verifications, unlocks, and promises-of-use.

**Status**: ❌ Not Started (0%)

**Code Domain**: OriginVault (Business Logic)

**Dependencies**: EPIC 3, EPIC 9

**Implementation Status**: See [EPIC_10_IMPLEMENTATION_AUDIT.md](./audits/EPIC_10_IMPLEMENTATION_AUDIT.md)

**Note**: This epic should be implemented in OriginVault repository. Pipeline orchestration, earnings, and payouts are creator-specific business logic.

### Story Groups

#### Story Group A: Full Pipeline Flow
- **Story 10.1** — Upload → x402 → Payment → Unlock Flow (`apps/server-cloud/src/services/pipeline/pipeline-service.ts`)
- **Story 10.2** — Pipeline State Machine (`apps/server-cloud/src/services/pipeline/state-machine.ts`)

#### Story Group B: Earnings Dashboard
- **Story 10.3** — Earnings Dashboard UI (`apps/put-web/src/pages/EarningsPage.tsx`)
- **Story 10.4** — Earnings Analytics (`apps/put-web/src/components/earnings/Analytics.tsx`)

#### Story Group C: Payout Management
- **Story 10.5** — Payout Service (`apps/server-cloud/src/services/payouts/payout-service.ts`)
- **Story 10.6** — Payout UI (`apps/put-web/src/pages/PayoutsPage.tsx`)

#### Story Group D: "Verified Training Example" Semantics
- **Story 10.7** — Verified Training Example Credential (`packages/ove-schemas/src/verified-training-example.ts`)
- **Story 10.8** — Training Dataset Verification (`packages/ove-cli/src/commands/verify-dataset.ts`)

#### Story Group E: Integration with EPIC 3 & 9
- **Story 10.9** — X.402 Payment Integration (Integration with `packages/ove-x402/`)
- **Story 10.10** — Platform SDK Integration (Integration with `packages/ove-sdk/`)

**Notes**: 
- Monetization: Enables creators to earn from verifications
- AI Training: Provides verified training examples for AI companies
- Full Value Chain: Demonstrates complete creator-to-AI pipeline

---

## EPIC 11: Enhanced Risk Engine (ERR v2) {#epic-11}

**Goal**: Upgrade risk analysis from simple flags to a multi-signal model with graph signals, metadata anomalies, and community endorsements.

**Status**: 🟢 86% Complete (6/7 stories)

**Code Domain**: OVE (Generic Risk Analysis)

**Dependencies**: EPIC 1, EPIC 4

**Implementation Status**: See [EPIC_11_IMPLEMENTATION_AUDIT.md](./audits/EPIC_11_IMPLEMENTATION_AUDIT.md)

**Note**: All backend analyzers complete. Only frontend risk dashboard visualization (Story 11.7) pending.

### Story Groups

#### Story Group A: Metadata & Anomaly Detection
- **Story 11.1** — EXIF/IP Mismatch Detection ✅ (`packages/ove-risk/src/analyzers/metadata/exif-ip-analyzer.ts`)
- **Story 11.2** — Device Authentication & Fingerprinting ✅ (`packages/ove-risk/src/analyzers/device/device-authentication-analyzer.ts`)
- **Story 11.3** — Velocity Checks ✅ (`apps/server-cloud/src/middleware/rate-limiter.ts`)

#### Story Group B: Graph Signals
- **Story 11.4** — History Signal Extraction (Entity Lifecycle Signals) ✅ (`packages/ove-risk/src/analyzers/graph/reputation-analyzer.ts`)
- **Story 11.5** — Endorsement Verification ✅ (`packages/ove-risk/src/analyzers/graph/endorsement-analyzer.ts`)

#### Story Group C: ML Detection (Stub/Integration)
- **Story 11.6** — Deepfake Detection Integration ✅ (`packages/ove-risk/src/analyzers/ml/deepfake-analyzer.ts`)

#### Story Group D: Risk Dashboard
- **Story 11.7** — Visualization of Risk Factors ⏳ (`apps/put-web/src/components/risk/`)

**Implementation Status**: Core implementation complete. Frontend dashboard (Story 11.7) pending.

**See Also**: [EPIC_11_IMPLEMENTATION_SUMMARY.md](./EPIC_11_IMPLEMENTATION_SUMMARY.md) for detailed implementation status.

**Key Achievements**:
- ✅ Multi-signal risk analysis model implemented
- ✅ Policy-driven scoring (no hardcoded trust values)
- ✅ Facts-only analyzers (scoring delegated to policy engine)
- ✅ Context-aware flag severity
- ✅ Extensible analyzer architecture
- ✅ Backward compatible API

---

## EPIC 12: Developer Ecosystem & Plugin Architecture {#epic-12}

**Goal**: Enable developers to build on vaults and extend OVE functionality via SDKs and Plugins.

**Status**: 🟡 40% Complete

**Code Domain**: OVE (Developer Tools)

**Dependencies**: EPIC 0 (Local Trust Cluster)

**Implementation Status**: See [EPIC_12_IMPLEMENTATION_AUDIT.md](./audits/EPIC_12_IMPLEMENTATION_AUDIT.md)

**Note**: Plugin architecture exists in `open-verifiable-id-sdk` (external repo) but needs OVE-specific adaptation. Dev environment exists via EPIC 0.

### Story Groups

#### Story Group A: SDKs & Tooling
- **Story 12.1** — OVE TypeScript SDK v0.1 (New package `packages/sdk`)
- **Story 12.2** — Local Dev Vault Template (`packages/ove-cli/src/commands/dev.ts`)

#### Story Group B: Plugin Architecture
- **Story 12.3** — Plugin Interface Definition (`packages/ove-types/src/plugin.ts`)
- **Story 12.4** — Sandboxed Runtime (`packages/ove-plugin-runtime`)
- **Story 12.5** — Sample Plugin: Auto-Tagger (`examples/plugins/auto-tagger`)

#### Story Group C: Governance & Registry
- **Story 12.6** — Plugin Registry (`apps/server-cloud` - `PluginRegistryService`)
- **Story 12.7** — Plugin Signing (`packages/ove-plugin-runtime` - `PluginVerifier`)

**Current State**:
- ✅ Plugin Architecture exists in `open-verifiable-id-sdk`
- ✅ Base plugin classes (`BasePlugin`, `BaseVerifiablePlugin`)
- ✅ Plugin interfaces and lifecycle management
- ✅ Verification system with Cheqd integration
- ❌ OVE TypeScript SDK v0.1 (pending)
- ❌ Local Dev Vault Template (pending)
- ❌ Plugin Interface Definition (in OVE) (pending)
- ❌ Sandboxed Runtime (in OVE) (pending)

**Note**: The plugin architecture is well-developed in the ID SDK but needs to be integrated/adapted for OVE's use case.

---

## EPIC 13: Producer Vaults {#epic-13}

**Goal**: Provide every creator with a verifiable, private, portable vault for assets and identity.

**Status**: 🟡 30% Complete

**Code Domain**: OriginVault (Business Logic)

**Dependencies**: EPIC 1

**Implementation Status**: See [EPIC_13_IMPLEMENTATION_AUDIT.md](./audits/EPIC_13_IMPLEMENTATION_AUDIT.md)

**Note**: This was previously EPIC 7 but moved to EPIC 13 to make room for Persona DIDs (now EPIC 7).

**CRITICAL BLOCKER**: `packages/ove-vault-manager/` package does not exist. This blocks EPIC 2 entirely. Decision needed: Should vault manager be in OVE (generic) or OriginVault (creator-specific)?

### Story Groups

#### Story Group A: Vault Identity
- **Story 13.1** — Vault DID Creation (`packages/ove-vault-manager` - `VaultFactory`)
- **Story 13.2** — Vault Metadata Schema (`packages/ove-schemas/src/vault.ts`)

#### Story Group B: Storage Structure
- **Story 13.3** — Hierarchical Storage Layout (`packages/ove-storage` - `StorageService`)
- **Story 13.4** — Vault Merkle Tree (`packages/ove-vault-manager` - `VaultIntegrityService`)

#### Story Group C: Access Control
- **Story 13.5** — Persona-Based Access (`apps/server-cloud` - `VaultAuthMiddleware`)
- **Story 13.6** — Export/Import (`packages/ove-cli/src/commands/vault.ts`)

**Notes**: 
- Vault Infrastructure: Foundation for EPIC 2 (Patreon-Gated Vaults)
- Portability: Export/import enables creator sovereignty
- Verifiability: Merkle tree provides integrity proofs
- Access Control: Persona-based access enables fine-grained permissions

**Completion**: EPIC 2 Phase 1 will complete EPIC 13 to 100%.

---

## Epic Status Summary

| Epic | Status | Completion | Code Domain | Dependencies |
|------|--------|------------|-------------|--------------|
| **EPIC 0** | ✅ Complete | 100% | OVE | None |
| **EPIC 1** | ✅ Complete | 100% | OVE | EPIC 0 |
| **EPIC 2** | ❌ Not Started | 0% | OriginVault | EPIC 1, EPIC 6, EPIC 13, EPIC 3 |
| **EPIC 3** | ❌ Not Started | 0% | OriginVault | EPIC 1 |
| **EPIC 4** | ✅ Complete | 100% | OVE | EPIC 1 |
| **EPIC 5** | 🟢 In Progress | 75% | OVE | EPIC 1 |
| **EPIC 6** | ❌ Not Started | 0% | Mixed | EPIC 0, EPIC 13 |
| **EPIC 7** | ❌ Not Started | 0% | Mixed | EPIC 6 |
| **EPIC 8** | 🟡 In Progress | 40% | OVE | EPIC 1, EPIC 4 |
| **EPIC 9** | 🟡 In Progress | 60% | OVE | EPIC 1, EPIC 4 |
| **EPIC 10** | ❌ Not Started | 0% | OriginVault | EPIC 3, EPIC 9 |
| **EPIC 11** | 🟢 In Progress | 86% | OVE | EPIC 1, EPIC 4 |
| **EPIC 12** | 🟡 In Progress | 40% | OVE | EPIC 0 |
| **EPIC 13** | 🟡 In Progress | 30% | OriginVault | EPIC 1 |

**Legend**:
- ✅ Complete
- 🟢 In Progress (High completion)
- 🟡 In Progress (Medium completion)
- 📋 Planning Complete
- 🆕 New Epic

---

## Dependency Graph

```
EPIC 0 (Complete)
  ↓
EPIC 1 (Complete)
  ├─→ EPIC 2 (Planning) ──→ EPIC 3 (New)
  ├─→ EPIC 4 (Complete)
  ├─→ EPIC 5 (75%)
  ├─→ EPIC 8 (New)
  ├─→ EPIC 9 (60%)
  ├─→ EPIC 11 (86%)
  └─→ EPIC 13 (30%) ──→ EPIC 2 Phase 1
        ↓
      EPIC 6 (New) ──→ EPIC 7 (New)
        ↓
      EPIC 2 (Integration)
```

---

## Next Steps

### Immediate Priorities

1. **EPIC 2 Phase 1** (Vault Foundation) - ⚠️ **CRITICAL BLOCKER**
   - Complete EPIC 13 vault infrastructure
   - Unblocks all EPIC 2 work

2. **EPIC 11 Story 11.7** (Risk Dashboard)
   - Frontend visualization of risk factors
   - Final piece of ERR v2

3. **EPIC 5** (C2PA Signing)
   - Complete remaining 25% (manifest embedding, anchoring)

### Parallel Work Opportunities

- **EPIC 3** (X.402 + USDC) - Can be developed in parallel with EPIC 2 Phases 1-5
- **EPIC 6** (Creator Identity) - Can start after EPIC 0 complete
- **EPIC 9** (SDK) - Can continue in parallel with other epics

---

**Document Version**: 2.0  
**Last Updated**: 2025-12-28  
**Maintained By**: OpenVerifiable Engineering Team

---

## Code Domain Classification

For detailed classification of OVE vs OriginVault components, see:
- [CODEBASE_DOMAIN_CLASSIFICATION.md](./audits/CODEBASE_DOMAIN_CLASSIFICATION.md)
- [MIGRATION_PLAN.md](./audits/MIGRATION_PLAN.md)

**Key Principle**: OVE = Generic infrastructure that any platform could use. OriginVault = Creator-specific business logic and monetization features.


