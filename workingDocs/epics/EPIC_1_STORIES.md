# EPIC 1: PUT Core (Public Utility Tool)

**Goal**: Enable creators to verify content, generate PoU credentials, and anchor provenance.

**Status**: ✅ Complete (v1)

**Dependencies**: EPIC 0

---

## 📝 Summary

This epic covers the core upload → proof-of-upload → trustRecord → verification flow. All 7 story groups (1.1-7.3) are implemented.

---

## 1. Upload + Ingestion

### Story 1.1 — User can upload a file into the PUT

**As a** creator  
**I want** to drag & drop or browse for a content file  
**So that** OriginVault can process it

**Acceptance Criteria**:
- Supports images & videos (common formats)
- POST /upload accepts multipart form-data
- Enforces file size limits (configurable)
- Stores raw file in MinIO under `/uploads/{hash}/original`

**Code Location**: `apps/server-cloud/src/routes/upload.ts`

---

### Story 1.2 — System extracts the file's SHA-256 hash

**As a** system  
**I need** to compute a deterministic hash  
**So that** the asset has a stable identifier

**Acceptance Criteria**:
- SHA-256 generated after upload
- Stored in DB: `uploads.sha256`
- Returned to the client immediately

**Code Location**: `packages/ove-engine-core/src/hashing.ts`

---

### Story 1.3 — System computes a perceptual hash (pHash)

**As a** system  
**I want** to compute a perceptual hash  
**So that** I can detect near-duplicates

**Acceptance Criteria**:
- Uses robust pHash library
- Comparison threshold configurable
- Stored in trustRecord

**Code Location**: `packages/ove-engine-core/src/hashing.ts`

---

### Story 1.4 — System extracts EXIF metadata

**As a** system  
**I need** to inspect metadata  
**So that** OV can generate risk flags + provenance signals

**Acceptance Criteria**:
- Extracts EXIF GPS, timestamp, device model
- Stores in trustRecord (encrypted)

**Code Location**: `packages/ove-engine-core/src/metadata/exif-extractor.ts`

---

## 2. C2PA Detection + Parsing

### Story 2.1 — System detects whether the uploaded file contains a C2PA manifest

**As a** creator  
**I want** to know if my file has existing provenance  
**So that** I can understand its authenticity

**Acceptance Criteria**:
- Uses c2pa-rs or c2pa-node
- If present → manifest summary returned
- If absent → flag "C2PA missing" added

**Code Location**: `packages/ove-c2pa/src/index.ts`

---

### Story 2.2 — System extracts C2PA manifest summary

**As a** system  
**I want** to parse signer + assertions  
**So that** the PoU VC and TrustRecord can reference it

**Acceptance Criteria**:
- Extracts signer CN / organization
- Extracts history, claims, licensing
- Do not expose full manifest publicly

**Code Location**: `packages/ove-c2pa/src/parser.ts`

---

## 3. Visual Risk Flags (ERR v1)

### Story 3.1 — System generates ERR flags for pixel, metadata, and environment

**As a** system  
**I want** to compute risk flags  
**So that** creators understand how to improve their trust

**Acceptance Criteria**:
- `c2pa_missing`
- `exif_timestamp_mismatch`
- `device_unverified`
- `duplicate_or_near_duplicate`
- `ai_generated_suspected` (stub)
- Flags categorized as `public` or `private`

**Code Location**: `packages/ove-risk/src/risk-analyzer.ts`

---

### Story 3.2 — Flags returned in the upload response

**As a** creator  
**I want** to immediately see issues  
**So that** I can take action

**Acceptance Criteria**:
- Flags included in POST /upload response
- Severity included
- UI displays badges

**Code Location**: `apps/server-cloud/src/routes/upload.ts`, `apps/put-web/src/components/RiskFlags.tsx`

---

## 4. Proof of Upload (VC Creation)

### Story 4.1 — System constructs an unsigned Proof-of-Upload VC

**As a** creator  
**I want** a machine-verifiable proof of custody  
**So that** I can prove I had the file first

**Acceptance Criteria**:
- Conforms to PoU schema in OVE
- Subject includes SHA-256, file size, mime
- Includes timestamp (server)
- Includes "identity: unknown" if VPC not present

**Code Location**: `packages/ove-vc/src/pou/builder.ts`

