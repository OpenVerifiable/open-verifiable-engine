# Evidence Reliability Reports (ERR) - Implementation Roadmap

**Status**: Multi-Epic Feature  
**Timeline**: Epic 1 (Complete) → Epic 6 (Full ERR)  
**Version**: Roadmap v1.0  

---

## Overview

Evidence Reliability Reports (ERR) is an advanced trust infrastructure that provides structured, verifiable reliability assessments for digital content. Rather than being a single epic, ERR is built progressively across 6 epics, with each adding critical capabilities.

**Core Vision**:
- Embed structured reliability reports into C2PA manifests (`org.openverifiable.er` assertion)
- Support public (anchored on Cheqd) and private (did:web:vh, did:scid) hosting modes
- Enable selective evidence disclosure with access control
- Implement verifier-pays monetization flows
- Support journaling with ephemeral DIDs
- Provide validator tools with flag DID resolution

---

## Epic-by-Epic Build Plan

### ✅ Epic 1: Evidence Ingestion & Proof-of-Upload (COMPLETE)

**ERR Foundation Delivered**:
- ✅ Basic risk flag generation (RiskAnalyzer)
- ✅ Trust scoring system (TrustPolicyEngine)
- ✅ Schema-driven, non-subjective flag generation
- ✅ C2PA manifest reading
- ✅ Evidence encryption (AES-256-GCM)
- ✅ Public/private flag scoping

**What This Enables for ERR**:
- Content can be analyzed and assigned objective flags
- Trust points quantify quality signals
- Foundation for more sophisticated reliability assessments

**Current Flags** (3 types):
```typescript
- c2pa_missing (severity: warning, category: provenance)
- device_unverified (severity: info, category: identity)  
- duplicate_detected (severity: warning, category: integrity)
```

**Gaps Remaining**:
- No ERR as formal C2PA assertion (just flags in API response)
- No flag DID registry
- No external evidence packages
- No verifier-pays flow

---

### 🔄 Epic 2: Tenant Access Policies

**ERR Components to Add**:

#### 2.1 Credential Status Lists (StatusList2021)
- **What**: Implement W3C StatusList2021 on Cheqd for ERR credentials
- **Why**: Enable revocation and suspension of reliability reports
- **Implementation**:
  ```typescript
  interface ErrCredentialStatus {
    id: string; // did:cheqd:*/resources/err-status#idx
    type: 'StatusList2021Entry';
    statusPurpose: 'revocation' | 'suspension';
    statusListIndex: string;
  }
  ```
- **Files to Create**:
  - `packages/ove-status/src/status-list-manager.ts`
  - `packages/ove-status/src/revocation.ts`
- **Tests**: Revoke an ERR and verify it shows as invalid

#### 2.2 Multi-Tenant Evidence Isolation
- **What**: Ensure different tenants can't access each other's evidence
- **Why**: Privacy and selective disclosure require tenant boundaries
- **Implementation**:
  - Add `tenantId` to TrustRecord schema
  - Filter evidence queries by tenant
  - Implement permission-based decryption keys (one key per tenant)

#### 2.3 Access Control Policies
- **What**: Define who can access which evidence
- **Why**: Foundation for selective disclosure (Component 3)
- **Implementation**:
  - Create policy schema: `{ requiredCredential?, requiredPayment?, allowedDIDs? }`
  - Store policies in TrustRecord metadata
  - Check policies before returning encrypted evidence

**Milestone**: By end of Epic 2, ERR credentials can be revoked, evidence is tenant-isolated, and basic access policies exist.

---

### 🔄 Epic 3: X.402 & Verification Wallet

**ERR Components to Add**:

#### 3.1 Verifier-Pays Flow (Component 4)
- **What**: Implement payment-gated evidence access
- **Why**: Monetize verification and compensate creators
- **Implementation**:
  ```typescript
  // Verifier requests evidence
  POST /evidence/:hash/request
  Response: { 
    accessRequired: { type: 'payment', amount: 5, token: 'CHEQ' },
    paymentAddress: 'cheqd1...'
  }
  
  // After payment
  POST /evidence/:hash/claim
  Body: { transactionHash: '0x...' }
  Response: { evidenceUrl: 'ipfs://...', decryptionKey: '...' }
  ```
- **Files to Create**:
  - `packages/ove-payment/src/x402-handler.ts`
  - `packages/ove-payment/src/cheqd-payment-verifier.ts`
  - `apps/server-cloud/src/routes/evidence.ts`

#### 3.2 Fee-Conditioned Credentials
- **What**: Integrate Cheqd's fee conditions for credential issuance
- **Why**: Payment can trigger status list updates granting access
- **Implementation**:
  - When verifier pays, flip bit in access status list
  - Issue temporary "Evidence Access Token" credential
  - Credential includes reference to paid evidence package

#### 3.3 Payment Split Logic
- **What**: Revenue sharing between creator and platform
- **Why**: OriginVault business model (Component 10)
- **Implementation**:
  - 80% to content creator
  - 20% to OriginVault platform fee
  - Configurable per tenant tier

**Milestone**: By end of Epic 3, verifiers can pay to access evidence, creators earn revenue, and the verifier-pays model is live.

---

### 🔄 Epic 4: Enhanced Risk Engine (ERR v1.0)

**ERR Components to Add** (Majority of ERR Functionality):

#### 4.1 Flag DID Registry (Component 7)
- **What**: Create DID-based flag definitions with translations
- **Why**: Decentralized, extensible flag system
- **Implementation**:
  ```typescript
  // Register flags on Cheqd
  did:cheqd:testnet:flag-registry/resources/c2pa_missing
  {
    "name": { "en": "C2PA Missing", "es": "C2PA Falta" },
    "description": { "en": "No C2PA manifest detected" },
    "severity": "warning",
    "category": "provenance",
    "icon": "data:image/svg+xml;base64,..."
  }
  ```
- **See**: `FLAG_REGISTRY_DESIGN.md` for detailed specification
- **Files to Create**:
  - `packages/ove-flags/src/flag-registry.ts`
  - `packages/ove-flags/src/did-resolver.ts`
  - `tools/flag-registry/` (scripts to populate Cheqd)

#### 4.2 External Evidence Packages (Component 3)
- **What**: Support attaching evidence files with selective disclosure
- **Why**: Enable proof-backed ERRs without exposing everything publicly
- **Implementation**:
  - Evidence storage (IPFS integration)
  - Evidence packaging (bundle multiple files)
  - Evidence encryption (per-package keys)
  - Access descriptor in TrustRecord:
    ```typescript
    evidenceReferences: [{
      did: 'did:ovres:abc123',
      hash: 'sha256:...',
      accessPolicy: 'did:ovpolicy:require-journalist-credential'
    }]
    ```
