# EPIC 9: Platform SDK + CLI

**Goal**: Enable platforms, developers, and apps to integrate OriginVault verification.

**Status**: 🟡 ~60% Complete

**Dependencies**: EPIC 1, EPIC 4

**Note**: Core SDK functionality exists in `@ove/engine-core` package. This epic focuses on creating a developer-friendly wrapper with authentication and additional tooling.

---

## 🔍 Story Group A: JavaScript SDK
**Target Package**: `packages/ove-sdk` or `@openverifiable/sdk`

### Story 9.1 — JS SDK Package
*   **As a developer**, I want a JavaScript SDK for OriginVault.
*   **Status**: ✅ **Core functionality exists in `@ove/engine-core`**
*   **Acceptance Criteria**:
    *   ✅ Package: `@ove/engine-core` provides `Engine` class with:
        *   ✅ `ingest()` - Upload and process assets
        *   ✅ `analyze()` - Analyze without storing
        *   ✅ `verify()` - Verify asset by hash
        *   ✅ `getAsset()` - Retrieve asset by hash
    *   ⏳ Package: `@openverifiable/sdk` wrapper (thin layer + auth)
    *   ✅ TypeScript types included
    *   ✅ Browser and Node.js support
    *   **Code Location**: 
        *   ✅ Core: `packages/ove-engine-core/`
        *   ⏳ Wrapper: `packages/ove-sdk/` (to be created)

### Story 9.2 — SDK Authentication
*   **As a developer**, I want to authenticate SDK calls.
*   **Acceptance Criteria**:
    *   API key support
    *   OAuth token support
    *   Automatic token refresh
    *   **Code Location**: `packages/ove-sdk/src/auth.ts`

### Story 9.3 — SDK Verification Methods
*   **As a developer**, I want to verify assets and creators.
*   **Acceptance Criteria**:
    *   `verifyAsset(hash)` - verify asset by hash
    *   `verifyCreator(did)` - verify creator by DID
    *   `batchVerify(hashes)` - verify multiple assets
    *   Return structured verification results
    *   **Code Location**: `packages/ove-sdk/src/verification.ts`

---

## 🔍 Story Group B: CLI Verifier
**Target Package**: `open-verifiable-id-cli` (separate repo)

### Story 9.4 — CLI Verifier Tool
*   **As a developer**, I want a CLI tool for verification.
*   **Status**: ✅ **Engine management CLI exists**, ⏳ **Verification commands pending**
*   **Acceptance Criteria**:
    *   ✅ Engine management: `ove init`, `ove start`, `ove stop`, `ove status`
    *   ✅ Identity operations: `ove identity did:create`, `ove identity vc:issue`
    *   ⏳ Command: `ove verify <hash>`
    *   ⏳ Command: `ove verify-creator <did>`
    *   ⏳ JSON output option
    *   ⏳ Human-readable output option
    *   **Code Location**: 
        *   ✅ Engine management: `open-verifiable-id-cli/src/commands/engine/`
        *   ✅ Identity: `open-verifiable-id-cli/src/commands/identity.ts`
        *   ⏳ Verification: `open-verifiable-id-cli/src/commands/verify.ts` (to be added)

### Story 9.5 — CLI Configuration
*   **As a developer**, I want to configure the CLI.
*   **Acceptance Criteria**:
    *   Config file: `~/.ove/config.json`
    *   API endpoint configuration
    *   API key storage (secure)
    *   **Code Location**: `packages/ove-cli/src/config.ts`

---

## 🔍 Story Group C: REST & GraphQL Examples
**Target Package**: `examples/`

### Story 9.6 — REST API Examples
*   **As a developer**, I want REST API examples.
*   **Acceptance Criteria**:
    *   Example: Node.js with fetch
    *   Example: Python with requests
    *   Example: cURL commands
    *   Example: Postman collection
    *   **Code Location**: `examples/rest/`

### Story 9.7 — GraphQL API (Optional)
*   **As a developer**, I want GraphQL API support.
*   **Acceptance Criteria**:
    *   GraphQL schema definition
    *   GraphQL endpoint
    *   Example queries
    *   **Code Location**: `apps/server-cloud/src/graphql/`, `examples/graphql/`

---

## 🔍 Story Group D: Platform Integration Guides
**Target Location**: `docs/platform-integration/`

### Story 9.8 — Patreon Integration Guide
*   **As a Patreon creator**, I want to integrate OriginVault.
*   **Acceptance Criteria**:
    *   Step-by-step guide
    *   Code examples
    *   Webhook setup instructions
    *   **Code Location**: `docs/platform-integration/patreon.md`

### Story 9.9 — Substack Integration Guide
*   **As a Substack creator**, I want to integrate OriginVault.
*   **Acceptance Criteria**:
    *   Step-by-step guide
    *   Code examples
    *   API integration instructions
    *   **Code Location**: `docs/platform-integration/substack.md`

### Story 9.10 — Instagram Integration Guide
*   **As an Instagram creator**, I want to integrate OriginVault.
*   **Acceptance Criteria**:
    *   Step-by-step guide
    *   Code examples
    *   Meta API integration
    *   **Code Location**: `docs/platform-integration/instagram.md`

### Story 9.11 — Adobe Integration Guide
*   **As an Adobe user**, I want to integrate OriginVault.
*   **Acceptance Criteria**:
    *   Step-by-step guide
    *   Code examples
    *   Adobe C2PA integration
    *   **Code Location**: `docs/platform-integration/adobe.md`

---

## 🔍 Story Group E: Dev Sandbox Environment
**Target Location**: `tools/dev-sandbox/`

### Story 9.12 — Dev Sandbox Environment
*   **As a developer**, I want a sandbox environment for testing.
*   **Acceptance Criteria**:
    *   Docker Compose setup
    *   Test API keys
    *   Sample data
    *   Documentation
    *   **Code Location**: `tools/dev-sandbox/`

---

## 📝 Notes

- **SDK Core Exists**: `@ove/engine-core` provides all core functionality (ingest, analyze, verify, getAsset)
- **SDK Wrapper Needed**: Thin wrapper package `@openverifiable/sdk` with authentication layer
- **CLI Exists**: `open-verifiable-id-cli` provides engine management and identity operations
- **CLI Verification Pending**: Need to add `ove verify` commands to CLI
- **Platform Guides**: Specific guides for major platforms
- **Sandbox**: Safe environment for testing integrations

## ✅ Current Implementation Status

### Implemented
- ✅ `@ove/engine-core` - Full SDK functionality (ingest, analyze, verify, getAsset)
- ✅ `open-verifiable-id-cli` - Engine management and identity CLI
- ✅ Basic verification endpoints (`/verify/:hash`, `/didcomm/verify`)

### Pending
- ⏳ `@openverifiable/sdk` - Thin wrapper with authentication
- ⏳ CLI verification commands (`ove verify <hash>`)
- ⏳ REST & GraphQL examples
- ⏳ Platform integration guides
- ⏳ Dev sandbox environment
