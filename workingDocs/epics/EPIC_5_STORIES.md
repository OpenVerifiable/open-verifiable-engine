# EPIC 5: C2PA Signing (Write)

**Goal**: Move from reading C2PA manifests to **issuing** them, becoming a first-class C2PA actor.

## 🔍 Story Group A: Manifest Generation
**Target Package**: `packages/ove-c2pa`

### Story 5.1 — Manifest Builder Service
*   **As a system**, I want to construct a valid C2PA manifest JSON.
*   **Acceptance Criteria**:
    *   Include `stds.schema-org.CreativeWork`.
    *   Embed `org.openverifiable.assertion` with PoU data.
    *   Support CAWG Identity (`cawg.identity`) and Metadata (`cawg.metadata`) assertions.
    *   **Code Location**: `ManifestBuilderFactory` in `packages/ove-c2pa/src/builder.ts`.

### Story 5.2 — Asset Hash Linking
*   **As a system**, I want to cryptographically bind the manifest to the asset.
*   **Acceptance Criteria**:
    *   Compute SHA-256 of the image/video.
    *   Include as `hardBinding` in `c2pa.hash.data` assertion.
    *   **Support Manifest Extension**: If the asset already has a C2PA manifest, extend it by adding the source asset as a `parentOf` ingredient.
    *   **Code Location**: `AssetProcessor` in `packages/ove-c2pa/src/processor.ts`.

## 🔍 Story Group B: Local Signing (Minimal Workflow)
**Target Package**: `packages/ove-c2pa`

### Story 5.3 — TEE Key Generation (Deferred)
*   **Status**: Deferred. Initial implementation uses file-based certificates/keys.
*   **Code Location**: `SignerConfig` in `packages/ove-c2pa/src/signer.ts` accepts paths or buffers.

### Story 5.4 — Manifest Signing
*   **As a system**, I want to sign the manifest with a private key.
*   **Acceptance Criteria**:
    *   Create JWS/COSE signature using `es256` (ECDSA) by default.
    *   Embed in manifest `signature` box.
    *   Support local certificates (simulating SSL.com provided certs).
    *   **Code Location**: `C2paSigner` in `packages/ove-c2pa/src/signer.ts`.

## 🔍 Story Group C: Trusted Issuer (SSL.com)
**Target Package**: `packages/ove-c2pa`

### Story 5.5 — Remote CA Signing (Deferred)
*   **Status**: Deferred. SSL.com certificates are provided as files for `C2paSigner`.

## 🔍 Story Group D: Output & Anchoring
**Target Package**: `packages/ove-c2pa`

### Story 5.6 — Embed Manifest in Asset
*   **As a system**, I want to inject the signed manifest into the file bytes.
*   **Acceptance Criteria**:
    *   Use `@contentauth/c2pa-node` binding.
    *   Support JPEG, PNG, MP4.
    *   **Code Location**: `AssetProcessor` in `packages/ove-c2pa/src/processor.ts`.

### Story 5.7 — Anchor to Cheqd
*   **As a system**, I want to publish the Asset DID to Cheqd.
*   **Acceptance Criteria**:
    *   Create DID-Linked Resource with manifest hash via `CheqdStudioClient`.
    *   **Code Location**: `CheqdAnchorService` in `packages/ove-c2pa/src/anchor.ts`.
