# ADR 025: Selective Disclosure Implementation Phases

**Status**: Accepted
**Date**: 2025-11-28
**Deciders**: Core Engineering Team

## Context

Selective Disclosure (SD) allows a holder to reveal only a subset of claims in a Verifiable Credential to a verifier, preserving privacy.

For the Proof of Upload (PoU) use case, we store sensitive metadata (EXIF, pHash, detection signals) that should not be public by default. However, a verifier might need to see *some* of this evidence to trust the asset.

Full Zero-Knowledge Proof (ZKP) based selective disclosure (e.g., AnonCreds, BBS+) adds significant complexity and performance overhead. We need a pragmatic path to support SD that balances privacy, implementation cost, and standard compliance.

## Decision

We will implement Selective Disclosure in two distinct phases.

### Phase 1: "Poor Man's" Selective Disclosure (SD-JWT / Split Model)
**Target**: Initial Release (MVP)

In this phase, we achieve SD through architectural separation rather than cryptographic magic.

1.  **Credential Structure**:
    The PoU VC contains only public claims (Timestamp, Asset Hash, Size, basic flags).
    It contains a reference (`evidenceRef`) to an encrypted Evidence Package (ADR-019).

2.  **Disclosure Mechanism**:
    -   **Default**: Holder presents PoU VC. Verifier sees only public info.
    -   **Selective**: If Verifier requests evidence (e.g., "Show me EXIF data"), Holder retrieves the Evidence Package, decrypts it, and provides the specific fields requested, possibly signed as a new derived presentation or simply providing the data alongside the original VC.
    
    *Refinement (SD-JWT)*: We can issue the credential as an SD-JWT where sensitive fields are salt-hashed. The holder can selectively release the salts/values.

    **Decision**: For MVP, we will use the **Split Model** (Public VC + Private Evidence Package) described in ADR-019.

### Phase 2: Cryptographic Selective Disclosure (AnonCreds / BBS+)
**Target**: Post-MVP (Future)

Once the ecosystem matures (specifically `credo-ts` support and performance), we will migrate to:

1.  **AnonCreds v2 / BBS+ Signatures**:
    -   The VC contains all claims (public and private).
    -   Issuer signs with a ZK-capable scheme (CL-Signatures or BBS+).
    -   Holder generates a ZK proof derived from the VC, revealing only requested attributes.

2.  **Migration**:
    -   The schema will map 1:1 to the Phase 1 data model.
    -   We will support dual-issuance (Standard JWT VC + AnonCreds) during transition.

## Rationale

### Complexity vs. Value
Implementing full ZK-based SD now introduces high complexity (schema definitions, revocation registries, heavy crypto libraries) for a feature (detailed evidence inspection) that is a secondary use case compared to the primary "Is this content authentic?" check.

### Standardization
SD-JWT (IETF draft) and ECDSA-SD (W3C) are emerging standards but tooling is still evolving. The "Split Model" (ADR-019) is robust, simple to implement with standard crypto (AES/Ed25519), and provides 80% of the value (privacy protection).

## Consequences

### Positive
-   **Faster Time-to-Market**: Phase 1 is significantly simpler to build.
-   **Privacy**: Sensitive data is encrypted at rest and not in the public VC.
-   **Flexibility**: Can upgrade to ZK schemes later without changing the core data model.

### Negative
-   **Verification Friction (Phase 1)**: Verifying evidence requires an extra step (fetch/decrypt) compared to a single ZK proof verification.
-   **Linkability (Phase 1)**: The public VC (and its ID) is revealed even if evidence is selective, potentially allowing correlation. ZK proofs can prove properties without revealing the credential ID.

## References

-   **ADR-019**: Evidence Storage & Selective Disclosure Model
-   **SD-JWT Specification**: https://datatracker.ietf.org/doc/html/draft-ietf-oauth-selective-disclosure-jwt
-   **AnonCreds**: https://hyperledger.github.io/anoncreds-spec/













