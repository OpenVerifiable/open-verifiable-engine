# Recommended Epic Structure

**Date**: 2025-01-XX  
**Purpose**: Unified epic structure for OpenVerifiable Engine (OVE)

---

## 📊 Epic Overview

| Epic | Name | Status | Dependencies | Notes |
|------|------|--------|--------------|-------|
| **0** | Local Trust Cluster | ✅ DONE | None | Foundation |
| **1** | PUT Core | ✅ DONE | EPIC 0 | Upload, hashing, PoU, verification |
| **2** | Patreon-Gated Vaults | 🆕 NEW | EPIC 1, EPIC 7 | Patreon OAuth, tier-based access |
| **3** | X.402 + USDC Payment Gate | 🆕 NEW | EPIC 1 | Encrypted dossiers, payment unlock |
| **4** | Visual Risk Rubric (ERR v1) | ✅ DONE | EPIC 1 | Basic risk flags (delivered in EPIC 1) |
| **5** | C2PA Write & Signing | 🟢 75% | EPIC 1, EPIC 4 | Builder, signer, processor, anchor all exist |
| **6** | Creator Identity & VPC | 🆕 NEW | EPIC 0, EPIC 7 | Identity verification, VPC issuance |
| **7** | Persona DIDs & Relationship Credentials | 🆕 NEW | EPIC 6 | VRC, VEC, witness credentials |
| **8** | Public Verification Explorer | 🆕 NEW | EPIC 1, EPIC 4 | Asset verification viewer |
| **9** | Platform SDK + CLI | 🟡 60% | EPIC 1, EPIC 4 | Engine SDK in @ove/engine-core, CLI exists |
| **10** | End-to-End "Creator to AI" Pipeline | 🆕 NEW | EPIC 3, EPIC 9 | Full pipeline demo, earnings |
| **11** | Enhanced Risk Engine (ERR v2) | 🟢 90% | EPIC 1, EPIC 4 | Multi-signal analysis, dashboard pending |
| **12** | Developer Ecosystem & Plugins | 🟡 40% | EPIC 0 | SDK, plugin architecture |
| **13** | Producer Vaults | 🟡 55% | EPIC 1 | Storage infrastructure, registries, multi-tenant |

---

## 🏗️ Epic Dependencies Graph

```
EPIC 0 (Foundation)
  ├─> EPIC 1 (PUT Core)
  │     ├─> EPIC 2 (Patreon Vaults)
  │     ├─> EPIC 3 (X.402 Payment)
  │     ├─> EPIC 4 (ERR v1) ✅
  │     ├─> EPIC 5 (C2PA Signing)
  │     ├─> EPIC 8 (Verification Explorer)
  │     ├─> EPIC 9 (Platform SDK)
  │     ├─> EPIC 10 (End-to-End Pipeline)
  │     └─> EPIC 11 (ERR v2)
  │
  ├─> EPIC 6 (Creator Identity)
  │     └─> EPIC 7 (Personas & Relationships)
  │
  └─> EPIC 12 (Developer Ecosystem)

EPIC 1 (PUT Core)
  └─> EPIC 13 (Producer Vaults)

EPIC 4 (ERR v1)
  └─> EPIC 11 (ERR v2)

EPIC 5 (C2PA Signing)
  └─> EPIC 10 (End-to-End Pipeline)

EPIC 3 (X.402) + EPIC 9 (Platform SDK)
  └─> EPIC 10 (End-to-End Pipeline)
```

---

## 📝 Detailed Epic Descriptions

### EPIC 0: Local Trust Cluster ✅
**Status**: Complete  
**Location**: `tools/dev-cluster/`, `INIT_REQUIREMENTS.md`

**Purpose**: Build a local, sovereign OriginVault cluster that anyone can run (developer, creator, newsroom, enterprise).

**Deliverables**:
- ✅ Docker or Deno+Docker hybrid stack
- ✅ Local cheqd-studio issuer
- ✅ Postgres + Redis + MinIO
- ✅ Logto auth (Patreon connector enabled)
- ✅ Local signer (TEE-like signing process)
- ✅ Reverse proxy (Caddy)
- ✅ OVE core packages running locally

**OVE Components**:
- Storage abstractions
- VC builders
- DID utilities
- C2PA read tools