- **Files to Create**:
  - `packages/ove-evidence/src/package-builder.ts`
  - `packages/ove-evidence/src/ipfs-adapter.ts`
  - `packages/ove-evidence/src/access-controller.ts`

#### 4.3 ODRL Policy Engine (Component 3)
- **What**: Express and evaluate access policies
- **Why**: Flexible access control for evidence
- **Implementation**:
  - Define standard policies:
    - `credential-required`: Must present VC of specific type
    - `payment-required`: Must pay X tokens
    - `did-allowed`: Must be in whitelist
  - Policy evaluation engine
  - Policy DID anchoring (policies themselves are DIDs)

#### 4.4 Formal ERR Credential (Component 5)
- **What**: Issue ERR as standalone Verifiable Credential
- **Why**: Portability - ERR can exist outside content file
- **Schema**:
  ```typescript
  {
    "@context": ["https://www.w3.org/2018/credentials/v1", 
                 "https://openverifiable.org/er/v1"],
    "type": ["VerifiableCredential", "EvidenceReliabilityReportCredential"],
    "issuer": "did:cheqd:originvault",
    "credentialSubject": {
      "contentHash": "sha256:...",
      "flags": [
        { "flagDid": "flag:ove:c2pa_missing", "value": true },
        { "flagDid": "flag:ove:metadata_removed", "value": true }
      ],
      "evidenceReferences": [...],
      "analysisDate": "2025-11-22T00:00:00Z"
    },
    "credentialStatus": {
      "id": "did:cheqd:.../resources/err-status#42",
      "type": "StatusList2021Entry"
    }
  }
  ```
- **Files to Create**:
  - `packages/ove-err/src/err-builder.ts`
  - `packages/ove-err/src/err-issuer.ts`
  - `packages/ove-err/src/multi-issuer.ts`

#### 4.5 Advanced Rule Engine (Component 8)
- **What**: Expand rule-based flag generation
- **Current**: 3 basic flags
- **Add** (50+ flags total):
  - **Metadata Integrity** (10 flags):
    - `exif_present`, `exif_stripped`, `exif_modified`
    - `gps_present`, `gps_removed`
    - `camera_info_present`, `timestamp_valid`
  - **Source Verification** (8 flags):
    - `source_url_provided`, `source_url_verified`
    - `camera_serial_matched`, `device_id_verified`
  - **Editing Analysis** (12 flags):
    - `unedited`, `minor_edits`, `major_edits`
    - `photoshop_detected`, `gimp_detected`
    - `filter_applied`, `crop_detected`
  - **Provenance** (10 flags):
    - `c2pa_valid`, `c2pa_invalid`, `c2pa_tampered`
    - `chain_of_custody_complete`, `missing_originator`
    - `trusted_signer`, `untrusted_signer`
  - **Duplicates** (6 flags):
    - `exact_duplicate`, `near_duplicate`, `variation_of`
    - `reverse_search_found`, `known_stock_image`
  - **AI/Synthetic** (8 flags):
    - `ai_generated_detected`, `ai_edited_detected`
    - `deepfake_suspected`, `synthetic_media`
- **Implementation**:
  ```typescript
  class AdvancedRuleEngine {
    evaluateMetadataIntegrity(exif): Flag[]
    evaluateSourceConsistency(c2pa, userSuppliedSource): Flag[]
    evaluateEditingHistory(c2paActions): Flag[]
    evaluateDuplicates(pHash, sha256): Flag[]
    evaluateAiSignals(imageAnalysis): Flag[]
  }
  ```

#### 4.6 Validator Tools & UI (Component 7)
- **What**: Verification portal and SDK
- **Why**: Third parties need to verify ERRs independently
- **Deliverables**:
  - Enhanced `/verify/:hash` to show ERR credential details
  - Flag DID resolution and translation display
  - Manifest state checking (superseded, contested)
  - SDK: `openverifiable.verifyContent(file)` returns structured ERR
  - CLI: `ovtool verify file.jpg --verbose`
  - Verification Portal v2 with expanded UI

**Milestone**: Epic 4 delivers ERR v1.0 - formal ERR credentials, flag registry, evidence packages, advanced rules, and validator tools.

---

### 🔄 Epic 5: C2PA Signing (Write)

**ERR Components to Add**:

#### 5.1 ERR C2PA Assertion (Component 1)
- **What**: Embed ERR directly into C2PA manifests
- **Why**: Self-contained reliability reports in the content file itself
- **Implementation**:
  - Register `org.openverifiable.er` assertion type with C2PA
  - Write ERR JSON into manifest as custom assertion
  - Sign manifest with issuer's DID key
  - Ensure compatibility with standard C2PA verifiers
- **Format**:
  ```json
  {
    "label": "org.openverifiable.er",
    "data": {
      "version": "1.0",
      "issuer": "did:cheqd:originvault",
      "contentHash": "sha256:...",
      "flags": ["flag:ove:c2pa_missing", "flag:ove:..."],
      "trustScore": 42,
      "evidenceReferences": [...]
    },
    "signature": "..."
  }
  ```
- **Files to Create**:
  - `packages/ove-c2pa/src/writer.ts` (C2PA writing)
  - `packages/ove-c2pa/src/err-assertion.ts`
  - `packages/ove-c2pa/src/manifest-signer.ts`

#### 5.2 TEE/HSM Integration (Security)
- **What**: Trusted Execution Environment for signing keys
- **Why**: Production-grade key security (referenced in ERR plan)
- **Options**:
  - Enarx TEE
  - AWS Nitro Enclaves  
  - Intel SGX
- **Implementation**:
  - Deploy signing service in TEE
  - Store keys in FIPS-certified HSM
  - Remote attestation for integrity
- **ADR Required**: ADR 009 - TEE/HSM Integration Strategy

#### 5.3 Manifest Versioning & Updates
- **What**: Support updating manifests when new ERRs issued
- **Why**: Content can have multiple reliability assessments over time
- **Implementation**:
  - Version manifests (v1, v2, etc.)
  - Link to previous version
  - Mark old versions as superseded in status list

**Milestone**: Epic 5 delivers self-contained ERR manifests embedded in content files.

---

### 🔄 Epic 6: Identity & Personas

**ERR Components to Add**:

#### 6.1 Ephemeral DID Support (Component 6)
- **What**: did:peer and did:key for offline/journaling
- **Why**: Enable offline evidence capture and later linking
- **Implementation**:
  - Generate did:peer in browser/device
  - Sign ERRs with ephemeral keys
  - Store locally until ready to anchor
