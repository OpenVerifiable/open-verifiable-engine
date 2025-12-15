# Open Verifiable Engine: 11-Epic Roadmap

**Vision**: Build a sovereign, entity-native Trust Operating System for decentralized identity, verifiable credentials, and content provenance.

---

## Epic 0: Bootstrap & Infrastructure ✅

**Status**: Delivered  
**Strategic Value**: Foundation for all subsequent epics.

### Scope
All the essential infrastructure: monorepo structure, tooling, CI pipelines, Docker cluster, Caddy service mesh, testing frameworks, and Architecture Decision Records (ADRs).

### Why It Matters
This enables shipping complex trust infrastructure without accumulating technical debt and makes "OV cluster on any workstation" possible.

### Execution
**DONE**. Serves as the base for Epics 1–11.

---

## Epic 1: Evidence Ingestion & Proof-of-Upload ✅

**Status**: Delivered (v1)  
**Strategic Value**: Entry point into the trust graph.

### Scope
The Core PUT loop:
- Upload → Hash → Extract Evidence
- Risk Flag Generation
- Proof-of-Upload (PoU) VC issuance
- Verification permalinks

### Why It Matters
- Assets become entities with evidence.
- Mints the first verifiable claims about content.
- All future capabilities (identity, vaults, AI rights) build on these primitives.

### Execution
**DONE (v1)**. The fundamental pipeline is live. Iteration on flags, risk scoring, and UX will continue.

---

## Epic 2: Tenant Access Policies (Multi-Tenant Auth & Permissions) 🎯

**Status**: **NEXT (Current Focus)**  
**Strategic Value**: Transition from "demo" to "product".

### Scope
Transform single-tenant PUT into a safe multi-tenant engine:
- **Auth**: Logto integration (replacing `x-entity-id`).
- **Isolation**: Per-tenant isolation for TrustRecords.
- **Access Control**: ACLs for decrypted evidence visibility.
- **Controls**: Quotas, rate limiting, and audit logs.

### Why It Matters
- Required for individual creators (e.g., Patreon model) to have private spaces.
- Prerequisite for platforms to trust OV with user data.
- Essential for governance and attribution.

### Execution
**NOW (Q4 Focus)**. Establish auth and minimal ACLs so subsequent features (wallets, vaults) are built on a multi-tenant foundation.

---

## Epic 3: X.402 & Verification Wallet

**Status**: Post-PUT MVP  
**Strategic Value**: Economic loop for verification.

### Scope
1. **X.402 Payments**: HTTP 402 "Payment Required" flow (Lightning/Stripe/cheqd).
2. **Verification Wallet**: User-controlled store for PoUs and VCs with import/export and QR presentation.

### Why It Matters
- Turns verification into an economic engine (pay to unlock deeper proofs; creators earn).
- Provides users with a sovereign wallet rather than just a passive SaaS account.
- Connects to Forward Permissions and AI rights.

### Execution
**Post-MVP**.
- Start with a simple 402-like paywall (e.g., Stripe test mode).
- Implement full Lightning + wallet security after multi-tenancy and C2PA signing are stable.

---

## Epic 4: Enhanced Risk Engine (ERR v2)

**Status**: Planned  
**Strategic Value**: High-fidelity trust signals.

### Scope
Upgrade risk analysis from simple flags to a multi-signal model:
- **Graph Signals**: Reputation, endorsements.
- **Metadata Anomalies**: EXIF/IP mismatches, velocity checks.
- **Community Endorsements**: Peer review.
- **ML Detection**: Deepfake/AI-gen analysis.

### Why It Matters
- Provides the core *value* of the trust graph: nuanced, explainable risk assessment.
- Critical for platform adoption ("lower fraud/abuse with OV signals").

### Execution
**Medium Term**.
- Keep simple flags for MVP.
- Layer graph-based and ML detection once sufficient data is available.

---

## Epic 5: C2PA Signing (Write)

**Status**: Planned (MVP in progress)  
**Strategic Value**: Becoming a first-class C2PA actor.

### Scope
Move from reading manifests to **issuing** them:
- TEE/HSM-based signing service.
- Manifest generation with claims/ingredients.
- Tool-chain tracking (editing history).
- Attestation and key hygiene.

### Why It Matters
- Allows OriginVault to vouch for content creators in a standard way (Adobe/publisher compatible).
- Enables zero-integration consumption by major platforms.

### Execution
- **For PUT MVP**: Minimal signer (e.g., non-TEE, simple manifest) for demos.
- **Later**: Full TEEs, HSMs, and formal attestation for enterprise production.

---

## Epic 6: Identity & Personas (FPP-Aligned)

**Status**: Planned  
**Strategic Value**: Social trust and identity portability.

