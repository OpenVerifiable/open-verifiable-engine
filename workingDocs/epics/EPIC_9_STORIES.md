# EPIC 9: Platform SDK + CLI

**Goal**: Enable platforms, developers, and apps to integrate OriginVault verification.

**Status**: 🟡 ~30% Complete

**Dependencies**: EPIC 1, EPIC 4

---

## 🔍 Story Group A: JavaScript SDK
**Target Package**: `packages/ove-sdk` or `@openverifiable/sdk`

### Story 9.1 — JS SDK Package
*   **As a developer**, I want a JavaScript SDK for OriginVault.
*   **Acceptance Criteria**:
    *   Package: `@openverifiable/sdk`
    *   Methods: `verifyAsset()`, `verifyCreator()`, `uploadAsset()`
    *   TypeScript types included
    *   Browser and Node.js support
    *   **Code Location**: `packages/ove-sdk/`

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
**Target Package**: `packages/ove-cli/`

### Story 9.4 — CLI Verifier Tool
*   **As a developer**, I want a CLI tool for verification.
*   **Acceptance Criteria**:
    *   Command: `ove verify <hash>`
    *   Command: `ove verify-creator <did>`
    *   JSON output option
    *   Human-readable output option
    *   **Code Location**: `packages/ove-cli/src/commands/verify.ts`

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

- **SDK First**: SDK is the primary integration method
- **CLI Secondary**: CLI for developers and automation
- **Platform Guides**: Specific guides for major platforms
- **Sandbox**: Safe environment for testing integrations
