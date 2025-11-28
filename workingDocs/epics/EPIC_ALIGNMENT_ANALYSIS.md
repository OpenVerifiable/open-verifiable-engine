# Epic Structure Alignment Analysis

**Date**: 2025-01-XX  
**Purpose**: Align new EPIC 0-10 structure with existing EPIC 4-10 stories and identify reorganization needs

---

## 📊 Current State

### Existing Roadmap (ROADMAP.md)
- **EPIC 0**: Bootstrap & Infrastructure ✅ (DONE)
- **EPIC 1**: Evidence Ingestion & Proof-of-Upload ✅ (DONE v1)
- **EPIC 2**: Tenant Access Policies (NEXT)
- **EPIC 3-11**: Various features (not fully defined)

### Existing EPIC Stories (EPIC_4_STORIES.md - EPIC_10_STORIES.md)
- **EPIC 4**: Enhanced Risk Engine (ERR v2) - 86% complete
- **EPIC 5**: C2PA Signing (Write) - ~20% complete
- **EPIC 6**: Developer Ecosystem & Plugin Architecture - ~40% complete
- **EPIC 7**: Producer Vaults - ~30% complete
- **EPIC 8**: Public Creator Pages - ~40% complete
- **EPIC 9**: Platform Verification API - ~30% complete
- **EPIC 10**: AI Data Licensing & Forward Permissions - ~25% complete

### New EPIC Structure (from user query)
- **EPIC 0**: Local Trust Cluster (Foundational)
- **EPIC 1**: PUT Core (Public Utility Tool)
- **EPIC 2**: Patreon-Gated Vaults
- **EPIC 3**: X.402 + USDC (Verification & Payment Gate)
- **EPIC 4**: Visual Risk Rubric (ERR v1)
- **EPIC 5**: C2PA Write & Signing
- **EPIC 6**: Creator Identity (VPC)
- **EPIC 7**: Persona DIDs & Relationship Credentials
- **EPIC 8**: Public Verification Explorer
- **EPIC 9**: Platform SDK + CLI
- **EPIC 10**: End-to-End "Creator to AI" Pipeline

---

## 🔄 Alignment & Mapping

### ✅ EPIC 0: Local Trust Cluster
**Status**: Maps to existing EPIC 0 (Bootstrap & Infrastructure) ✅

**Alignment**: 
- ✅ Docker stack exists (`tools/dev-cluster/`)
- ✅ Postgres + Redis + MinIO configured
- ✅ Logto auth integrated
- ✅ Caddy reverse proxy (mentioned in INIT_REQUIREMENTS.md)
- ✅ Local cheqd-studio issuer exists

**Action**: No changes needed - this is already implemented

---

### ✅ EPIC 1: PUT Core
**Status**: Maps to existing EPIC 1 (Evidence Ingestion & Proof-of-Upload) ✅

**Alignment**:
- ✅ Upload endpoint exists
- ✅ File hashing (SHA-256, perceptual hash) ✅
- ✅ EXIF extraction ✅
- ✅ C2PA read ✅
- ✅ Proof-of-Upload VC building ✅
- ✅ DID anchoring (DLR) ✅
- ✅ Encrypted trustRecord storage ✅
- ✅ Public verification endpoint ✅
- ✅ Minimal UI exists (`apps/put-web`)

**Action**: EPIC 1 is complete. The detailed user stories provided can serve as documentation/validation.

---

### 🟡 EPIC 2: Patreon-Gated Vaults
**Status**: Partially overlaps with existing EPIC 7 (Producer Vaults)

**New EPIC 2 Scope**:
- Patreon OAuth login
- Patreon campaign + tier fetch
- Webhooks (pledge create/update/delete)
- Vault access rules: `isPatronOf(creator, tier)`
- Per-creator private vault
- Asset mapping to vault
- "Unlock with Patreon" front-end

**Existing EPIC 7 Scope**:
- Vault DID creation
- Vault metadata schema
- Hierarchical storage layout
- Vault Merkle tree
- Persona-based access
- Export/Import

**Recommendation**:
- **EPIC 2** should focus on **Patreon-specific integration** (OAuth, webhooks, tier-based access)
- **EPIC 7** should focus on **vault infrastructure** (DIDs, storage, access control primitives)
- EPIC 2 depends on EPIC 7 vault infrastructure

**Action**: Split concerns - EPIC 7 provides vault foundation, EPIC 2 adds Patreon-specific access control

---

### 🟡 EPIC 3: X.402 + USDC
**Status**: New epic, not explicitly covered in existing structure

