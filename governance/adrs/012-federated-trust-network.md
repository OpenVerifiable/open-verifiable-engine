# ADR 012: Federated Trust Network & Service Economy

## Status
Draft

## Context
OpenVerifiable Engine (OVE) nodes are currently designed as independent, sovereign "Trust Anchors." While this provides autonomy, it lacks a structured way to:
1.  Establish transitive trust between nodes (Federation).
2.  Standardize how nodes join and leave trust networks.
3.  Enable a "Service Economy" where nodes can monetize specialized capabilities (signing, AI analysis, storage) via standardized interfaces.

We need an architecture that supports both **Solo Engines** (independent trust) and **Federated Namespaces** (shared trust), aligned with the Cheqd Decentralized Trust Chain (DTC) model and W3C standards.

## Decision

We will implement a **Federated Trust Network** architecture based on the **Trust over IP (ToIP)** stack, enabling OVE nodes to act as sovereign Service Providers within a Decentralized Trust Chain.

### 1. The Federation Model: "Federated Namespaces"
We adopt the **Cheqd DTC (Decentralized Trust Chain)** pattern:

*   **Root of Trust (rTAO)**: A Governance DID (e.g., `did:cheqd:originvault`) that issues the "Root Authorization." This defines the network's constitution.
*   **Trust Anchor (TAO)**: A highly trusted node (e.g., a media alliance, enterprise, or specialized service provider) holding a **Verifiable Accreditation** from the Root.
*   **Leaf Node (Solo Engine)**: An individual OVE instance (`did:web` or `did:cheqd`) holding an accreditation from a TAO or the Root.

**Key Mechanism**: "Joining a Network" means obtaining a `TrustAnchorCredential` from that network's Governance DID.

### 2. The Service Economy: "Trust as a Service"
OVE nodes will expose specialized capabilities as monetizable services, creating a decentralized marketplace.

*   **Service Credential**: Providers issue a `ServiceCapabilityCredential` describing their offering (e.g., "DeepFakeDetector v2", "C2PASigner").
*   **Payment**: Services are gated via **x402** (Lightning/Stripe/Cheqd) payment protocols.
*   **Attribution**:
    *   Every service execution is cryptographically signed by the provider's DID.
    *   The resulting Evidence Report (ERR) explicitly lists the service chain using **W3C PROV-O**.
    *   This allows verifiers to assess trust based on *who* performed the analysis (e.g., "Risk Check by Renowned Lab" vs. "Risk Check by Anon Node").

### 3. Technical Implementation

#### Layer 1: Identity & Discovery
*   **Standard**: W3C DID Core 1.0.
*   **Implementation**: Every `ove init` generates a DID.
*   **Discovery**: DID Documents include `service` endpoints for `didcomm` and `ove-service`.

#### Layer 2: Secure Communication
*   **Standard**: DIDComm Messaging v2.0.
*   **Implementation**: All inter-node communication (requesting service, delivering results) happens via encrypted DIDComm messages.

#### Layer 3: Trust & Accreditation
*   **Standard**: W3C Verifiable Credentials 2.0 + ToIP Trust Registry.
*   **Implementation**:
    *   **Governance**: Cheqd DID-Linked Resources store the "Authorized Issuer List."
    *   **Verification**: OVE Engine checks for valid `TrustAnchorCredential` chains when ingesting external evidence.

#### Layer 4: Service Attribution
*   **Standard**: W3C PROV-O mapped to C2PA Actions.
*   **Implementation**:
    ```json
    {
      "action": "ove.risk_analysis",
      "actor": "did:web:ai-service.com",
      "attribution": "Verified by AI Service Node",
      "proof": { ... }
    }
    ```

## Consequences

### Positive
*   **Network Effects**: Allows OVE to grow from a tool into a platform/ecosystem.
*   **Monetization**: Enables a business model for node operators beyond just "hosting."
*   **Flexible Trust**: Verifiers can choose which "Roots" (Namespaces) they respect.
*   **Standardization**: Aligns with global SSI/ToIP standards, aiding enterprise adoption.

### Negative
*   **Complexity**: Adds significant overhead to the trust logic (chain traversal, accreditation checks).
*   **Latency**: verifying service chains adds network hops.
*   **Governance**: Requires active management of the Root DID and Accreditation rules.

## References
*   Cheqd Trust Registry / DTC Specification
*   Trust over IP (ToIP) Architecture V2
*   W3C PROV-O













