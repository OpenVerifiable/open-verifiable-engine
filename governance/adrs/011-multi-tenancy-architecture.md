# ADR 011: Multi-Tenancy Architecture

**Status**: Accepted  
**Date**: 2025-01-15  
**Deciders**: Core Engineering Team  

## Context

The OpenVerifiable Engine was originally designed as a single-tenant system. To support the "Platform of Platforms" vision (Epic 2), we need to allow multiple organizations (Patreon, Behance, Galleries) to run their own "namespaces" or "vaults" on shared infrastructure while maintaining strict data isolation and customizability.

Key requirements:
- **Data Isolation**: Tenant A cannot access Tenant B's records.
- **Custom Governance**: Tenant A might require "C2PA + Gov ID", while Tenant B only requires "Email Verified".
- **Custom Branding**: Tenant A's UI should look different from Tenant B's.

## Decision

We will implement **Logical Multi-Tenancy** with the following pillars:

1. **Database Level (Row-Level Security)**:
   - All tenant data lives in shared tables (`trust_records`, `entities`) but is tagged with `tenant_id`.
   - Postgres **Row-Level Security (RLS)** policies enforce isolation at the database engine level, preventing accidental leakage via application logic bugs.
   - `tenant_id` is automatically set via session variables (`app.current_tenant_id`) in the connection pool.
   - Implemented in `packages/ove-storage/src/migrations/002-multi-tenant.sql`

2. **Application Level (TenantContext Middleware)**:
   - Middleware extracts tenant ID from `X-Tenant-Id` header, auth context, or namespace DID.
   - Sets PostgreSQL session variables for RLS enforcement.
   - Implemented in `apps/server-cloud/src/middleware/tenant-context.ts`

3. **Policy Level (Trust Framework Registry)**:
   - Each tenant selects a `trust_framework_id` pointing to a configuration in the `trust_frameworks` table.
   - This config defines required credentials, allowed issuers, and validation logic.
   - Implemented in `packages/ove-storage/src/services/trust-framework-registry.ts`

4. **Presentation Level (OCA Overlays)**:
   - Branding and display rules are decoupled from data using **Overlays Capture Architecture (OCA)**.
   - Tenants configure an `ocaBundleId` in their metadata.
   - The `OCAOverlayEngine` applies these bundles dynamically to transform generic schemas into branded UIs.

## Consequences

### Positive:
- **Scalability**: Adding a new tenant is an `INSERT` operation, not infrastructure provisioning.
- **Security**: RLS provides a robust defense-in-depth against cross-tenant data leaks.
- **Customizability**: Separation of concerns (Governance vs. Branding vs. Data) allows deep customization without code changes.
- **Cost Efficiency**: Shared infrastructure reduces operational costs.

### Negative:
- **Query Complexity**: All queries must include tenant contexts; "global" admin queries require bypassing RLS explicitly.
- **Migration**: Existing data must be backfilled with a default `tenant_id`.
- **Performance**: RLS policies add a small overhead to every query.

## References
- PostgreSQL Row-Level Security: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- Implementation:
  - Migration: `packages/ove-storage/src/migrations/002-multi-tenant.sql`
  - Tenant Service: `packages/ove-storage/src/services/tenant-service.ts`
  - Trust Framework Registry: `packages/ove-storage/src/services/trust-framework-registry.ts`
  - Middleware: `apps/server-cloud/src/middleware/tenant-context.ts`