- **Files to Create**:
  - `packages/ove-did/src/peer-did-manager.ts`
  - `packages/ove-did/src/ephemeral-signer.ts`

#### 6.2 DID Linking Credentials (Component 6)
- **What**: Link ephemeral DIDs to public DIDs
- **Why**: Upgrade offline work to trusted identity
- **Schema**:
  ```json
  {
    "type": ["VerifiableCredential", "DIDLinkAssertion"],
    "issuer": "did:cheqd:alice",
    "credentialSubject": {
      "ephemeralDid": "did:peer:xyz",
      "linkedTo": "did:cheqd:alice",
      "validFrom": "2025-01-01",
      "validUntil": "2025-12-31",
      "context": "journaling-session-42"
    }
  }
  ```

#### 6.3 Local Signing & Browser Wallet (Component 9)
- **What**: User-agent signing without server trust
- **Why**: Privacy-conscious users can sign ERRs locally
- **Implementation**:
  - Browser wallet integration (MetaMask, Trinsic)
  - WebAuthn for signing keys
  - Client-side ERR assembly and signing
  - Deferred anchoring option

#### 6.4 did:web:vh and did:scid Support (Component 2)
- **What**: Private DID methods for non-public ERRs
- **Implementation**:
  - `did:web:vh` - DID documents served from vault URLs
  - `did:scid` - Self-certifying content-hash-based DIDs
- **Files to Create**:
  - `packages/ove-did/src/web-vh-resolver.ts`
  - `packages/ove-did/src/scid-generator.ts`

**Milestone**: Epic 6 delivers privacy-preserving ERR workflows with ephemeral identities and local signing.

---

## ERR Component Completion Matrix

| Component | Epic 1 | Epic 2 | Epic 3 | Epic 4 | Epic 5 | Epic 6 | Status |
|-----------|--------|--------|--------|--------|--------|--------|--------|
| **1. ERR Schema & C2PA Assertion** | Schema design | - | - | Register schema | Embed in C2PA | - | ⚠️ 20% |
| **2. Public/Private Manifests** | - | Status lists | - | DLR anchoring | Manifest write | did:web:vh, did:scid | ⚠️ 15% |
| **3. Evidence Packages & Disclosure** | Encryption | Access control | Payment gating | IPFS storage, ODRL | - | - | ⚠️ 10% |
| **4. Credential Status & Payments** | - | StatusList2021 | Verifier-pays | Fee splits | - | - | ⚠️ 0% |
| **5. Reliability Credentials** | PoU VC | Revocation | - | ERR VC, multi-issuer | - | - | ⚠️ 25% |
| **6. Journaling & Ephemeral DIDs** | - | - | - | - | - | did:peer, linking | ❌ 0% |
| **7. Validator Tools** | Basic verify | - | - | Flag registry, SDK | Manifest checks | - | ⚠️ 30% |
| **8. Schema-Driven Generation** | ✅ Rules | ✅ Done | - | Advanced rules | - | - | ✅ 100% |
| **9. Local Signing** | - | - | - | - | - | Wallet integration | ❌ 0% |
| **10. Developer APIs** | REST API | - | - | SDK, CLI | - | - | ⚠️ 40% |

**Overall ERR Completion**: ~24% (Epic 1 foundation complete)

---

## Detailed Feature Timeline

### Phase 1: Foundation (Epic 1) ✅ COMPLETE
**Delivered**:
- Basic risk flags (3 types)
- Trust scoring
- Evidence encryption
- C2PA reading
- Public/private flag scoping

**ERR Capability**: ~20% - Can generate simple reliability assessments

---

### Phase 2: Access Control (Epic 2) 
**Target Date**: Q1 2026  
**Features**:
- StatusList2021 for revocation
- Tenant isolation
- Basic access policies
- Logto authentication

**ERR Capability**: ~35% - Can revoke ERRs and control evidence access

---

### Phase 3: Monetization (Epic 3)
**Target Date**: Q2 2026  
**Features**:
- X.402 payment gating
- Verifier-pays implementation
- Cheqd token integration
- Revenue splits (creator 80%, platform 20%)

**ERR Capability**: ~50% - Can monetize verification and evidence access

---

### Phase 4: Full ERR (Epic 4)
**Target Date**: Q3 2026  
**Features**:
- Flag DID registry with 50+ standard flags
- External evidence packages (IPFS)
- ODRL policy engine
- Formal ERR VC schema
- Multi-issuer support
- Advanced rule engine (10+ rule types)
- Validator SDK and CLI
- Verification portal v2

**ERR Capability**: ~80% - Production ERR with all core features

---

### Phase 5: Self-Contained ERRs (Epic 5)
**Target Date**: Q4 2026  
**Features**:
- ERR embedded in C2PA manifests
- `org.openverifiable.er` assertion type
- TEE/HSM for signing
- Manifest versioning

**ERR Capability**: ~90% - ERRs can travel with content

---

### Phase 6: Privacy & Journaling (Epic 6)
**Target Date**: Q1 2027  
**Features**:
- did:peer support
- Offline journaling mode
- Browser wallet integration
- Ephemeral DID linking
- did:web:vh and did:scid

**ERR Capability**: 100% - Full ERR vision with privacy features

---

## Current ERR Capabilities (Post-Epic 1)

### What You Can Do Today:
1. ✅ Upload content and receive risk flags
2. ✅ Flags include: `c2pa_missing`, `device_unverified`, `duplicate_detected`
3. ✅ Trust points assigned based on quality signals
4. ✅ Flags stored in TrustRecord with public/private scoping
5. ✅ Verify content via `/verify/:hash` and see flags
6. ✅ EXIF and pHash encrypted in TrustRecord

### What You CANNOT Do Yet:
1. ❌ Embed ERR in C2PA manifest (reading only, not writing)
2. ❌ Resolve flag DIDs to get human-readable descriptions
3. ❌ Attach external evidence packages
4. ❌ Gate evidence access with payment
5. ❌ Revoke or update ERRs via status lists
6. ❌ Issue ERRs from multiple parties
7. ❌ Use ephemeral DIDs for offline work
8. ❌ Verify manifest state (superseded, contested)

---

## Technical Debt & Design Decisions

### Decision 1: Incremental ERR vs Big Bang
**Chosen**: Incremental (Option B)  
**Rationale**: 
- Each epic builds on previous
- Can ship value earlier (basic flags → full ERR)
- Reduces complexity per epic
- Allows learning and iteration

