# ADR 043: Bluesky Connector API Key Auto-Configuration

**Status**: Accepted  
**Date**: 2025-01-15  
**Deciders**: Core Engineering Team  
**Related**: ADR-042 (Bluesky OAuth Integration), ADR-022 (Key Management)

## Context

The Bluesky connector requires an API key for calling the server-side client assertion endpoint during PAR and token exchange (see ADR-042). During provisioning:

1. System Admin API key is created and stored in Vault
2. Bluesky connector is configured via Logto
3. BUT: Connector config doesn't get the API key automatically
4. Result: PAR fails with "Client assertion required"

Users shouldn't need to manually configure `BLUESKY_ASSERTION_API_KEY` since `SYSTEM_ADMIN_API_KEY` already exists and has the necessary permissions.

## Decision

Automatically use `SYSTEM_ADMIN_API_KEY` from Vault for Bluesky connector's assertion endpoint when `BLUESKY_ASSERTION_API_KEY` is not explicitly set.

### Implementation

1. During provisioning, after API key creation, re-configure Bluesky connector
2. Configuration reads `SYSTEM_ADMIN_API_KEY` from Vault
3. Adds `assertionEndpoint` + `assertionApiKey` to connector config
4. Explicit `BLUESKY_ASSERTION_API_KEY` takes precedence if set

### Rationale

**Why reuse SYSTEM_ADMIN_API_KEY?**
- Already exists and properly secured in Vault
- Has necessary permissions (system admin level)
- No additional key management needed
- Follows principle of least privilege (can be scoped later)

**Why not require separate BLUESKY_ASSERTION_API_KEY?**
- Adds unnecessary complexity
- Same security level as system admin
- Can create separate key later if needed

## Consequences

### Positive

- ✅ Zero additional configuration required
- ✅ Works out of the box after `ove init`
- ✅ Uses existing secure key management (Vault)
- ✅ Can still override with `BLUESKY_ASSERTION_API_KEY` if needed
- ✅ Follows existing patterns (system admin API key)

### Negative

- ⚠️ System admin API key has broader permissions than needed
- ⚠️ Slight coupling between API key creation and Bluesky config

### Mitigation

- Future: Create dedicated Bluesky API key with narrower scope
- Document that `BLUESKY_ASSERTION_API_KEY` can override default

## Alternatives Considered

### 1. Create Separate Bluesky API Key
- **Rejected**: Adds complexity, same security level
- **Future**: Can implement once RBAC is more granular

### 2. Require Manual Configuration
- **Rejected**: Poor developer experience
- **Reason**: Should work automatically after `ove init`

### 3. Store Private Key in Connector Config
- **Rejected**: Security risk (Logto DB stores connector configs)
- **Reason**: Server-side assertion endpoint is more secure

## Testing

1. Unit tests verify fallback logic
2. Integration tests verify PAR succeeds with auto-configured key
3. Provisioning tests verify connector has assertion config after `ove init`

## References

- ADR-042: Bluesky OAuth Integration
- ADR-022: Key Management Architecture
- ADR-035: Logto Integration



