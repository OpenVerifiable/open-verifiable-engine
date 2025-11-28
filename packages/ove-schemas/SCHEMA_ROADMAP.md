# Schema Roadmap for OpenVerifiable Engine

This document outlines the plan to establish a robust, type-safe schema architecture for the **OpenVerifiable Engine (OVE)**. It moves legacy `OriginVault` schemas to the `OpenVerifiable` namespace and aligns C2PA data models with the authoritative Rust implementation.

## 📦 Schema Organization

The `packages/ove-schemas` package will serve as the single source of truth for all data models.

```
packages/ove-schemas/schemas/
├── c2pa/                  # Core C2PA Data Models (Source: c2pa-rs)
│   ├── action.json        # Mirror of c2pa-rs Action struct
│   ├── ingredient.json    # Mirror of c2pa-rs Ingredient struct (v3)
│   └── validation.json    # Mirror of c2pa-rs ValidationStatus
├── vc/                    # Verifiable Credentials (Source: DIF/OpenVerifiable)
│   ├── proof-of-upload.json
│   ├── user-registration.json
│   └── pending-credential.json
├── api/                   # OVE API Data Models
│   ├── upload-result.json
│   └── error-response.json
└── common/                # Shared Utilities
    ├── format-support.json
    └── risk-flag.json
```

---

## 🔄 Migration: OriginVault → OpenVerifiable

**Objective**: Move existing schemas from the `OriginVault` directory in the DIF repository to `OpenVerifiable` to reflect the new engine architecture.

| Legacy Schema (OriginVault) | New Schema (OpenVerifiable) | Action |
|-----------------------------|-----------------------------|--------|
| `proof-of-upload` | `vc/proof-of-upload.json` | **Migrate & Rename** |
| `user-registration` | `vc/user-registration.json` | **Migrate & Rename** |
| `content-registration` | `vc/content-registration.json` | **Migrate & Rename** |
| `interaction-counter` | *Deprecated / Review* | Review usage |

**Action Item**: Submit PR to `DIF/credential-schemas` to create `community-schemas/OpenVerifiable` and move/update these definitions.

---

## 🛠️ Phase 1: C2PA Core Types (High Priority)

We will generate these schemas based on the **Rust structs** in `c2pa-rs` to ensure 100% compatibility with the C2PA SDK.

### 1. C2PA Action
*   **Source**: `c2pa-rs/sdk/src/assertions/actions.rs`
*   **File**: `schemas/c2pa/action.json`
*   **Fields**: `action` (required), `when`, `softwareAgent`, `digitalSourceType`, `parameters`, `changes`.

### 2. C2PA Ingredient (v3)
*   **Source**: `c2pa-rs/sdk/src/assertions/ingredient.rs`
*   **File**: `schemas/c2pa/ingredient.json`
*   **Fields**: `relationship` (parentOf/componentOf), `dc:title`, `dc:format`, `instanceID`, `validationResults`, `activeManifest`, `thumbnail`.

### 3. Validation Status
*   **Source**: `c2pa-rs/sdk/src/validation_status.rs`
*   **File**: `schemas/c2pa/validation.json`
*   **Fields**: `code` (required), `url`, `explanation`, `kind` (success/failure/informational).

---

## 🛠️ Phase 2: Credential Schemas (High Priority)

### 4. Proof of Upload (VC)
*   **Context**: The core credential issued when a file is ingested.
*   **File**: `schemas/vc/proof-of-upload.json`
*   **Changes**: Update `OriginVault` context to `OpenVerifiable`. Ensure strictly typed `credentialSubject` fields (hash, mimetype, size).

### 5. Pending Credential
*   **Context**: Internal state for `api-key-issuer.ts`.
*   **File**: `schemas/vc/pending-credential.json`
*   **Definition**:
    ```json
    {
      "type": "object",
      "properties": {
        "requestId": { "type": "string" },
        "status": { "enum": ["pending", "issued", "failed"] },
        "credentialRequest": { "type": "object" }
      }
    }
    ```

---

## 🛠️ Phase 3: API & Application Schemas

### 6. Upload Result
*   **Context**: Response from `useC2paUpload` and `UploadPage.tsx`.
*   **File**: `schemas/api/upload-result.json`
*   **Definition**:
    - `hash`: string
    - `c2pa`: object (flags, validation_status)
    - `risk`: array of `common/risk-flag.json`

### 7. Risk Flag
*   **Context**: Standardized risk reporting structure.
*   **File**: `schemas/common/risk-flag.json`
*   **Definition**: `severity` (enum), `code`, `message`.

---

## 🚀 Execution Plan

1.  **Setup**: Ensure `ove-schemas` has `json-schema-to-typescript` configured (Done).
2.  **C2PA Implementation**: Create the 3 core C2PA schemas based on Rust definitions.
3.  **Migration**: Copy strictly necessary VC schemas from `OriginVault` drafts to local `schemas/vc/` and rename URIs to `OpenVerifiable`.
4.  **Generation**: Run `pnpm generate-types`.
5.  **Integration**: Replace `any` types in `UploadPage.tsx` with generated `Action`, `Ingredient`, and `ValidationStatus` types.