### Decision 2: Flag Representation
**Epic 1**: Simple `flagId` strings  
**Epic 4**: Full DID-based flags with registry  
**Migration Path**: Maintain backward compatibility - old flags map to new DIDs

### Decision 3: Evidence Storage
**Epic 1**: Encrypted in TrustRecord (small data)  
**Epic 4**: External packages (IPFS for large evidence)  
**Both Supported**: Small evidence inline, large evidence external

### Decision 4: Monetization Timing
**Epic 1-2**: Free verification  
**Epic 3+**: Payment-gated evidence access  
**Transition**: Existing free content remains free, new content opt-in to paid

---

## Implementation Priorities

### High Priority (Epic 2-3):
1. StatusList2021 revocation
2. Basic access control
3. Payment gating infrastructure

### Medium Priority (Epic 4):
4. Flag DID registry
5. Evidence packages
6. Formal ERR VC
7. Multi-issuer support

### Lower Priority (Epic 5-6):
8. C2PA writing
9. Ephemeral DIDs
10. Browser wallet integration

---

## Success Metrics by Epic

| Epic | ERR Metric | Target |
|------|------------|--------|
| Epic 1 | Basic flags working | 3 flag types ✅ |
| Epic 2 | Revocation functional | 95% uptime ⏳ |
| Epic 3 | Payment conversions | 10% of verifications paid ⏳ |
| Epic 4 | Flag coverage | 50+ standard flags ⏳ |
| Epic 4 | Third-party issuers | 5 partners issuing ERRs ⏳ |
| Epic 5 | C2PA embedded ERRs | 80% of content has ERR ⏳ |
| Epic 6 | Offline usage | 20% of uploads use journaling ⏳ |

---

## Developer Guide: Adding ERR Features

### Epic 2 (Access Control)
```typescript
// Add status list support
import { StatusListManager } from '@ove/status';

const statusMgr = new StatusListManager();
await statusMgr.revokeCredential(errVcId);
```

### Epic 3 (Payment)
```typescript
// Add payment requirement
const evidence = {
  hash: 'sha256:...',
  accessPolicy: {
    type: 'payment',
    amount: 5,
    currency: 'CHEQ'
  }
};
```

### Epic 4 (Flag Registry)
```typescript
// Resolve flag for display
const flagDef = await flagRegistry.resolve('flag:ove:c2pa_missing');
// { name: "C2PA Missing", description: "...", severity: "warning" }
```

### Epic 5 (C2PA Writing)
```typescript
// Embed ERR in manifest
const manifest = await c2paWriter.create(content);
await manifest.addAssertion('org.openverifiable.er', errData);
await manifest.sign(issuerKey);
```

### Epic 6 (Offline)
```typescript
// Offline ERR issuance
const peerDid = await createPeerDid();
const err = await errBuilder.buildOffline(content, peerDid);
// Later: link to public DID
await linkEphemeralDid(peerDid, publicDid);
```

---

## Open Questions & Future Work

### Q1: Should ERR be separate from PoU?
**Current**: PoU VC contains trust points but no formal ERR  
**Future**: ERR as separate credential type, PoU references it  
**Decision**: Defer to Epic 4 based on usage patterns

### Q2: How to handle competing ERRs?
**Scenario**: Multiple issuers assess same content differently  
**Solution**: Display all ERRs, let verifier choose trusted issuers  
**Implementation**: Epic 4 multi-issuer support

### Q3: Flag governance - who can create new flags?
**Epic 4**: OpenVerifiable maintains core registry  
**Epic 7+**: Decentralized - anyone can create flag DIDs  
**Challenge**: Prevent flag spam, establish curation

---

## Alignment with Business Model

### Revenue Streams from ERR:

#### Epic 1-2: Infrastructure Revenue
- SaaS fees for hosted OVE instances
- Storage fees for encrypted evidence
- API usage tiers

#### Epic 3: Transaction Revenue
- Verifier-pays fees (20% platform cut)
- Payment processing
- Premium verification tiers

#### Epic 4: Network Revenue
- Flag registry hosting
- Third-party issuer licensing
- Enterprise reliability analytics

#### Epic 5-6: Advanced Services
- C2PA signing as a service
- TEE/HSM key management fees
- Offline toolkit licensing
- Journalism/research tool subscriptions

**Total Addressable Market**: ERR enables OriginVault to serve:
- News organizations ($10K-100K/year)
- Fact-checking platforms ($5K-50K/year)
- AI training companies ($50K-500K/year for verified datasets)
- Legal/forensic firms ($20K-200K/year)

---

## Conclusion

ERR is a **multi-epic, multi-year feature** that transforms the Open Verifiable Engine from basic content authentication (Epic 1) into a comprehensive trust infrastructure (Epic 6+).

**Current Status**: 
- ✅ Epic 1 complete - Foundation in place (24% of full ERR)
- ⏳ Epic 2-6 - Incremental ERR capabilities

**Next Steps**:
1. Complete Epic 2 (access control, status lists) → 35% ERR
2. Begin Epic 3 (payment gating) → 50% ERR
3. Plan Epic 4 (full ERR v1.0) → 80% ERR

**The modular approach ensures each epic delivers value independently while building toward the complete ERR vision.**

---

**Document Version**: 1.0  
**Last Updated**: 2025-11-22  
**Next Review**: After Epic 2 completion  
**See Also**: FLAG_REGISTRY_DESIGN.md, EPIC_4_ERR_SPEC.md (TBD)
```

---

## FLAG_REGISTRY_DESIGN.md

Create this file at `/home/luke-nispel/apps/OpenVerifiable/open-verifiable-engine/FLAG_REGISTRY_DESIGN.md`:

```markdown
# Flag DID Registry - Design Specification

**Epic**: 4 (Enhanced Risk Engine)  
**Component**: ERR Component 7 (Validator Tools)  
**Status**: Design Phase  
**Version**: 1.0  

---

## Overview

The Flag DID Registry is a decentralized, DID-based system for defining and resolving content reliability flags. Each flag is identified by a DID, allowing global discoverability, versioning, and multi-language support.

**Goals**:
1. **Decentralization**: Flags are DIDs, not centralized IDs
2. **Extensibility**: Anyone can create new flags
3. **Localization**: Multi-language descriptions
4. **Versioning**: Flags can evolve without breaking existing ERRs
5. **Discoverability**: Verifiers can resolve flags they've never seen

---

## Architecture

### Flag DID Structure

#### Option A: Individual Flag DIDs (Recommended)
Each flag is a unique DID with its own DID Document:

```
did:cheqd:testnet:ov-flags:c2pa-missing
did:cheqd:testnet:ov-flags:metadata-removed
did:cheqd:testnet:ov-flags:duplicate-detected
```