**OriginVault Components**:
- Cluster configuration
- Branding
- Auth wiring
- Patreon connector
- Creator vault logic

**Dependencies**: None (this is the base system)

**Stories**: See `EPIC_0_STORIES.md`

---

### EPIC 1: PUT Core ✅
**Status**: Complete (v1)  
**Location**: `apps/server-cloud/`, `apps/put-web/`, `packages/ove-*`

**Purpose**: Enable creators to verify content, generate PoU credentials, and anchor provenance.

**Deliverables**:
- ✅ Upload endpoint (`POST /upload`)
- ✅ File hashing (SHA-256, perceptual hash)
- ✅ EXIF extraction
- ✅ C2PA read (if present)
- ✅ Proof-of-Upload VC building
- ✅ DID anchoring (DLR)
- ✅ Encrypted trustRecord storage
- ✅ Public verification endpoint (`GET /verify/:hash`)
- ✅ Minimal UI (upload → proof → view)

**OVE Components**:
- VC schema + building
- C2PA parser wrapper
- DLR anchoring helper
- Minimal verifier

**OriginVault Components**:
- PUT UI
- Authentication
- Verification page design
- Vault ingest

**Dependencies**: EPIC 0

**Stories**: See `EPIC_1_STORIES.md` (7 story groups: 1.1-7.3)

---

### EPIC 2: Patreon-Gated Vaults 🆕
**Status**: New Epic  
**Dependencies**: EPIC 1, EPIC 13

**Purpose**: Allow creators to host a private vault where paying Patreon supporters can access verified content.

**Deliverables**:
- Patreon OAuth login
- Patreon campaign + tier fetch
- Webhooks (pledge create/update/delete)
- Vault access rules: `isPatronOf(creator, tier)`
- Per-creator private vault
- Asset mapping to vault
- "Unlock with Patreon" front-end

**OVE Components**:
- None (Patreon integration is platform-specific)

**OriginVault Components**:
- Vault model
- Patreon connector
- Access-control logic
- "Member-only vault" UI

**Stories**: See `EPIC_2_STORIES.md`

---

### EPIC 3: X.402 + USDC Payment Gate 🆕
**Status**: New Epic  
**Dependencies**: EPIC 1

**Purpose**: Enable third parties (AI companies, platforms, verifiers) to pay to access provenance evidence using an open, interoperable payment protocol.

**Deliverables**:
- X.402 offer generation
- Encrypted dossier packaging
- USDC payment via supported chain (Base testnet)
- Payment receipt → unlock logic
- Record of payment in trustRecord
- cheqd integration for "public receiver DID" (verification wallet)
- Verifier-facing endpoint: `/x402/<asset-hash>`

**OVE Components**:
- x402 offer creator
- Dossier format (Merkle-based)
- Payment receipt verifier

**OriginVault Components**:
- Payment UI + instructions
- Vault "paid unlock" view
- Receipt persistence

**Stories**: See `EPIC_3_STORIES.md`

---

### EPIC 4: Visual Risk Rubric (ERR v1) ✅
**Status**: Complete (delivered as part of EPIC 1)  
**Dependencies**: EPIC 1

**Purpose**: Provide objective risk flags for a content asset. This supports trust scores, education, and downstream verifications.

**Deliverables**:
- ✅ Risk flag schema (public vs private)
- ✅ Pixel integrity checks
- ✅ Metadata integrity checks
- ✅ Device environment flags (stub until attestation exists)
- ✅ Risk severity scoring
- ✅ Inclusion in PoU VC and verifier API

**OVE Components**:
- Flag registry
- Flag computation logic
- Schemas & types

**OriginVault Components**:
- Flag UI
- Creator guidance ("Clear this risk")
- Recommended actions (Verify, Add EXIF, etc.)

**Stories**: See `EPIC_4_STORIES.md`

**Note**: This is the foundational risk system. EPIC 11 (ERR v2) extends this with advanced signals.

---

### EPIC 5: C2PA Write & Signing 🟢
**Status**: ~75% Complete  
**Dependencies**: EPIC 1, EPIC 4

**Purpose**: Allow creators to produce signed provenance manifests containing OriginVault assertions.

