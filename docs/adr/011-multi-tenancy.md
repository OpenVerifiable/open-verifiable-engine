# ADR 011: Multi-Tenancy Architecture

## Status
Accepted

## Context
The OpenVerifiable Engine was originally designed as a single-tenant system. To support the "Platform of Platforms" vision (Epic 2), we need to allow multiple organizations (Patreon, Behance, Galleries) to run their own "namespaces" or "vaults" on shared infrastructure while maintaining strict data isolation and customizability.

Key requirements:
- **Data Isolation**: Tenant A cannot access Tenant B's records.
- **Custom Governance**: Tenant A might require "C2PA + Gov ID", while Tenant B only requires "Email Verified".
- **Custom Branding**: Tenant A's UI should look different from Tenant B's.

## Decision
We will implement **Logical Multi-Tenancy** with the following pillars:

1.  **Database Level (Row-Level Security)**:
    *   All tenant data lives in shared tables (`trust_records`, `entities`) but is tagged with `tenant_id`.
    *   Postgres **Row-Level Security (RLS)** policies enforce isolation at the database engine level, preventing accidental leakage via application logic bugs.
    *   `tenant_id` is automatically set via session variables (`app.current_tenant_id`) in the connection pool.

2.  **Policy Level (Trust Framework Registry)**:
    *   Each tenant selects a `trust_framework_id` pointing to a configuration in the `trust_frameworks` table.
    *   This config defines required credentials, allowed issuers, and validation logic.

3.  **Presentation Level (OCA Overlays)**:
    *   Branding and display rules are decoupled from data using **Overlays Capture Architecture (OCA)**.
    *   Tenants configure an `ocaBundleId` in their metadata.
    *   The `OCAOverlayEngine` applies these bundles dynamically to transform generic schemas into branded UIs.

## Consequences
### Positive
- **Scalability**: Adding a new tenant is an `INSERT` operation, not infrastructure provisioning.
- **Security**: RLS provides a robust defense-in-depth against cross-tenant data leaks.
- **Customizability**: Separation of concerns (Governance vs. Branding vs. Data) allows deep customization without code changes.

### Negative
- **Query Complexity**: All queries must include tenant contexts; "global" admin queries require bypassing RLS explicitly.
- **Migration**: Existing data must be backfilled with a default `tenant_id`.

## References
- `packages/ove-storage/src/migrations/002-multi-tenant.sql`
- `packages/ove-storage/src/services/tenant-service.ts`
- `packages/ove-storage/src/services/trust-framework-registry.ts`