**DID Document Example**:
```json
{
  "@context": ["https://www.w3.org/ns/did/v1"],
  "id": "did:cheqd:testnet:ov-flags:c2pa-missing",
  "controller": "did:cheqd:testnet:openverifiable",
  "service": [{
    "id": "#definition",
    "type": "FlagDefinition",
    "serviceEndpoint": {
      "name": {
        "en": "C2PA Manifest Missing",
        "es": "Manifiesto C2PA Falta",
        "fr": "Manifeste C2PA Manquant",
        "de": "C2PA-Manifest Fehlt"
      },
      "description": {
        "en": "No C2PA manifest was detected in the content file. This may indicate the content has not been digitally signed by its creator or that the manifest was stripped.",
        "es": "No se detectó ningún manifiesto C2PA en el archivo. Esto puede indicar que el contenido no ha sido firmado digitalmente o que el manifiesto fue eliminado."
      },
      "severity": "warning",
      "category": "provenance",
      "scope": "public",
      "detectionMethod": "automated",
      "version": "1.0",
      "icon": "https://openverifiable.org/flags/icons/c2pa-missing.svg",
      "relatedFlags": [
        "did:cheqd:testnet:ov-flags:signature-invalid",
        "did:cheqd:testnet:ov-flags:manifest-tampered"
      ],
      "remediation": {
        "en": "To add provenance, sign the content using a C2PA-compliant tool.",
        "es": "Para agregar procedencia, firme el contenido usando una herramienta compatible con C2PA."
      }
    }
  }]
}
```

**Advantages**:
- Each flag is independently versionable
- Can be owned/controlled by different entities
- Granular access control per flag

**Disadvantages**:
- More DIDs to manage
- Higher cost (each DID registration costs gas)

#### Option B: Single Registry DID with Resources
One master DID with all flags as DID-Linked Resources:

```
did:cheqd:testnet:openverifiable-flag-registry
  /resources/c2pa-missing (v1.0)
  /resources/metadata-removed (v1.0)
  /resources/duplicate-detected (v1.0)
```

**Advantages**:
- Easier to manage (one DID)
- Lower cost
- Simpler resolution

**Disadvantages**:
- Centralized control
- All flags version together
- Less extensible for third parties

**Recommendation**: **Start with Option B, migrate to Option A in Epic 7+** when decentralization is critical.

---

## Flag Taxonomy (50+ Flags)

### Category 1: Provenance (15 flags)

| Flag DID | Name | Severity | Description |
|----------|------|----------|-------------|
| `flag:ove:c2pa-missing` | C2PA Missing | warning | No C2PA manifest detected |
| `flag:ove:c2pa-valid` | C2PA Valid | pass | Valid C2PA manifest with trusted signature |
| `flag:ove:c2pa-invalid` | C2PA Invalid | critical | C2PA manifest signature verification failed |
| `flag:ove:c2pa-tampered` | Manifest Tampered | critical | C2PA manifest modified after signing |
| `flag:ove:signature-expired` | Signature Expired | warning | Signing certificate has expired |
| `flag:ove:untrusted-signer` | Untrusted Signer | warning | Signer not in trusted certificate list |
| `flag:ove:chain-incomplete` | Custody Chain Incomplete | warning | Missing provenance steps in history |
| `flag:ove:multiple-edits` | Multiple Edits | info | Content has been edited multiple times |
| `flag:ove:source-verified` | Source Verified | pass | Original source confirmed |
| `flag:ove:source-unknown` | Source Unknown | warning | Cannot verify original source |
| `flag:ove:trusted-origin` | Trusted Origin | pass | Content from known trusted source |
| `flag:ove:camera-verified` | Camera Verified | pass | Camera serial/model verified |
| `flag:ove:device-mismatch` | Device Mismatch | critical | Claimed device doesn't match evidence |
| `flag:ove:timestamp-valid` | Timestamp Valid | pass | Creation timestamp is consistent |
| `flag:ove:timestamp-suspicious` | Suspicious Timestamp | warning | Timestamp inconsistent with other evidence |

### Category 2: Metadata Integrity (12 flags)

| Flag DID | Name | Severity | Description |
|----------|------|----------|-------------|
| `flag:ove:exif-present` | EXIF Present | pass | Complete EXIF metadata available |
| `flag:ove:exif-stripped` | EXIF Stripped | warning | EXIF metadata was removed |
| `flag:ove:exif-modified` | EXIF Modified | warning | EXIF shows signs of modification |
| `flag:ove:gps-present` | GPS Present | info | GPS coordinates embedded |
| `flag:ove:gps-removed` | GPS Removed | info | GPS data was removed |
| `flag:ove:metadata-complete` | Metadata Complete | pass | All expected metadata present |
| `flag:ove:metadata-minimal` | Minimal Metadata | info | Only basic metadata available |
| `flag:ove:copyright-info` | Copyright Info Present | info | Copyright/rights metadata included |
| `flag:ove:camera-model` | Camera Model Identified | info | Camera make/model in metadata |
| `flag:ove:software-tag` | Software Tag Detected | info | Editing software identified in metadata |
| `flag:ove:metadata-encrypted` | Metadata Encrypted | info | Sensitive metadata encrypted |
| `flag:ove:metadata-hash-verified` | Metadata Hash Verified | pass | Metadata hash matches expected |

### Category 3: Editing & Manipulation (15 flags)

| Flag DID | Name | Severity | Description |
|----------|------|----------|-------------|
| `flag:ove:unedited` | Unedited | pass | No editing detected |
| `flag:ove:minor-edit` | Minor Edit | info | Minimal editing (crop, rotate) |
| `flag:ove:major-edit` | Major Edit | warning | Significant editing detected |
| `flag:ove:photoshop-used` | Photoshop Detected | info | Adobe Photoshop in edit history |
| `flag:ove:filter-applied` | Filter Applied | info | Color/style filter detected |
| `flag:ove:crop-detected` | Cropped | info | Image was cropped |
| `flag:ove:resize-detected` | Resized | info | Resolution changed |
| `flag:ove:composite-image` | Composite/Collage | warning | Multiple images combined |
| `flag:ove:object-removed` | Object Removal Detected | warning | Content-aware fill or similar used |
| `flag:ove:face-modified` | Face Modified | critical | Facial features altered |
| `flag:ove:text-overlay` | Text Overlay Added | info | Text added to image |
| `flag:ove:watermark-added` | Watermark Added | info | Watermark detected |
| `flag:ove:watermark-removed` | Watermark Removed | warning | Watermark removal detected |
| `flag:ove:format-conversion` | Format Converted | info | File format changed from original |
| `flag:ove:compression-modified` | Recompressed | info | Compression settings changed |

