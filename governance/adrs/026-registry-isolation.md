# ADR 026: Multi-Tenant Registry Isolation

**Status**: Accepted
**Date**: 2025-11-28
**Deciders**: Core Engineering Team

## Context

The Engine supports multi-tenancy (ADR-011), allowing multiple organizations to use the same instance. The User-Defined Trust Registry (ADR-016) allows defining lists of trusted issuers, schemas, and verifiers.

We need to ensure that:
1.  **Isolation**: Tenant A cannot modify or view Tenant B's private registries.
2.  **Sharing**: Tenants *can* optionally share registries (e.g., a "Global Trusted News" registry).
3.  **System Registries**: Some registries (e.g., System Root of Trust) are global and managed by the instance admin.

## Decision

We will implement **Row-Level Security (RLS)** policies (or application-level equivalent) based on the `ownerDid` field in the Registry service to enforce isolation.

### Architecture

1.  **Registry Ownership**:
    Every registry has an `ownerDid` and a `visibility` flag.
    -   `private`: Only accessible by `ownerDid`.
    -   `public`: Readable by anyone, writable by `ownerDid`.
    -   `system`: Readable by anyone, writable only by Admin DID.

2.  **Access Control Logic**:
    
    ```typescript
    // Can Read?
    if (registry.visibility === 'public' || registry.visibility === 'system') return true;
    if (registry.ownerDid === callerDid) return true;
    return false;

    // Can Write?
    if (registry.ownerDid === callerDid) return true;
    if (registry.visibility === 'system' && isAdmin(callerDid)) return true;
    return false;
    ```

3.  **Namespace Isolation**:
    Registry IDs will be namespaced to prevent collision and spoofing:
    -   Format: `did:cheqd:testnet:encoded-id` (DLR ID) or UUID if local.
    -   We treat the Registry itself as a resource owned by the DID.

4.  **Storage Layer**:
    In Postgres:
    ```sql
    CREATE TABLE registries (
      id UUID PRIMARY KEY,
      owner_did TEXT NOT NULL,
      visibility TEXT CHECK (visibility IN ('private', 'public', 'system')),
      ...
    );
    CREATE INDEX idx_registries_owner ON registries(owner_did);
    ```

### Multi-Tenant Policy Evaluation

When evaluating trust policies (ADR-021):
-   The context includes the `tenantDid`.
-   The Trust Policy Engine only loads registries where `ownerDid == tenantDid` OR `visibility == 'system'`.
-   This prevents a tenant from accidentally (or maliciously) trusting a registry they don't own or isn't global.

## Rationale

### Security
Strict isolation by `ownerDid` prevents cross-tenant data leaks and trust confusion.

### Collaboration
The `public` visibility flag enables the creation of shared "community" registries (e.g., a consortium of fact-checkers sharing a blocklist) without compromising write access.

### Simplicity
Using the DID as the identity primitive simplifies the model compared to introducing a separate "Tenant ID" concept, aligning with our Entity-Native Architecture (ADR-001).

## Consequences

### Positive
-   **Secure**: Prevents unauthorized access.
-   **Flexible**: Supports private, public, and system tiers.
-   **Aligned**: consistent with DID-based architecture.

### Negative
-   **Query Complexity**: All queries must filter by ownership/visibility.
-   **Management**: Admins need tools to manage system registries.

## References

-   **ADR-011**: Multi-Tenancy Architecture
-   **ADR-016**: User-Defined Trust Registries
-   **ADR-021**: Dynamic Registry-Based Trust Policy