**Deliverables**:
- ✅ Construct C2PA manifests (`ManifestBuilderFactory`)
- ✅ Embed OV assertions (CAWG Identity/Metadata, OriginVault PoU)
- ✅ Manage sidecar and in-file formats (`AssetProcessor`)
- ✅ Local signing model (`C2paSigner` with ES256/RS256)
- ✅ Anchor to Cheqd (`CheqdAnchorService`)
- ⏳ Interact with SSL.com production certificate (test certs work)
- ⏳ TEE/HSM production signing (local keys work for development)

**OVE Components**:
- ✅ Manifest builder (`packages/ove-c2pa/src/builder.ts`)
- ✅ Assertion schemas (CAWG + OriginVault)
- ✅ Signature wrapper (`packages/ove-c2pa/src/signer.ts`)
- ✅ Asset processor (`packages/ove-c2pa/src/processor.ts`)
- ✅ Anchor service (`packages/ove-c2pa/src/anchor.ts`)

**OriginVault Components**:
- UI: "Sign with OriginVault"
- Manage sidecar files
- Re-verification path

**Stories**: See `EPIC_5_STORIES.md`

**Note**: Fully functional for development. Needs production hardening (SSL.com CA, TEE/HSM).

---

### EPIC 6: Creator Identity & Verified Person Credential 🆕
**Status**: New Epic (Priority: Next after EPIC 4 & 5)  
**Dependencies**: EPIC 0, EPIC 13

**Purpose**: Let creators verify themselves on their terms using multiple identity providers.

**Deliverables**:
- Identity verification flow
- Stripe + Trinsic + Human Passport integration
- Verified Person Credential issuance
- Publish VPC to vault
- Integration with ERR ("identity risk cleared")
- Persona switching v0 (public/private)

**OVE Components**:
- VPC schema
- DID linkages
- Minimal relationship support

**OriginVault Components**:
- UI flows
- Linking identity to vault
- Tiered trust ladder updates

**Stories**: See `EPIC_6_STORIES.md`

**Note**: This enables creators to verify themselves and clear identity risk flags. Foundation for EPIC 7 (Personas & Relationships).

---

### EPIC 7: Persona DIDs & Relationship Credentials 🆕
**Status**: New Epic  
**Dependencies**: EPIC 6

**Purpose**: Introduce contextual, pairwise, privacy-preserving identity; allow endorsements, witnessed credentials, and trust graph beginnings.

**Deliverables**:
- Multi-DID personas
- Pairwise DID generation
- VRC (Verifiable Relationship Credential)
- VEC (Verifiable Endorsement Credential)
- Witness credentials
- Graph model in database

**OVE Components**:
- All schemas (VRC, VEC, witness)
- Builders and verify functions

**OriginVault Components**:
- UI for personas
- "Add endorsement" flow
- Trust graph explorer

**Stories**: See `EPIC_7_STORIES.md`

**Note**: This extends EPIC 6 (Creator Identity) with full persona DID system. EPIC 11 (ERR v2) already has endorsement verification, so this extends that with full relationship graph.

---

### EPIC 8: Public Verification Explorer 🆕
**Status**: New Epic  
**Dependencies**: EPIC 1, EPIC 4

**Purpose**: Provide a public-facing, trust-enhancing viewer for any asset hash or DID.

**Deliverables**:
- `/verify/<hash>` viewer
- Anchor explorer (cheqd)
- Dossier summary
- Trust score
- Risk flags
- Relationship to creator identity

**OVE Components**:
- Verification logic
- Trust evaluation engine

**OriginVault Components**:
- User interface
- Permalinks
- Branding

**Stories**: See `EPIC_8_STORIES.md`

---

### EPIC 9: Platform SDK + CLI 🟡
**Status**: ~60% Complete  
**Dependencies**: EPIC 1, EPIC 4

**Purpose**: Enable platforms, developers, and apps to integrate OriginVault verification.

**Deliverables**:
- ✅ Engine SDK core (`@ove/engine-core` with `ingest`, `analyze`, `verify`, `getAsset`)
- ⏳ SDK wrapper (`@openverifiable/sdk` - thin layer + auth)
- ✅ CLI tool (`open-verifiable-id-cli` - engine management + identity)
- ⏳ CLI verification commands (`ove verify <hash>`)
- ⏳ REST & GraphQL examples
- ⏳ Platform integration guides (Patreon, Substack, Instagram, Adobe)