---

### Story 4.2 — System signs PoU VC using local cheqd-studio DID

**As a** system  
**I need** to issue the VC  
**So that** creators have a portable credential

**Acceptance Criteria**:
- POST to local cheqd-studio issuing endpoint
- Receives signed VC
- Stores VC with upload record

**Code Location**: `packages/ove-vc/src/pou/issuer.ts`

---

### Story 4.3 — Hashlink stored in DB for anchoring

**As a** system  
**I need** to reference the VC and trustRecord  
**So that** verification is deterministic

**Acceptance Criteria**:
- Compute multihash of VC
- Store in DB and trustRecord

**Code Location**: `packages/ove-engine-core/src/anchoring.ts`

---

## 5. Encrypted TrustRecord + Evidence Layer

### Story 5.1 — System constructs a private TrustRecord with sensitive data

**As a** system  
**I want** to store evidence privately  
**So that** creators control disclosure

**Includes**:
- EXIF dump
- pHash
- Risk flags (private)
- Device info (if any)
- C2PA full manifest

**Code Location**: `packages/ove-engine-core/src/trust-record/builder.ts`

---

### Story 5.2 — TrustRecord encrypted before storage

**As a** creator  
**I want** my private information secured  
**So that** only I can disclose it

**Acceptance Criteria**:
- AES-256 symmetric encryption
- Key derived from creator DID + server key
- Stored in MinIO as `trustrecord.enc`

**Code Location**: `packages/ove-engine-core/src/trust-record/encryption.ts`

---

### Story 5.3 — Public descriptor returned

**As a** verifier  
**I want** a non-sensitive descriptor  
**So that** I can confirm existence without seeing evidence

**Acceptance Criteria**:
- `mediaType`
- `digest`
- `size`
- `"encrypted: true"`

**Code Location**: `packages/ove-engine-core/src/trust-record/descriptor.ts`

---

## 6. Public Verification Page

### Story 6.1 — A public URL exists for every upload

`/verify/<sha256>`

**As a** viewer  
**I want** to check authenticity of an asset  
**So that** I can trust it

**Acceptance Criteria**:
- No login required
- No private data exposed

**Code Location**: `apps/server-cloud/src/routes/verify.ts`, `apps/put-web/src/pages/VerifyPage.tsx`

---

### Story 6.2 — Verification page shows public fields

**As a** viewer  
**I want** a high-level trust summary  
**So that** I can assess authenticity

**Acceptance Criteria**:
- PoU VC summary
- Risk flags (public only)
- C2PA summary (public fields only)
- Hashlink
- Timestamp
- (No owner identity unless disclosed)

**Code Location**: `apps/put-web/src/pages/VerifyPage.tsx`

---

### Story 6.3 — Verification API returns machine-readable result

`GET /api/verify/<sha256>`

**As a** platform  
**I want** JSON verification  
**So that** I can automate checks

**Acceptance Criteria**:
- PoU VC
- Flags
- Status list
- Descriptor

**Code Location**: `apps/server-cloud/src/routes/api/verify.ts`

---

## 7. PUT Minimal Frontend

### Story 7.1 — Upload UI

**As a** creator  
**I want** an intuitive upload interface  
**So that** I can easily submit files

**Acceptance Criteria**:
- Drag/drop support
- File preview
- Progress indicator
- Error handling

**Code Location**: `apps/put-web/src/components/UploadZone.tsx`

---

### Story 7.2 — Result screen

**As a** creator  
**I want** to see my upload results  
**So that** I know what happened

**Acceptance Criteria**:
- Risk flags displayed
- PoU available indicator
- "Add identity" call-to-action
- "Go to Vault" button

**Code Location**: `apps/put-web/src/pages/UploadResultPage.tsx`

---

### Story 7.3 — Verification page UI

**As a** viewer  
**I want** a clean verification interface  
**So that** I can trust the content

**Acceptance Criteria**:
- Clean, public-facing design
- Mobile-friendly
- Permalink support
- Shareable

**Code Location**: `apps/put-web/src/pages/VerifyPage.tsx`

---

## ✅ Implementation Status

All stories in EPIC 1 are complete. The PUT core functionality is operational and provides the foundation for all other epics.

**Next Steps**: Iteration on UX, additional file formats, performance optimization.