### Category 4: Identity & Authentication (8 flags)

| Flag DID | Name | Severity | Description |
|----------|------|----------|-------------|
| `flag:ove:device-verified` | Device Verified | pass | Device attestation verified |
| `flag:ove:device-unverified` | Device Unverified | info | No device attestation |
| `flag:ove:creator-verified` | Creator Verified | pass | Creator identity verified via VC |
| `flag:ove:creator-anonymous` | Anonymous Creator | info | Creator identity unknown |
| `flag:ove:organization-verified` | Organization Verified | pass | Organization credentials verified |
| `flag:ove:kyc-verified` | KYC Verified | pass | Creator passed KYC verification |
| `flag:ove:biometric-linked` | Biometric Linked | pass | Linked to biometric credential |
| `flag:ove:session-verified` | Session Verified | pass | Upload session authenticated |

### Category 5: Duplicates & Similarity (6 flags)

| Flag DID | Name | Severity | Description |
|----------|------|----------|-------------|
| `flag:ove:exact-duplicate` | Exact Duplicate | warning | Identical file uploaded before |
| `flag:ove:near-duplicate` | Near Duplicate | warning | Visually similar file exists |
| `flag:ove:variation-of` | Variation Of | info | Minor variation of existing content |
| `flag:ove:reverse-match` | Reverse Search Match | info | Found in reverse image search |
| `flag:ove:stock-image` | Known Stock Image | info | Matches stock photo database |
| `flag:ove:previously-published` | Previously Published | info | Content published elsewhere before |

### Category 6: AI & Synthetic Media (8 flags)

| Flag DID | Name | Severity | Description |
|----------|------|----------|-------------|
| `flag:ove:ai-generated` | AI Generated | warning | Content appears AI-generated |
| `flag:ove:ai-edited` | AI Edited | info | AI tools used in editing |
| `flag:ove:deepfake-suspected` | Deepfake Suspected | critical | Face swap or voice clone detected |
| `flag:ove:synthetic-media` | Synthetic Media | warning | Fully synthetic content |
| `flag:ove:gan-artifacts` | GAN Artifacts | warning | GAN generation artifacts present |
| `flag:ove:ai-disclosed` | AI Usage Disclosed | pass | Creator disclosed AI usage in C2PA |
| `flag:ove:training-opt-out` | Training Opt-Out | info | Do-not-train flag present |
| `flag:ove:model-identified` | AI Model Identified | info | Specific AI model detected |

---

## Flag Resolution Protocol

### Resolution Flow

```
1. Verifier encounters flag: "did:cheqd:testnet:ov-flags:c2pa-missing"
2. Check local cache for flag definition
3. If not cached, resolve via DID:
   - Query Cheqd resolver: GET https://resolver.cheqd.net/1.0/identifiers/{did}
   - Or query registry service: GET https://api.openverifiable.org/flags/{flagId}
4. Extract definition from DID Document or resource
5. Cache for 24 hours (TTL configurable)
6. Display to user in their preferred language
```

### API Endpoints

#### Registry Service (Epic 4)

```typescript
// Get flag definition
GET /api/flags/:flagDid
Response: {
  did: "flag:ove:c2pa-missing",
  name: { en: "C2PA Missing", es: "..." },
  description: { en: "...", es: "..." },
  severity: "warning",
  category: "provenance",
  version: "1.0",
  deprecated: false,
  replacedBy: null
}

// List all flags
GET /api/flags?category=provenance&severity=warning
Response: {
  flags: [ {...}, {...} ],
  total: 15,
  page: 1
}

// Search flags
GET /api/flags/search?q=metadata&lang=en
Response: {
  results: [ {...}, {...} ],
  total: 8
}
```

### Resolution Library

```typescript
// packages/ove-flags/src/flag-resolver.ts

export class FlagResolver {
  private cache = new Map<string, FlagDefinition>();
  private cacheTTL = 24 * 60 * 60 * 1000; // 24 hours

  async resolve(flagDid: string, lang = 'en'): Promise<FlagDefinition> {
    // Check cache
    const cached = this.cache.get(flagDid);
    if (cached && cached.cachedAt > Date.now() - this.cacheTTL) {
      return this.localize(cached, lang);
    }

    // Resolve via DID
    let definition: FlagDefinition;
    
    if (flagDid.startsWith('did:cheqd:')) {
      definition = await this.resolveCheqd(flagDid);
    } else if (flagDid.startsWith('flag:ove:')) {
      definition = await this.resolveRegistry(flagDid);
    } else {
      throw new Error(`Unsupported flag DID method: ${flagDid}`);
    }

    // Cache
    this.cache.set(flagDid, { ...definition, cachedAt: Date.now() });
    
    return this.localize(definition, lang);
  }

  private async resolveCheqd(did: string): Promise<FlagDefinition> {
    const response = await fetch(
      `https://resolver.cheqd.net/1.0/identifiers/${did}`
    );
    const didDoc = await response.json();
    
    // Extract definition from service endpoint
    const flagService = didDoc.didDocument.service.find(
      (s: any) => s.type === 'FlagDefinition'
    );
    
    return flagService.serviceEndpoint;
  }

  private async resolveRegistry(flagId: string): Promise<FlagDefinition> {
    // Extract short name from flag:ove:c2pa-missing
    const shortName = flagId.split(':').pop();
    
    const response = await fetch(
      `https://api.openverifiable.org/flags/${shortName}`
    );
    
    return response.json();
  }

  private localize(def: FlagDefinition, lang: string): FlagDefinition {
    return {
      ...def,
      name: def.name[lang] || def.name.en,
      description: def.description[lang] || def.description.en
    };
  }
}
```

---

## Flag Schema

### Core Schema

```typescript
interface FlagDefinition {
  did: string;
  shortName: string; // e.g., "c2pa-missing"
  name: LocalizedString;
  description: LocalizedString;
  severity: 'pass' | 'info' | 'warning' | 'critical';
  category: 'provenance' | 'integrity' | 'identity' | 'graph' | 'ai';
  scope: 'public' | 'private';
  detectionMethod: 'automated' | 'manual' | 'hybrid';
  version: string; // Semantic versioning
  deprecated: boolean;
  replacedBy?: string; // DID of replacement flag
  icon?: string; // SVG data URI or URL
  relatedFlags?: string[]; // DIDs of related flags
  remediation?: LocalizedString; // How to fix the issue
  evidenceRequired?: boolean; // Does this flag need evidence attachment?
  trustImpact?: number; // Impact on trust score (-10 to +10)
}