**Scope**:
- X.402 offer generation
- Encrypted dossier packaging
- USDC payment via Base testnet
- Payment receipt → unlock logic
- Record of payment in trustRecord
- cheqd integration for "public receiver DID"
- Verifier-facing endpoint: `/x402/<asset-hash>`

**Existing Coverage**:
- Basic verification endpoints exist (`apps/server-cloud/src/server.ts`)
- No X.402 implementation found
- No payment integration found

**Action**: This is a new epic. Should be added as **EPIC 3** in the roadmap.

---

### ⚠️ EPIC 4: Visual Risk Rubric (ERR v1) vs Enhanced Risk Engine (ERR v2)
**Status**: **NAMING CONFLICT** - These are different versions/levels

**New EPIC 4 (ERR v1)**:
- Basic risk flags (pixel, metadata, environment)
- `c2pa_missing`, `exif_timestamp_mismatch`, `device_unverified`, `duplicate_or_near_duplicate`, `ai_generated_suspected`
- Flags categorized as `public` or `private`
- Basic severity scoring

**Existing EPIC 4 (ERR v2)**:
- Multi-signal risk analysis
- EXIF/IP mismatch detection
- Device authentication & fingerprinting
- Velocity checks
- Reputation scoring
- Endorsement verification
- Deepfake detection integration
- Risk dashboard (pending)

**Analysis**:
- **ERR v1** is the **foundational** risk flag system (already implemented in EPIC 1)
- **ERR v2** is the **enhanced** multi-signal system (86% complete)

**Recommendation**:
1. **Rename existing EPIC 4** → **EPIC 11: Enhanced Risk Engine (ERR v2)**
2. **New EPIC 4** remains as "Visual Risk Rubric (ERR v1)" - but this is already done in EPIC 1
3. **Alternative**: Keep existing EPIC 4 as-is, acknowledge that ERR v1 was delivered in EPIC 1

**Action**: 
- The basic risk flags (ERR v1) are already implemented in EPIC 1
- The enhanced risk engine (existing EPIC 4) should be renamed to avoid confusion
- Consider: **EPIC 4 = ERR v1 (basic flags, already done)**, **EPIC 11 = ERR v2 (enhanced, in progress)**

---

### ✅ EPIC 5: C2PA Write & Signing
**Status**: Aligns with existing EPIC 5 ✅

**Alignment**:
- Both focus on C2PA manifest construction and signing
- Both mention SSL.com certificates
- Both mention local TEE-like signing
- Both mention sidecar and in-file formats

**Action**: Keep existing EPIC 5 structure, update stories to match new EPIC 5 scope if needed

---

### ✅ EPIC 6: Creator Identity (VPC) - PRIORITY ADJUSTMENT
**Status**: **REORGANIZED** - Creator Identity is now EPIC 6 (next priority)

**New EPIC 6** (Creator Identity):
- Identity verification flow
- Stripe + Trinsic + Human Passport integration
- Verified Person Credential (VPC) issuance
- Publish VPC to vault
- Integration with ERR ("identity risk cleared")
- Persona switching v0 (public/private)

**Previous EPIC 6** (Developer Ecosystem):
- Moved to **EPIC 12: Developer Ecosystem & Plugin Architecture**
- OVE TypeScript SDK v0.1
- Local Dev Vault Template
- Plugin Interface Definition
- Sandboxed Runtime
- Sample Plugin: Auto-Tagger
- Plugin Registry
- Plugin Signing

**Decision**: 
- ✅ **EPIC 6** = **Creator Identity & Verified Person Credential** (NEW - Priority: Next after EPIC 4 & 5)
- ✅ **EPIC 12** = **Developer Ecosystem & Plugin Architecture** (moved from EPIC 6)

**Action**: ✅ Complete - EPIC 6 stories file created, EPIC 12 stories file created

---

### ⚠️ EPIC 7: Persona DIDs vs Producer Vaults
**Status**: **OVERLAP** - Related but different concerns

**New EPIC 7**:
- Multi-DID personas
- Pairwise DID generation
- VRC (Verifiable Relationship Credential)
- VEC (Verifiable Endorsement Credential)
- Witness credentials
- Graph model in database

**Existing EPIC 7**:
- Producer Vaults (vault infrastructure)

**Analysis**:
- Personas are used BY vaults (vaults have persona owners)
- But personas are also used independently (for identity, endorsements)
- These are complementary but separate concerns

