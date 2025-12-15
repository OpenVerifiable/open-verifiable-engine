# EPIC 12: Developer Ecosystem & Plugin Architecture

**Goal**: Enable developers to build on vaults and extend OV functionality via SDKs and Plugins.

**Status**: 🟡 ~40% Complete (moved from EPIC 6)  
**Dependencies**: EPIC 0 (Local Trust Cluster)

---

## 🔍 Story Group A: SDKs & Tooling
**Target Package**: `packages/ove-id-sdk` (and new `@openverifiable/sdk`)

### Story 12.1 — OVE TypeScript SDK v0.1
*   **As a developer**, I want a unified SDK for interacting with OVE.
*   **Acceptance Criteria**:
    *   Wraps `ove-vc`, `ove-c2pa`, `ove-cheqd`.
    *   Exports: `createPoU`, `verifyManifest`, `resolveDID`.
    *   **Code Location**: New package `packages/sdk`.

### Story 12.2 — Local Dev Vault Template
*   **As a developer**, I want to spin up a local OVE instance easily.
*   **Acceptance Criteria**:
    *   `docker-compose.dev.yml` with MinIO, Postgres, Cheqd-Node.
    *   One-command setup: `ove dev init`.
    *   **Code Location**: `packages/ove-cli/src/commands/dev.ts`.

## 🔍 Story Group B: Plugin Architecture
**Target Package**: `packages/ove-plugin-runtime`

### Story 12.3 — Plugin Interface Definition
*   **As a system**, I want a standard interface for plugins.
*   **Acceptance Criteria**:
    *   Define `OVEPlugin` interface (hooks: `onIngest`, `onVerify`, `onStorage`).
    *   Define `PluginContext` (safe access to DB/Storage).
    *   **Code Location**: `packages/ove-types/src/plugin.ts`.

### Story 12.4 — Sandboxed Runtime
*   **As a system**, I want to run plugins safely.
*   **Acceptance Criteria**:
    *   Use `vm2` or Deno isolation.
    *   Limit network/disk access.
    *   **Code Location**: `PluginExecutor` in `packages/ove-plugin-runtime`.

### Story 12.5 — Sample Plugin: Auto-Tagger
*   **As a developer**, I want a reference plugin implementation.
*   **Acceptance Criteria**:
    *   Reads EXIF.
    *   Adds tags to TrustRecord.
    *   **Code Location**: `examples/plugins/auto-tagger`.

## 🔍 Story Group C: Governance & Registry
**Target Package**: `apps/server-cloud`

### Story 12.6 — Plugin Registry
*   **As a developer**, I want to publish my plugin.
*   **Acceptance Criteria**:
    *   Store plugin metadata (DID, hash, source URL).
    *   Verify developer signature.
    *   **Code Location**: `PluginRegistryService` in `apps/server-cloud`.

### Story 12.7 — Plugin Signing
*   **As a system**, I want to ensure only signed plugins run.
*   **Acceptance Criteria**:
    *   Check plugin manifest signature against Developer DID.
    *   Check "Approved" flag from OV Governance DID.
    *   **Code Location**: `PluginVerifier` in `packages/ove-plugin-runtime`.

---

## 📝 Notes

**Current State**:
- ✅ Plugin Architecture exists in `open-verifiable-id-sdk`
- ✅ Base plugin classes (`BasePlugin`, `BaseVerifiablePlugin`)
- ✅ Plugin interfaces and lifecycle management
- ✅ Verification system with Cheqd integration
- ✅ Multiple ADRs completed (ADR-0046 through ADR-0057)

**Missing in OVE**:
- ❌ OVE TypeScript SDK v0.1
- ❌ Local Dev Vault Template
- ❌ Plugin Interface Definition (in OVE)
- ❌ Sandboxed Runtime (in OVE)
- ❌ Sample Plugin: Auto-Tagger
- ❌ Plugin Registry (in OVE)
- ❌ Plugin Signing (in OVE)

**Note**: The plugin architecture is well-developed in the ID SDK but needs to be integrated/adapted for OVE's use case.








