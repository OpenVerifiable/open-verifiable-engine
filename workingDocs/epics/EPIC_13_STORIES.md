# EPIC 13: Producer Vaults

**Goal**: Provide every creator with a verifiable, private, portable vault for assets and identity.

**Status**: 🟡 ~30% Complete

**Dependencies**: EPIC 1

**Note**: This was previously EPIC 7 but moved to EPIC 13 to make room for Persona DIDs (now EPIC 7).

---

## 🔍 Story Group A: Vault Identity
**Target Package**: `packages/ove-vault-manager`

### Story 13.1 — Vault DID Creation
*   **As a system**, I want to assign a DID to each vault.
*   **Acceptance Criteria**:
    *   Generate `did:cheqd` or `did:web` for the vault.
    *   Control key held by Creator Persona.
    *   **Code Location**: `VaultFactory` in `packages/ove-vault-manager`.

### Story 13.2 — Vault Metadata Schema
*   **As a system**, I want a standard schema for vault configuration.
*   **Acceptance Criteria**:
    *   Fields: `owner`, `storageEndpoint`, `capabilities`, `plugins`.
    *   Zod schema + JSON-LD context.
    *   **Code Location**: `packages/ove-schemas/src/vault.ts`.

---

## 🔍 Story Group B: Storage Structure
**Target Package**: `packages/ove-storage`

### Story 13.3 — Hierarchical Storage Layout
*   **As a system**, I want to organize files logically.
*   **Acceptance Criteria**:
    *   `/raw`, `/signed`, `/manifests`, `/credentials`.
    *   Map to MinIO buckets/prefixes.
    *   **Code Location**: `StorageService` in `packages/ove-storage`.

### Story 13.4 — Vault Merkle Tree
*   **As a creator**, I want to prove the integrity of my vault.
*   **Acceptance Criteria**:
    *   Compute hash of all asset hashes.
    *   Publish Merkle Root to Vault DID DLR.
    *   **Code Location**: `VaultIntegrityService` in `packages/ove-vault-manager`.

---

## 🔍 Story Group C: Access Control
**Target App**: `apps/server-cloud`

### Story 13.5 — Persona-Based Access
*   **As a creator**, I want to manage access via Personas.
*   **Acceptance Criteria**:
    *   Map Persona DIDs to Vault Roles (Admin, Editor, Viewer).
    *   Enforce via Middleware.
    *   **Code Location**: `VaultAuthMiddleware` in `apps/server-cloud`.

### Story 13.6 — Export/Import
*   **As a creator**, I want to move my vault.
*   **Acceptance Criteria**:
    *   `ove vault export` -> creates `.tar.gz`.
    *   `ove vault import` -> restores DB and Storage.
    *   **Code Location**: `packages/ove-cli/src/commands/vault.ts`.

---

## 📝 Notes

- **Vault Infrastructure**: Foundation for EPIC 2 (Patreon-Gated Vaults)
- **Portability**: Export/import enables creator sovereignty
- **Verifiability**: Merkle tree provides integrity proofs
- **Access Control**: Persona-based access enables fine-grained permissions








