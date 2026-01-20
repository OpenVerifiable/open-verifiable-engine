# ADR 049: PUT as C2PA Conforming Product Definition

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team, Founder

## Context

C2PA Level 1 conformance requires a clearly defined "Generator Product" (GP) that serves as the Target of Evaluation (TOE). The conforming product must be distinct from the underlying infrastructure and commercial products built upon it. 

Current confusion:
- **OriginVault** is the commercial product (newsroom vault)
- **OpenVerifiable Engine (OVE)** is the infrastructure (reusable components)
- **PUT (Public Utility Tool)** is the minimal conforming product (not yet formally defined)

The C2PA Generator Product Security Requirements (v0.1, 2025-06-02) require:
- Clear product definition and boundaries
- Distinction between product and infrastructure
- Implementation class specification (Backend)
- Target assurance level (Level 1)

## Decision

We define **PUT (OpenVerifiable Public Utility Tool - C2PA Generator Level 1)** as the conforming product for C2PA Level 1 conformance.

### 1. Product Definition

**PUT (Public Utility Tool)** is a minimal, self-hostable C2PA signing and verification utility built predominantly from OVE components.

**What PUT IS:**
- A minimal C2PA signing and verification utility
- Accepts supported assets (JPEG, PNG, MP4, PDF, and others per ADR-048)
- Builds compliant C2PA manifests with a defined minimal assertion set
- Signs using X.509 certificate chains (e.g., SSL.com)
- Embeds manifests into assets (or produces sidecars)
- Produces deterministic verification outputs and inspectable result bundles
- CLI interface (`ove-put sign/verify/inspect`)
- Optional minimal HTTP service for local hosting

**What PUT is NOT:**
- Not a newsroom workflow product
- Not a vault
- Not a marketplace
- Not a "trust authority"
- Not a hosted SaaS requirement
- Not OriginVault (commercial product)

### 2. Product Boundaries

#### PUT Components (In Scope for Conformance)

**Core Functionality:**
- C2PA manifest generation (`packages/ove-c2pa/src/signer.ts`)
- C2PA manifest embedding (`packages/ove-c2pa/src/format-support.ts`)
- C2PA manifest verification (`packages/ove-c2pa/src/index.ts`)
- CLI interface (`ove-put` commands)
- Optional HTTP service (minimal local server)

**Infrastructure Dependencies:**
- OVE C2PA packages (`@ove/c2pa`)
- OVE engine core (`@ove/engine-core`)
- Key management (HashiCorp Vault per ADR-046)
- Certificate management (X.509 cert chains)

#### Out of Scope (Not Part of PUT)

**OriginVault Product Components:**
- Vault abstraction and workflows
- Newsroom-specific UI
- Payment integration
- Evidence bundles and selective disclosure
- User management and authentication (beyond basic CLI auth)

