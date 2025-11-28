# ADR 014: Federated Trust Architecture

**Status**: Accepted  
**Date**: 2025-01-27  
**Deciders**: Core Engineering Team  

## Context

The OpenVerifiable Engine must support two deployment models:
1. **Solo Engines**: Individual developers/creators running `ove init` to create their own sovereign trust node.
2. **Federated Networks**: Multiple Solo Engines joining a shared "Namespace" (e.g., "OriginVault Network") to gain collective trust and discoverability.

This requires a formal architecture for how trust flows between nodes and how "accreditation" works.

## Decision

We will implement a **Federated Trust Architecture** based on the **Trust over IP (ToIP)** Layer model and **Cheqd's Decentralized Trust Chain (DTC)** pattern.

### Architecture Layers

#### Layer 1: Sovereign Identity (The "Engine")
- **Standard**: W3C DID Core 1.0
- **Behavior**: Every `ove init` generates a fresh DID. This DID is the root of trust for that engine.
- **Capability**: It can sign PoUs (Proof of Upload) immediately. It requires no permission to exist.
- **Discovery**: Publishes a DID Document with a `didcomm` service endpoint.

#### Layer 2: Secure Communication (The "Handshake")
- **Standard**: DIDComm Messaging v2.0 (DIF)
- **Behavior**: Engines talk to each other (and to the CLI) via encrypted JSON messages.
- **Flow**: `CLI` → `Connect Request` → `Engine`
- **Federation Flow**: `Solo Engine` → `Request Accreditation` → `OriginVault Network Node`

#### Layer 3: Trust & Accreditation (The "Namespace")
- **Standard**: W3C Verifiable Credentials 2.0 + ToIP Trust Registry Protocol
- **Pattern**: Cheqd rTAO (Root Trusted Accreditation Organization)
- **Behavior**: "Joining a Namespace" means receiving a specific VC (`TrustAnchorCredential`) from that Namespace's Governance DID.
- **Verification**: When a third party sees a PoU signed by your Solo Engine, they check:
  1. Is the signature valid? (Yes, math works)
  2. Is this issuer accredited? (Checks for the `TrustAnchorCredential` from OriginVault)

#### Layer 4: Discovery & Governance (The "Network")
- **Standard**: DID Resolution & DID-Linked Resources (Cheqd/Cosmos)
- **Behavior**: The "Namespace" publishes a list of active nodes (or a revocation list) on-chain or on IPFS, linked to their DID.
- **Flexible Trust**: Verifiers can choose which "Root DIDs" (Namespaces) they trust.

### The rTAO Model

**Root Trusted Accreditation Organization (rTAO)**: The Governance Authority for a Namespace.

- **Role**: Issues the **Root Authorization** (on-chain)
- **Definition**: Defines the "Constitution" of the network (e.g., "Nodes must run OVE v1.0+ and pass a domain check")
- **Tech**: A DID on Cheqd (`did:cheqd:mainnet:originvault`) with a published Governance Framework resource

**Trusted Accreditation Organization (TAO)**: Tier 1 nodes (major platforms or high-reputation solo nodes).

- **Who**: Major platforms (e.g., a News Alliance, an Art Collective) or high-reputation solo nodes
- **Credential**: They hold a **Verifiable Accreditation** issued by the OriginVault rTAO
- **Power**: They are delegated the right to accredit *others* (optional) or just issue high-value content credentials

**Solo Engines**: Tier 2 nodes (individual developers/creators).

- **Who**: Individual developers/creators running `ove init`
- **Credential**: They hold a **Verifiable Accreditation** from a Tier 1 TAO (or directly from Root)
- **Trust Signal**: When they sign a PoU, the verification chain looks like:
  1. `PoU` (signed by `did:web:luke`)
  2. `Accreditation VC` (issued to `did:web:luke` by `did:cheqd:originvault`)
  3. `Root Authorization` (on-chain for `did:cheqd:originvault`)

## Rationale

### Chain of Trust Discovery

A verifier doesn't need to know who "Luke" is. They just need to trust the **OriginVault rTAO**. Because Luke can present a chain linking him back to that Root, trust transitively flows to him.

### Revocation at Scale

If a solo engine goes rogue (starts signing deepfakes), you don't have to update every verifier. You simply **revoke their Accreditation VC** via the rTAO. The trust chain breaks instantly.

### Multiple Roots (Federation)

You can have multiple rTAOs:
- **OriginVault rTAO** (General creative content)
- **Journalism rTAO** (Strict news verification)
- **Enterprise rTAO** (Corporate document signing)

An OVE engine can hold accreditations from *all of them*.

### Developer Experience

Developers don't have to "sign up" for your SaaS. They *download the SaaS* and run it themselves. They own the keys, the data, and the DID. They only "connect" to you if they want the reputation boost of the OriginVault namespace.

## Consequences

### Positive

- **Sovereignty**: Solo engines are fully autonomous; federation is optional.
- **Scalability**: Adding a new node is a credential issuance, not infrastructure provisioning.
- **Flexibility**: Verifiers can choose which namespaces they trust.
- **Standards Compliance**: Aligns with ToIP and Cheqd DTC patterns.

### Negative

- **Complexity**: Trust chain resolution requires DID resolution and VC verification at multiple levels.
- **Latency**: Verifying a credential may require multiple DID/VC lookups.
- **Governance**: rTAOs must maintain active governance to prevent abuse.

## Implementation Notes

- **CLI Command**: `ove network join <namespace>` will initiate the accreditation flow.
- **Database**: `tenants` table already has `namespace_did` column (see `002-multi-tenant.sql`).
- **Future**: Epic 8 (Public Entity Resolver) will provide the discovery layer for this architecture.

## References

- **Trust over IP (ToIP)**: https://trustoverip.org/
- **Cheqd DTC**: https://docs.cheqd.io/product/studio/trust-registries/dtc/
- **W3C DID Core**: https://www.w3.org/TR/did-core/
- **DIDComm Messaging**: https://identity.foundation/didcomm-messaging/spec/

