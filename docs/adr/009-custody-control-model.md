# ADR 009: Custody and Control Model

## Status
Accepted

## Context
The traditional concept of "ownership" is legally complex and often misleading in digital contexts, especially when dealing with decentralized assets and multi-party rights. A binary "owner/not owner" model fails to capture nuanced relationships like:
- An artist who uploaded content (originator) vs. a platform holding it (custodian)
- A user who licensed content for specific use (viewing, remixing) vs. commercial exploitation
- Delegated rights management (e.g., an agent managing an artist's portfolio)

We need a data model that accurately reflects these relationships without hardcoding "ownership" into the database schema, which would limit flexibility and interoperability.

## Decision
We will adopt a **Custody + Control** model, where "ownership" is replaced by two distinct concepts expressed through Verifiable Credentials (VCs):

1.  **Custody**: Who "has" the entity (file, vault, data) at a specific point in time or over a duration.
    *   Represented by `CustodyCredential`.
    *   Types: `original_creator`, `licensed_holder`, `delegated`, `transferred`.
2.  **Control (Use Rights)**: What an entity is *allowed to do* with the asset.
    *   Represented by `UseRightsCredential`.
    *   Rights: `canView`, `canViewPrivate`, `canRedistribute`, `canCommercialize`, `canDelegate`.

**Database Implication**:
The database (`trust_records`, `entities`) will *not* have an `owner_id` column. Instead, it will track operational metadata like `controller_user_id` (for routing/billing) and `tenant_id`. Normative "ownership" truth is derived exclusively from the validity of the VCs presented.

## Consequences
### Positive
- **Flexibility**: Can model complex licensing, delegation, and multi-party custody scenarios naturally.
- **Privacy**: Custody/Rights VCs can be presented selectively (e.g., proving right to view without revealing identity).
- **Interoperability**: Aligns with W3C VC standards for verifiable claims rather than proprietary database flags.

### Negative
- **Complexity**: Querying "who owns this?" is no longer a simple SQL lookup; it requires VC verification and indexing.
- **Migration**: Existing "owner" concepts in APIs need to be mapped to this new model.

## References
- Epic 2 Plan: Phase 7 (VP Support)
- W3C Verifiable Credentials Data Model v1.1