**OVE Infrastructure (Used by PUT, Not Part of PUT):**
- VC building and issuance
- DID management
- Trust policy engine
- Risk analyzer
- Storage abstractions (PUT uses these, but they're not evaluated)

### 3. Conformance Profile

**Implementation Class:** Backend  
**Target Assurance Level:** Level 1  
**Conformance Scope:** C2PA Manifest Generation and Signing

**Key Characteristics:**
- Server-side signing (no edge/client components)
- Backend implementation class requirements apply:
  - Mutual authentication between components
  - Encrypted key storage (HashiCorp Vault)
  - Access controls for signing operations
- Level 1 requirements (not Level 2):
  - No hardware-backed attestation required
  - No TEE/HSM requirements (can be added later for Level 2)

### 4. CLI Interface

**Command Structure:**
```bash
# Sign an asset
ove-put sign <file> --cert <path> --key <vault-path> --out <file>

# Verify a signed asset
ove-put verify <file> --out <report.json>

# Inspect and extract manifest
ove-put inspect <file> --out <bundle.zip>
```

**Output Bundle Schema:**
- Extracted C2PA manifest (JSON)
- Normalized manifest JSON
- Verification transcript (JSON)
- Tool versions and configuration hashes
- Deterministic output (same input = same output)

### 5. Relationship to OVE and OriginVault

```
┌─────────────────────────────────────────────────────────┐
│              OpenVerifiable Engine (OVE)                 │
│  Infrastructure: C2PA, VC, DID, Trust, Storage          │
│  Status: Open-source, reusable components              │
└──────────────────────┬──────────────────────────────────┘
                       │
                       │ Uses
                       ▼
┌─────────────────────────────────────────────────────────┐
│         PUT (Conforming Product)                         │
│  Minimal C2PA generator built on OVE                    │
│  Status: C2PA Level 1 Conforming Product                │
└──────────────────────┬──────────────────────────────────┘
                       │
                       │ Proves capability for
                       ▼
┌─────────────────────────────────────────────────────────┐
│              OriginVault (Commercial Product)             │
│  Newsroom Vault built on OVE, leverages PUT conformance│
│  Status: Commercial product, not conforming product     │
└─────────────────────────────────────────────────────────┘
```

**Key Distinctions:**
- **OVE**: Infrastructure that PUT uses (not evaluated)
- **PUT**: Minimal conforming product (evaluated for C2PA)
- **OriginVault**: Commercial product that leverages PUT's conformance (not evaluated)

### 6. Conformance Submission Details

**Product Name:** OpenVerifiable PUT - C2PA Generator (Level 1)  
**Product Description:** Minimal, self-hostable C2PA signing and verification utility  
**Applicant:** OriginVault, Inc.  
**TOE:** PUT's C2PA manifest generation and signing functionality  
**Implementation Class:** Backend  
**Target Assurance Level:** Level 1

## Rationale

### Why PUT (Not OriginVault)

1. **Minimal Scope**: PUT is the smallest conforming product, reducing evaluation complexity
2. **Clear Boundaries**: PUT has well-defined boundaries (CLI + optional HTTP service)
3. **Reusable**: PUT demonstrates OVE capability without product-specific features
4. **Focused**: Conformance focuses on C2PA signing, not vault workflows

### Why This Definition

1. **Evaluator Clarity**: Clear distinction between infrastructure, conforming product, and commercial product
2. **Future Flexibility**: PUT can be used by other products built on OVE
3. **Credibility**: Demonstrates that OVE makes conforming products straightforward
4. **Strategic**: Enables OriginVault to leverage PUT's conformance without being the conforming product

## Consequences

### Positive

- **Clear Conformance Scope**: Unambiguous TOE definition for evaluators
- **Infrastructure Separation**: OVE remains infrastructure, not evaluated product
- **Commercial Flexibility**: OriginVault can evolve without affecting conformance
- **Reusability**: PUT can be used by other products built on OVE
- **Credibility**: Demonstrates OVE's capability to enable conforming products

### Negative

- **Additional Product**: Requires maintaining PUT as separate product
- **Documentation Overhead**: Must document PUT separately from OVE and OriginVault
- **Naming Clarity**: Need to ensure PUT vs OriginVault distinction is clear

### Trade-offs

- **Simplicity vs. Clarity**: Trading a single "OriginVault" product for clear separation of concerns
- **Scope vs. Credibility**: Trading minimal scope for clear conformance story

## Implementation Notes

### PUT Packaging

**CLI Tool:**
- Package: `@openverifiable/put-cli` (or similar)
- Commands: `ove-put sign/verify/inspect`
- Dependencies: OVE packages (`@ove/c2pa`, `@ove/engine-core`)

**Optional HTTP Service:**
- Minimal Fastify server
- Endpoints: `POST /sign`, `POST /verify`, `GET /inspect`
- Stateless design
- Self-hostable

### Conformance Profile Configuration

**Minimal Assertion Set:**
- `c2pa.claim.generator` (required)
- `c2pa.actions` (required)
- `c2pa.thumbnail` (optional, per format)
- Additional assertions configurable but not required for Level 1

**Deterministic Output:**
- Same input asset + same certificate = same signed output
- Verification results are deterministic
- Inspection bundles are reproducible

## References

- ADR-045: C2PA Level 1 Conformance Execution Strategy
- ADR-046: Production Key Management with HashiCorp Vault
- ADR-047: Vulnerability Scanning and Remediation Enforcement
- ADR-048: Format Support Matrix & Test Evidence Strategy
- C2PA Generator Product Security Requirements v0.1 (2025-06-02)
- OriginVault ADR-0093: Newsroom-First Product Strategy
- OriginVault ADR-0094: OVE/OriginVault Separation Enforcement
- OriginVault ADR-0099: Conformance Before Product Execution