**Recommendation**:
- **New EPIC 7** → **EPIC 13: Persona DIDs & Relationship Credentials**
- **Existing EPIC 7** → Keep as **EPIC 7: Producer Vaults**
- Note: EPIC 4 (ERR v2) already has endorsement verification, so EPIC 13 would extend that

**Action**: Reassign new EPIC 7 content to a new epic number

---

### 🟡 EPIC 8: Public Verification Explorer
**Status**: Partially overlaps with existing EPIC 8 (Public Creator Pages)

**New EPIC 8**:
- `/verify/<hash>` viewer
- Anchor explorer (cheqd)
- Dossier summary
- Trust score
- Risk flags
- Relationship to creator identity

**Existing EPIC 8**:
- Public Creator Pages
- Public Profile Endpoint
- Persona Selection
- Trust Ladder Display
- Endorsement Summary
- Signed Asset Gallery
- x402 Verification Offer

**Analysis**:
- **New EPIC 8** focuses on **asset verification** (by hash)
- **Existing EPIC 8** focuses on **creator profiles** (by DID/username)
- These are complementary features

**Recommendation**:
- **New EPIC 8** → **EPIC 14: Public Verification Explorer** (asset-focused)
- **Existing EPIC 8** → Keep as **EPIC 8: Public Creator Pages** (creator-focused)
- Or merge: EPIC 8 = "Public Verification & Creator Pages" with both features

**Action**: Decide whether to merge or split - they serve different use cases

---

### 🟡 EPIC 9: Platform SDK + CLI
**Status**: Partially overlaps with existing EPIC 9 (Platform Verification API)

**New EPIC 9**:
- JS SDK (`@openverifiable/sdk`)
- CLI verifier
- REST & GraphQL examples
- Platform integration guides

**Existing EPIC 9**:
- Platform Verification API
- Verification Endpoints (REST)
- API Authentication
- Batch Verification
- C2PA Extraction Service
- Trust Webhooks
- JS SDK (`@openverifiable/verify`)

**Analysis**:
- **New EPIC 9** focuses on **developer tooling** (SDK, CLI, guides)
- **Existing EPIC 9** focuses on **API endpoints** (REST, webhooks)
- These are complementary - API provides endpoints, SDK provides client library

**Recommendation**:
- **Merge**: EPIC 9 = "Platform Verification API & SDK"
  - API endpoints (existing EPIC 9)
  - SDK & CLI (new EPIC 9)
  - Integration guides

**Action**: Merge into single EPIC 9 with both API and SDK components

---

### ⚠️ EPIC 10: End-to-End Pipeline vs AI Data Licensing
**Status**: **COMPLETE CONFLICT** - Different features

**New EPIC 10**:
- Full pipeline from upload → x402 → payment → unlock
- Earnings dashboard
- Payouts
- "Verified training example" semantics for AI companies

**Existing EPIC 10**:
- AI Data Licensing & Forward Permissions
- Forward Permissions Schema
- C2PA Embedding
- Forward Permission Offer (x402)
- Forward Permission Credential (FPC)
- Dataset Scanner
- Revocation

**Analysis**:
- **New EPIC 10** is about **demonstrating the full pipeline** (integration epic)
- **Existing EPIC 10** is about **AI licensing infrastructure** (feature epic)
- New EPIC 10 could USE existing EPIC 10 features

**Recommendation**:
- **New EPIC 10** → **EPIC 15: End-to-End "Creator to AI" Pipeline** (demonstration/integration)
- **Existing EPIC 10** → Keep as **EPIC 10: AI Data Licensing & Forward Permissions**
- EPIC 15 would integrate EPIC 3 (x402), EPIC 10 (licensing), and other features

**Action**: Reassign new EPIC 10 content to a new epic number

---

## 📋 Recommended Epic Structure

### Foundation (0-3)
- **EPIC 0**: Local Trust Cluster ✅ (DONE - maps to existing EPIC 0)
- **EPIC 1**: PUT Core ✅ (DONE - maps to existing EPIC 1)
- **EPIC 2**: Patreon-Gated Vaults 🆕 (depends on EPIC 7 vault infrastructure)
- **EPIC 3**: X.402 + USDC Payment Gate 🆕 (new)

### Core Features (4-5)
- **EPIC 4**: Visual Risk Rubric (ERR v1) ✅ (DONE - part of EPIC 1)
- **EPIC 5**: C2PA Write & Signing 🟡 (maps to existing EPIC 5, ~20% complete)

### Identity & Relationships (6-7, 13)
- **EPIC 6**: Creator Identity & Verified Person Credential 🆕 (NEW - Priority: Next after EPIC 4 & 5)
- **EPIC 7**: Producer Vaults 🟡 (existing EPIC 7, ~30% complete)
- **EPIC 13**: Persona DIDs & Relationship Credentials 🆕 (from new EPIC 7)