**OVE Components**:
- ✅ SDK core (`packages/ove-engine-core/`)
- ⏳ SDK wrapper (`packages/ove-sdk/` - to be created)
- ✅ Verification endpoints (`apps/server-cloud/src/server.ts`)

**OriginVault Components**:
- ✅ CLI (`open-verifiable-id-cli` - separate repo)
- ⏳ Documentation
- ⏳ Use-case examples
- ⏳ Dev sandbox environment

**Stories**: See `EPIC_9_STORIES.md`

**Note**: Core SDK functionality exists in `@ove/engine-core`. Need wrapper package with authentication layer.

---

### EPIC 10: End-to-End "Creator to AI" Pipeline 🆕
**Status**: New Epic  
**Dependencies**: EPIC 3, EPIC 9

**Purpose**: Demonstrate how creators earn income from verifications, unlocks, and promises-of-use.

**Deliverables**:
- Full pipeline from upload → x402 → payment → unlock
- Earnings dashboard
- Payouts
- "Verified training example" semantics for AI companies

**OVE Components**:
- Credential schemas
- Payment receipts
- Provenance lineage

**OriginVault Components**:
- Earnings UI
- Payout management

**Stories**: See `EPIC_10_STORIES.md`

---

### EPIC 11: Enhanced Risk Engine (ERR v2) 🟢
**Status**: 90% Complete (6/7 stories)  
**Dependencies**: EPIC 1, EPIC 4

**Purpose**: Upgrade risk analysis from simple flags to a multi-signal model with graph signals, metadata anomalies, and community endorsements.

**Deliverables**:
- ✅ EXIF/IP Mismatch Detection
- ✅ Device Authentication & Fingerprinting
- ✅ Velocity Checks
- ✅ History Signal Extraction (entity lifecycle)
- ✅ Endorsement Verification
- ✅ Deepfake Detection Integration
- ⏳ Risk Dashboard (frontend pending)

**Location**: `packages/ove-risk/src/analyzers/`

**Stories**: See `EPIC_11_STORIES.md`

**Note**: This is the advanced multi-signal risk system. Backend complete, only frontend dashboard remaining.

---

### EPIC 12: Developer Ecosystem & Plugin Architecture 🟡
**Status**: ~40% Complete  
**Dependencies**: EPIC 0

**Purpose**: Enable developers to build on vaults and extend OV functionality via SDKs and Plugins.

**Deliverables**:
- OVE TypeScript SDK v0.1
- Local Dev Vault Template
- Plugin Interface Definition
- Sandboxed Runtime
- Sample Plugin: Auto-Tagger
- Plugin Registry
- Plugin Signing

**Location**: `packages/ove-plugin-runtime/` (doesn't exist yet), `packages/sdk/` (doesn't exist yet)

**Stories**: See `EPIC_12_STORIES.md`

**Note**: Plugin architecture exists in `open-verifiable-id-sdk` but needs integration into OVE.

---

### EPIC 13: Producer Vaults 🟡
**Status**: ~55% Complete  
**Dependencies**: EPIC 1

**Purpose**: Provide every creator with a verifiable, private, portable vault for assets and identity.

**Deliverables**:
- ✅ Storage infrastructure (S3, Postgres adapters)
- ✅ Multi-tenant database schema (RLS, tenant isolation)
- ✅ Trust framework registry
- ✅ User-defined registries (DLR-backed)
- ✅ API key management (Cheqd Studio compatible)
- ⏳ Vault DID creation service (abstraction layer)
- ⏳ Vault metadata schema (Zod + JSON-LD)
- ⏳ Hierarchical storage layout (vault-specific paths)
- ⏳ Vault Merkle tree (integrity proofs)
- ⏳ Persona-based access (fine-grained permissions)
- ⏳ Export/Import CLI commands

**Location**: 
- ✅ Storage: `packages/ove-storage/`
- ⏳ Vault Manager: `packages/ove-vault-manager/` (to be created)

**Stories**: See `EPIC_13_STORIES.md`

**Note**: Strong infrastructure foundation exists. Need vault-specific abstraction layer on top of storage/registry infrastructure.

