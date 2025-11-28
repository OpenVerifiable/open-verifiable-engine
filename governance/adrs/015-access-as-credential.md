# ADR 015: Access as Credential

**Status**: Accepted  
**Date**: 2025-01-27  
**Deciders**: Core Engineering Team  

## Context

Traditional access control systems use Role-Based Access Control (RBAC) with permissions stored in a database. For Epic 2 (Multi-Tenant Access), we need to decide how to represent and enforce access rights.

Options:
1. **Database RBAC**: Store roles/permissions in SQL tables, check on every request.
2. **JWT Claims**: Embed roles in JWT tokens (Logto already does this).
3. **Verifiable Credentials**: Issue VCs that represent access rights, verify via VP.

## Decision

We will use **Verifiable Credentials for Access Control** (replacing traditional RBAC).

### Core Concept

Access rights are represented as **Verifiable Credentials** held in a user's wallet (CLI or mobile). The Engine enforces access by verifying a **Verifiable Presentation (VP)** that contains the relevant `AccessCredential`.

### The Flow

1. **Issuance**: When a user creates a tenant (via Logto), the Engine automatically issues an `AccessCredential` VC.
   - **Subject**: User's DID
   - **Claims**: `tenantId`, `roles` (e.g., `admin`, `editor`), `capabilities` (e.g., `["upload", "verify"]`)

2. **Storage**: The user stores this credential in their wallet (CLI uses SDK's `SecureStorage`, mobile uses future wallet app).

3. **Presentation**: When making an API request, the user creates a VP containing the `AccessCredential` and signs it with their DID key.

4. **Verification**: The Engine's `unified-auth` middleware:
   - Verifies the VP signature
   - Extracts the `AccessCredential` from the VP
   - Validates that `credential.tenantId` matches the request context
   - Grants access based on `roles` and `capabilities`

### Schema

The `AccessCredential` schema (`packages/ove-schemas/schemas/auth/access-credential.json`):

```json
{
  "credentialSubject": {
    "id": "did:web:user",
    "tenantId": "patreon",
    "roles": ["admin"],
    "capabilities": ["upload", "verify", "delete"]
  }
}
```

## Rationale

### Alignment with Existing Architecture

We already use VCs for API keys (see `EPIC_2_COMPLETION_CHECKLIST.md` Phase 2). Extending this pattern to access control creates consistency.

### Portability

Access credentials can be moved between devices (CLI → Mobile) because they're standard VCs, not database rows.

### Selective Disclosure

Users can prove they have access to a tenant without revealing their user ID (zero-knowledge proofs via AnonCreds).

### Revocation

Access can be revoked by updating a StatusList2021, just like any other VC. No need to invalidate JWT tokens or update database rows.

### Federation

If a user has access to multiple tenants, they can present multiple `AccessCredential` VCs in a single VP, proving access to all of them in one request.

## Consequences

### Positive

- **Standards Compliance**: Uses W3C VC 2.0, compatible with the broader SSI ecosystem.
- **Privacy**: Zero-knowledge proofs allow access verification without revealing identity.
- **Portability**: Credentials can be exported/imported between wallets.
- **Consistency**: Same credential format for API keys, access rights, and content credentials.

### Negative

- **Complexity**: VP verification is more complex than simple JWT validation.
- **Latency**: VC verification requires DID resolution and signature checks.
- **Migration**: Existing JWT-based auth must be maintained for backward compatibility.

## Implementation

### Current Status

Per `EPIC_2_COMPLETION_CHECKLIST.md` Phase 2, we already support:
- VP-based authentication for API keys (`VP <base64>` header)
- `unified-auth.ts` middleware that verifies VPs

### Upgrades Needed

1. **Schema**: Create `access-credential.json` schema
2. **Issuance**: Add `issueAccessCredential()` to `TenantService`
3. **Middleware**: Enhance `unified-auth.ts` to extract `tenantId` from `AccessCredential` VCs
4. **CLI**: Implement `ove auth login` to request and store `AccessCredential`

## Alternatives Considered

1. **Database RBAC (Rejected)**: Would be simpler, but doesn't align with our VC-first architecture and prevents portability.

2. **JWT Claims Only (Rejected)**: Logto already provides JWT with `tenant_id`, but this doesn't support selective disclosure or portability.

3. **Hybrid (Accepted for Transition)**: We maintain JWT support for backward compatibility while adding VC-based access as the preferred method.

## References

- **Epic 2 Completion**: `workingDocs/EPIC_2_COMPLETION_CHECKLIST.md` Phase 2 (Authentication - API Key as AnonCred + VP)
- **Unified Auth**: `apps/server-cloud/src/middleware/unified-auth.ts`
- **VP Handler**: `packages/ove-vc/src/vp/presentation-handler.ts`
- **W3C VC 2.0**: https://www.w3.org/TR/vc-data-model-2.0/