### Scope
- **Personas**: Creator / Consumer / Platform roles.
- **Identity**: Separate DIDs, credentials, and reputations per persona.
- **Portability**: Export/import persona bundles.
- **Privacy**: Public, private, and unlisted modes.

### Why It Matters
- Implements **First Person Project** principles at the identity layer.
- Gives creators granular control over role separation.

### Execution
- **For PUT MVP**: Single "Creator Persona" per account.
- **Later**: Full multi-persona support and portability once user flows are established.

---

## Epic 7: Entity Storage (Producer Vaults)

**Status**: Planned  
**Strategic Value**: Entity-owned asset management.

### Scope
"Vaults" as entity-owned, DID-addressable storage:
- Collections & Versioning.
- Capabilities / Delegated Access.
- Public Galleries.

### Why It Matters
- The core "Vault" concept: where creators manage their body of work.
- Anchor for gating and sharing.

### Execution
- **For PUT MVP**: Primary vault per creator with simple collections and read capabilities.
- **Later**: Advanced version control and UCAN-style capabilities.

---

## Epic 8: Public Entity Resolver (Trust Graph)

**Status**: Planned  
**Strategic Value**: Trust graph visibility & Federation.

### Scope
Public discovery and trust graph explorer, enabling the **Federated Namespace** model:
- **Entity Pages**: Profiles, uploads, and endorsements.
- **Trust Graph Visualization**: Showing accreditation chains (e.g., Node → Namespace → Root).
- **Search**: Find entities by name, tags, or **Service Capability** (e.g., "Find AI Analyzers").

### Why It Matters
- Makes the **Federated Trust Network** visible.
- Allows users to verify "Who endorsed this node?"

### Execution
- **For PUT MVP**: Simple creator page.
- **Later**: Full resolver with chain-of-trust visualization.

---

## Epic 9: Platform API (External Integrations)

**Status**: Planned  
**Strategic Value**: Infrastructure for platforms.

### Scope
Integration points for third parties (Medium, Ghost, Shopify, etc.):
- REST & GraphQL APIs.
- OAuth scopes & Webhooks.
- SDKs.

### Why It Matters
- Transforms OV from a "tool" to "infrastructure".
- Enables platform-scale verification and endorsements.

### Execution
- **For PUT MVP**: Narrow slice (`GET /verify` API + simple JS SDK).
- **Later**: Full multi-platform SDK suite and webhooks.

---

## Epic 10: Plugin Runtime & Service Economy

**Status**: Long Term  
**Strategic Value**: The "Trust Economy" Marketplace.

### Scope
Transform OVE into a decentralized marketplace for trust services:
- **Service Credentialing**: Nodes advertise capabilities (AI, Signing, Storage) via VCs.
- **Service Attribution**: Execution chains recorded in Evidence Reports (W3C PROV-O).
- **Plugin Runtime**: WASM-based sandboxed execution for custom logic.
- **Monetization**: Micro-payments for service usage.

### Why It Matters
- Allows nodes to become **micro-network providers**.
- Creates a business model for the ecosystem.
- Adds "Trust in Process" by cryptographically proving *who* performed analysis/storage.

### Execution
**v2+ Milestone**.
- **Now**: Design service interfaces.
- **Later**: Full marketplace and WASM runtime.

---

## Epic 11: AI Rights & Licensing

**Status**: Long Term  
**Strategic Value**: Stance on AI/Content sovereignty.

### Scope
Rights and royalties infrastructure:
- "Do Not Train" flags & license metadata.
- AI-generated detection & disclosure.
- Usage tracking & royalties.
- Provenance for AI outputs.

### Why It Matters
- Empowers creators with agency.
- Enables platform compliance.
- Integrates with Forward Permissions (Pay-to-Train).

### Execution
- **For PUT MVP**: Small slice (AI use clause claim + simple training rights offer).
- **Later**: Full royalty engine, watermarking, and model tracking.

---

## Strategic Phasing: How It Lines Up

### 1. The PUT MVP (Vertical Slice) - **NOW**
Focus on the minimum verifiable loop for a creator:
- **Epic 2**: Auth & Isolation (Foundation).
- **Epic 7**: Single Vault (Storage).
- **Epic 5**: Light C2PA Signing (Provenance).
- **Epic 8**: Public Profile (Visibility).
- **Epic 11**: Basic AI Rights Flag (Differentiation).

### 2. After PUT MVP (2026+)
Expand into a full Trust Operating System:
- **Growth**: Epic 3 (Wallet/Payments) & Epic 4 (Risk/Graph).
- **Ecosystem**: Epic 6 (Personas), Full Epic 7 (Vaults), Full Epic 8 (Federated Resolver).
- **Platform**: Epic 9 (SDKs), **Epic 10 (Service Economy)**, Full Epic 11 (AI Rights OS).

> **Summary**: PUT slice now → Creator trust graph next → **Federated Service Economy** later.