interface LocalizedString {
  en: string;
  es?: string;
  fr?: string;
  de?: string;
  [key: string]: string | undefined;
}
```

### Extended Schema (Epic 5+)

```typescript
interface AdvancedFlagDefinition extends FlagDefinition {
  // Machine-readable evaluation logic
  evaluationCriteria?: {
    type: 'boolean' | 'threshold' | 'pattern';
    condition: string; // JSON Logic or similar
  };
  
  // Evidence requirements
  evidenceSchema?: string; // DID of required evidence schema
  
  // Automated remediation
  autoRemediation?: {
    available: boolean;
    service: string; // DID of remediation service
    cost?: number;
  };
  
  // Regulatory mapping
  complianceMapping?: {
    regulation: string; // e.g., "EU DSA"
    requirement: string; // Which article/section
    satisfies: boolean; // Does presence/absence satisfy requirement
  };
}
```

---

## Registry Operations

### Populating the Registry (Epic 4)

**Script**: `tools/flag-registry/populate-flags.ts`

```typescript
import { CheqdStudioClient } from '@ove/studio-client';

const studio = new CheqdStudioClient({ 
  baseUrl: 'http://localhost:3003' 
});

// Create registry DID
const registryDid = await studio.createDid('testnet');

// Upload flag definitions
const flags = [
  {
    shortName: 'c2pa-missing',
    name: { en: 'C2PA Missing', es: 'C2PA Falta' },
    description: { en: '...', es: '...' },
    severity: 'warning',
    category: 'provenance'
  },
  // ... 49 more flags
];

for (const flag of flags) {
  await studio.createResource({
    did: registryDid,
    name: flag.shortName,
    data: flag,
    resourceType: 'FlagDefinition',
    network: 'testnet'
  });
}

console.log(`Created ${flags.length} flags under ${registryDid}`);
```

### Updating Flags (Versioning)

```typescript
// Deprecate old flag
await studio.createResource({
  did: registryDid,
  name: 'c2pa-missing-v2',
  data: {
    ...updatedDefinition,
    version: '2.0',
    replaces: 'flag:ove:c2pa-missing'
  }
});

// Mark old flag as deprecated
await studio.updateResource({
  did: registryDid,
  resourceName: 'c2pa-missing',
  data: {
    ...oldDefinition,
    deprecated: true,
    replacedBy: 'flag:ove:c2pa-missing-v2'
  }
});
```

---

## Integration with ERR System

### Flag Usage in ERR Credential

```json
{
  "@context": ["https://www.w3.org/2018/credentials/v1"],
  "type": ["VerifiableCredential", "EvidenceReliabilityReportCredential"],
  "credentialSubject": {
    "contentHash": "sha256:abc...",
    "flags": [
      {
        "flagDid": "did:cheqd:testnet:ov-flags:c2pa-missing",
        "value": true,
        "detectedAt": "2025-11-22T12:00:00Z",
        "confidence": 1.0,
        "evidence": null
      },
      {
        "flagDid": "did:cheqd:testnet:ov-flags:duplicate-detected",
        "value": true,
        "detectedAt": "2025-11-22T12:00:00Z",
        "confidence": 0.95,
        "evidence": {
          "similarContentHash": "sha256:def...",
          "hammingDistance": 5
        }
      }
    ]
  }
}
```

### UI Display

```typescript
// Verification Portal (Epic 4)
const err = await fetchERR(contentHash);

for (const flag of err.flags) {
  const def = await flagResolver.resolve(flag.flagDid, userLang);
  
  displayFlag({
    icon: def.icon,
    name: def.name,
    description: def.description,
    severity: def.severity,
    remediation: def.remediation
  });
}
```

**Output**:
```
⚠️ C2PA Missing
   No C2PA manifest was detected in the content file.
   → To add provenance, sign the content using a C2PA-compliant tool.

⚠️ Duplicate Detected  
   Found 1 similar upload with 95% confidence.
   → This content may have been uploaded previously.