### Public Interfaces (8-9)
- **EPIC 8**: Public Creator Pages 🟡 (existing EPIC 8, ~40% complete)
- **EPIC 9**: Platform Verification API & SDK 🟡 (merge existing EPIC 9 + new EPIC 9, ~30% complete)
- **EPIC 14**: Public Verification Explorer 🆕 (from new EPIC 8, asset-focused)

### Advanced Features (10-11, 15)
- **EPIC 10**: AI Data Licensing & Forward Permissions 🟡 (existing EPIC 10, ~25% complete)
- **EPIC 11**: Enhanced Risk Engine (ERR v2) 🟢 (existing EPIC 4, 86% complete)
- **EPIC 15**: End-to-End "Creator to AI" Pipeline 🆕 (from new EPIC 10, integration epic)

---

## 🎯 Action Items

### Immediate
1. ✅ **EPIC 0 & 1**: Already aligned and complete
2. 🆕 **EPIC 2**: Create new epic for Patreon integration (depends on EPIC 7)
3. 🆕 **EPIC 3**: Create new epic for X.402 + USDC payment gate
4. ⚠️ **EPIC 4**: Document that ERR v1 was delivered in EPIC 1; rename existing EPIC 4 → EPIC 11
5. ✅ **EPIC 5**: Keep existing structure, align stories if needed

### Short-term
6. ✅ **EPIC 6**: Creator Identity (NEW - Priority: Next after EPIC 4 & 5) ✅
7. ✅ **EPIC 12**: Developer Ecosystem (moved from EPIC 6) ✅
8. ⚠️ **EPIC 7**: Keep existing (Producer Vaults), create EPIC 13 for Persona DIDs
8. 🟡 **EPIC 8**: Decide merge vs split with new EPIC 8 → EPIC 14
9. 🟡 **EPIC 9**: Merge existing + new into unified "Platform Verification API & SDK"
10. ⚠️ **EPIC 10**: Keep existing (AI Licensing), create EPIC 15 for End-to-End Pipeline

### Documentation
11. Update `ROADMAP.md` with new epic structure
12. Create epic story files for new epics (EPIC 2, 3, 12, 13, 14, 15)
13. Rename existing EPIC 4 files → EPIC 11
14. Update `EPIC_PROGRESS_SUMMARY.md` with new numbering

---

## 📝 Notes

### What Should Move to Later Epics?

From the new EPIC 1 user stories, everything is already implemented in existing EPIC 1. The detailed stories can serve as:
- Documentation/validation
- Test cases
- User acceptance criteria

### Extra Features in Existing Epics

**Existing EPIC 4 (ERR v2)** has advanced features that go beyond basic risk flags:
- Multi-signal analysis (EXIF/IP, device, velocity, reputation, endorsements, ML)
- These are correctly placed as "enhanced" features
- Should remain as EPIC 11 (renamed from EPIC 4)

**Existing EPIC 6 (Plugin Architecture)** is developer-focused, not creator-focused:
- Correctly separate from creator identity features
- Keep as EPIC 6

**Existing EPIC 7 (Producer Vaults)** is infrastructure, not Patreon-specific:
- Correctly separate from Patreon integration
- EPIC 2 (Patreon) should depend on EPIC 7 (Vaults)

---

## ✅ Summary

**Well-Aligned**:
- EPIC 0 ✅
- EPIC 1 ✅
- EPIC 5 ✅ (mostly)

**Need Renaming**:
- Existing EPIC 4 → EPIC 11 (ERR v2)

**Need New Epics**:
- EPIC 2: Patreon-Gated Vaults
- EPIC 3: X.402 + USDC
- EPIC 6: Creator Identity (VPC) ✅ CREATED
- EPIC 13: Persona DIDs & Relationships
- EPIC 14: Public Verification Explorer
- EPIC 15: End-to-End Pipeline

**Reorganized**:
- EPIC 6: Creator Identity (NEW - Priority: Next after EPIC 4 & 5) ✅
- EPIC 12: Developer Ecosystem (moved from EPIC 6) ✅

**Need Merging**:
- EPIC 9: Merge API + SDK

**Keep Separate**:
- EPIC 6: Developer Ecosystem (not creator identity)
- EPIC 7: Producer Vaults (not personas)
- EPIC 8: Public Creator Pages (not asset verification)
- EPIC 10: AI Licensing (not pipeline demo)