---

## 🎯 Priority Recommendations

### Phase 1: Foundation (Complete ✅)
- EPIC 0, EPIC 1, EPIC 4

### Phase 2: Core Features (In Progress)
1. **EPIC 11** (ERR v2) - Complete dashboard (90% → 100%)
2. **EPIC 5** (C2PA Signing) - Production hardening (75% → 100%)
3. **EPIC 13** (Producer Vaults) - Vault manager abstraction (55% → 100%)
4. **EPIC 9** (Platform SDK) - SDK wrapper + auth (60% → 100%)

### Phase 3: Identity & Relationships
4. **EPIC 6** (Creator Identity) - Foundation for trust ⭐ NEXT
5. **EPIC 7** (Personas & Relationships) - Trust graph
6. **EPIC 8** (Verification Explorer) - Public verification

### Phase 4: Monetization & Access
7. **EPIC 3** (X.402 Payment) - Enables verifier-pays model
8. **EPIC 2** (Patreon Vaults) - Creator monetization
9. **EPIC 10** (End-to-End Pipeline) - Full value chain demonstration

### Phase 5: Developer & Platform Tools
10. **EPIC 9** (Platform SDK & CLI) - Platform integration
11. **EPIC 12** (Developer Ecosystem) - Plugin architecture

---

## 📋 Migration Checklist

### File Renaming
- [x] Rename `EPIC_4_STORIES.md` → `EPIC_11_STORIES.md` (ERR v2)
- [x] Rename `EPIC_4_IMPLEMENTATION_SUMMARY.md` → `EPIC_11_IMPLEMENTATION_SUMMARY.md`
- [ ] Update all references to "EPIC 4" in code comments/docs

### New Epic Files
- [ ] Create `EPIC_0_STORIES.md` (Local Trust Cluster)
- [ ] Create `EPIC_1_STORIES.md` (PUT Core - detailed user stories)
- [ ] Create `EPIC_2_STORIES.md` (Patreon-Gated Vaults)
- [ ] Create `EPIC_3_STORIES.md` (X.402 + USDC)
- [ ] Create `EPIC_4_STORIES.md` (ERR v1 - basic flags)
- [x] Create `EPIC_6_STORIES.md` (Creator Identity) ✅
- [ ] Create `EPIC_7_STORIES.md` (Persona DIDs - update from Producer Vaults)
- [ ] Create `EPIC_8_STORIES.md` (Public Verification Explorer - update from Creator Pages)
- [ ] Create `EPIC_9_STORIES.md` (Platform SDK + CLI - update from Platform API)
- [ ] Create `EPIC_10_STORIES.md` (End-to-End Pipeline - update from AI Licensing)
- [x] Create `EPIC_12_STORIES.md` (Developer Ecosystem) ✅
- [ ] Create `EPIC_13_STORIES.md` (Producer Vaults - moved from EPIC 7)

### Documentation Updates
- [ ] Update `ROADMAP.md` with new epic structure
- [ ] Update `EPIC_PROGRESS_SUMMARY.md` with new numbering
- [ ] Update `README.md` epic references
- [ ] Update any ADRs that reference epic numbers

### Code Updates
- [ ] Update package.json descriptions if they reference epic numbers
- [ ] Update code comments that reference epic numbers
- [ ] Update test descriptions if they reference epic numbers

---

## ✅ Summary

**Total Epics**: 14 (0-13)  
**Complete**: 3 (EPIC 0, 1, 4)  
**In Progress**: 5 (EPIC 5, 9, 11-13)  
**New**: 6 (EPIC 2, 3, 6-8, 10)  

**Key Decisions**:
1. ✅ Keep EPIC 0, 1, 4 as-is (complete)
2. ✅ Rename existing EPIC 4 → EPIC 11 (ERR v2)
3. ✅ EPIC 7 is now Persona DIDs (was Producer Vaults)
4. ✅ EPIC 8 is now Public Verification Explorer (was Creator Pages)
5. ✅ EPIC 9 is now Platform SDK + CLI (was Platform API)
6. ✅ EPIC 10 is now End-to-End Pipeline (was AI Licensing)
7. ✅ EPIC 13 is Producer Vaults (moved from EPIC 7)