```

---

## Governance & Curation

### Flag Lifecycle

1. **Proposal**: Community or OV team proposes new flag
2. **Review**: Technical review for clarity and uniqueness
3. **Schema**: Flag definition created
4. **DID Registration**: Flag DID created on Cheqd
5. **Publication**: Added to registry
6. **Adoption**: Rule engine updated to detect flag
7. **Maintenance**: Translations added, deprecation if needed

### Flag Ownership

**Core Flags** (Epic 4):
- Owned by `did:cheqd:testnet:openverifiable`
- Maintained by OV team
- ~50 flags covering common cases

**Community Flags** (Epic 7+):
- Anyone can create flag DIDs
- Must follow schema
- Can be discovered but not auto-trusted
- Curation via community voting or OV verification

### Quality Standards

Flags must be:
1. **Objective**: Machine-verifiable (no subjective judgments)
2. **Actionable**: User can understand and potentially remediate
3. **Localized**: At minimum English, preferably 4+ languages
4. **Versioned**: Clear version history
5. **Tested**: Automated tests for detection logic

---

## Technical Implementation

### Database Schema (Epic 4)

```sql
-- Flag cache table
CREATE TABLE flag_definitions (
  did TEXT PRIMARY KEY,
  short_name TEXT UNIQUE NOT NULL,
  definition JSONB NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  version TEXT NOT NULL,
  deprecated BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  last_synced_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_flags_category ON flag_definitions(category);
CREATE INDEX idx_flags_severity ON flag_definitions(severity);
CREATE INDEX idx_flags_deprecated ON flag_definitions(deprecated);

-- Flag usage tracking (analytics)
CREATE TABLE flag_detections (
  id UUID PRIMARY KEY,
  flag_did TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  detected_at TIMESTAMP DEFAULT NOW(),
  confidence FLOAT,
  FOREIGN KEY (flag_did) REFERENCES flag_definitions(did)
);
```

### Sync Service

```typescript
// packages/ove-flags/src/sync-service.ts

export class FlagSyncService {
  async syncFromCheqd(): Promise<void> {
    const registryDid = 'did:cheqd:testnet:ov-flag-registry';
    
    // Fetch all resources
    const resources = await cheqd.getResources(registryDid);
    
    for (const resource of resources) {
      if (resource.type === 'FlagDefinition') {
        await db.upsertFlag({
          did: `${registryDid}/resources/${resource.id}`,
          shortName: resource.name,
          definition: resource.data,
          ...
        });
      }
    }
    
    console.log(`Synced ${resources.length} flags from Cheqd`);
  }
  
  // Run daily
  scheduleSync() {
    setInterval(() => this.syncFromCheqd(), 24 * 60 * 60 * 1000);
  }
}
```

---

## Migration from Current Flags

### Epic 1 → Epic 4 Migration

**Current** (Simple strings):
```typescript
{
  flagId: 'c2pa_missing',
  severity: 'warning',
  category: 'provenance'
}
```

**Epic 4** (DID-based):
```typescript
{
  flagDid: 'did:cheqd:testnet:ov-flags:c2pa-missing',
  value: true,
  detectedAt: '2025-11-22T...'
}
```

**Backward Compatibility**:
```typescript
// Map old flags to new DIDs
const LEGACY_FLAG_MAP = {
  'c2pa_missing': 'did:cheqd:testnet:ov-flags:c2pa-missing',
  'device_unverified': 'did:cheqd:testnet:ov-flags:device-unverified',
  'duplicate_detected': 'did:cheqd:testnet:ov-flags:duplicate-detected'
};

function migrateLegacyFlag(oldFlag: LegacyFlag): NewFlag {
  return {
    flagDid: LEGACY_FLAG_MAP[oldFlag.flagId],
    value: true,
    detectedAt: new Date().toISOString(),
    confidence: 1.0,
    legacy: true
  };
}
```

---

## Performance Considerations

### Caching Strategy

```typescript
// Multi-tier cache
L1: In-memory (LRU, 100 flags, 1 hour TTL)
L2: Redis (10,000 flags, 24 hour TTL)  
L3: Postgres (all flags, sync from Cheqd daily)
L4: Cheqd ledger (source of truth)
```

### Resolution Optimization

- **Batch Resolution**: Resolve multiple flags in one call
- **Prefetch**: Load common flags on app startup
- **CDN**: Serve flag icons and translations from CDN
- **Fallback**: If Cheqd unavailable, use cached definitions

### Scalability

**Epic 4 Target**: 50 flags, 10K resolutions/day  
**Epic 7 Target**: 500 flags, 1M resolutions/day  
**Infrastructure**: Flag CDN, read replicas, caching layer

---

## Security & Trust

### Flag Tampering Protection

1. **Immutability**: Flag DIDs on Cheqd are cryptographically secured
2. **Signature Verification**: Each flag definition signed by controller
3. **Hash Verification**: ERRs include expected flag definition hashes
4. **Version Pinning**: ERRs can pin to specific flag versions

### Malicious Flags

**Risk**: Bad actor creates misleading flag DIDs  
**Mitigation**:
- Curated registry (only OV-verified flags in official list)
- Community reporting for malicious flags
- Verifiers can configure trusted flag sources
- UI shows flag issuer/controller

---

## Open Source & Standards

### Standardization Path

**Epic 4**: OpenVerifiable-specific flags  
**Epic 7**: Propose to C2PA working group  
**Epic 10**: W3C standard for flag DIDs  

### Open Source Components

- Flag schema (MIT License)
- Resolution library (MIT)
- UI components for flag display (MIT)
- Registry population scripts (Apache 2.0)

### Community Contribution

- **Flag Proposals**: Via GitHub issues/PRs
- **Translations**: Crowdsourced via Crowdin
- **Icons**: Community design contributions
- **Detection Rules**: Open source rule contributions

---

## Milestones & Deliverables

### Milestone 1: Registry Infrastructure (Epic 4, Month 1)
- [ ] Flag schema finalized
- [ ] Registry DID created on Cheqd testnet
- [ ] 50 core flags defined and registered
- [ ] Resolution service deployed

### Milestone 2: Integration (Epic 4, Month 2)
- [ ] FlagResolver integrated into verification flow
- [ ] UI displays resolved flag names/descriptions
- [ ] Multi-language support (EN, ES, FR, DE)
- [ ] Caching layer operational

### Milestone 3: Advanced Features (Epic 4, Month 3)
- [ ] Community flag submission process
- [ ] Flag analytics dashboard
- [ ] Deprecation/versioning system
- [ ] Performance optimization (CDN, caching)

### Milestone 4: Production (Epic 4, Month 4)
- [ ] Mainnet registry deployed
- [ ] 100+ flags available
- [ ] SDK published to npm
- [ ] Documentation complete

---

## Cost Analysis

### Cheqd Costs (Testnet → Mainnet)

**Per Flag Registration**:
- DID creation: ~0.1 CHEQ (~$0.01)
- Resource creation: ~0.05 CHEQ (~$0.005)
- **Total per flag**: ~$0.015

**50 Flags**: ~$0.75  
**500 Flags**: ~$7.50

**Monthly Updates** (deprecations, translations):
- ~10 updates/month
- ~$0.15/month

**Conclusion**: Very affordable for registry maintenance.

---

## Testing Strategy

### Unit Tests
```typescript
describe('FlagResolver', () => {
  it('resolves flag from Cheqd', async () => {
    const def = await resolver.resolve('did:cheqd:...:c2pa-missing');
    expect(def.name.en).toBe('C2PA Missing');
    expect(def.severity).toBe('warning');
  });

  it('caches resolved flags', async () => {
    await resolver.resolve('flag:ove:test');
    const cached = resolver.getFromCache('flag:ove:test');
    expect(cached).toBeDefined();
  });

  it('localizes to user language', async () => {
    const def = await resolver.resolve('flag:ove:test', 'es');
    expect(def.name).toContain('español');
  });
});
```

### Integration Tests
```typescript
it('displays flags in verification UI', async () => {
  const err = await generateERR(content);
  expect(err.flags).toContainEqual(
    expect.objectContaining({ flagDid: 'flag:ove:c2pa-missing' })
  );
  
  // Verify UI can resolve and display
  const resolved = await Promise.all(
    err.flags.map(f => resolver.resolve(f.flagDid))
  );
  
  expect(resolved[0].name).toBeDefined();
});
```

---

## Future Enhancements (Post-Epic 6)

### Dynamic Flags
- Flags generated by AI analysis (with provenance)
- Community-voted flags
- Context-specific flags (per industry)

### Flag Relationships
- Flag dependency graphs (if A then likely B)
- Contradiction detection (mutually exclusive flags)
- Hierarchical flags (parent/child relationships)

### Automated Remediation
- Service endpoints that fix flagged issues
- Pay-to-remediate flows
- Automated re-verification after fix

---

**Document Version**: 1.0  
**Last Updated**: 2025-11-22  
**Owner**: OpenVerifiable Foundation  
**Next Review**: Epic 4 kickoff  
**Related**: ERR_ROADMAP.md, EPIC_4_ERR_SPEC.md (TBD)



