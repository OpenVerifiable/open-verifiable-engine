# ADR 021: Dynamic Registry-Based Trust Policy

**Status**: Accepted  
**Date**: 2025-01-28  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine's Trust Policy Engine (ADR-004) originally used hardcoded trust lists and static policy configurations. To support:
- **User-Defined Trust**: Users/tenants defining their own trust boundaries
- **Dynamic Policy Loading**: Policies that adapt based on registry context
- **Federated Governance**: Different trust policies for different governance frameworks
- **Registry Integration**: Trust policies that reference user-defined registries

We needed to integrate the Trust Policy Engine with the User-Defined Trust Registry system (ADR-016).

## Decision

We will implement **dynamic registry-based trust policy evaluation** by:
1. Adding `RegistryContext` to Trust Policy Engine
2. Making trust checks registry-aware (e.g., trusted signer checks)
3. Providing fallback to default policies when no registry context is provided
4. Enabling context-dependent policy evaluation in Risk Analyzer

### Architecture

1. **RegistryContext Interface**: Provides registry access to Trust Policy Engine
   ```typescript
   export interface RegistryContext {
     registryService?: {
       isSubjectInRegistry(ownerDid: string, registryType: string, subjectDid: string): Promise<boolean>;
       getEntries(registryId: string): Promise<Array<{ subjectDid: string; metadata?: Record<string, unknown> }>>;
     };
     ownerDid?: string;
     issuerRegistryId?: string;
     keyRegistryId?: string;
   }
   ```

2. **Trust Policy Engine Updates**: 
   - Constructor accepts optional `RegistryContext`
   - `isTrustedSigner()` method checks registries
   - `loadTrustedSigners()` fetches from registries
   - `setRegistryContext()` allows dynamic context updates

3. **Risk Analyzer Integration**:
   - Accepts `governanceContext` in `AnalysisContext`
   - Passes context to Trust Policy Engine
   - Falls back to hardcoded lists if no context (backward compatible)

4. **Backward Compatibility**:
   - Default behavior unchanged if no registry context
   - Hardcoded trust lists remain as fallback
   - Existing code continues to work

### Implementation

```typescript
// packages/ove-risk/src/trust-policy.ts
export class TrustPolicyEngine {
  private registryContext?: RegistryContext;

  constructor(registryContext?: RegistryContext) {
    this.registryContext = registryContext;
    // ... existing initialization
  }

  async isTrustedSigner(signerName: string): Promise<boolean> {
    if (!this.registryContext?.registryService || !this.registryContext.ownerDid) {
      return false; // Fallback to default
    }
    // Check registry...
  }

  setRegistryContext(context: RegistryContext): void {
    this.registryContext = context;
  }
}
```

```typescript
// packages/ove-risk/src/risk-analyzer.ts
export interface GovernanceContext {
  ownerDid?: string;
  issuerRegistryId?: string;
  keyRegistryId?: string;
  registryService?: RegistryService;
}

export interface AnalysisContext {
  // ... existing fields
  governanceContext?: GovernanceContext;
}

// In analyze() method:
const provenanceQuality = await this.assessProvenanceQuality(
  c2paInfo,
  context?.governanceContext
);
```

## Rationale

### User Sovereignty

- **User-Defined Trust**: Users control their own trust lists
- **Flexible Policies**: Different users can have different trust criteria
- **No Hardcoding**: Trust lists come from user-defined registries

### Federated Governance

- **Context-Dependent**: Policies adapt based on governance framework
- **Registry-Driven**: Trust decisions based on registry entries
- **Multi-Tenant**: Each tenant can have different trust policies

### Backward Compatibility

- **Fallback Support**: Default behavior if no registry context
- **Gradual Migration**: Can migrate from hardcoded to registry-based
- **No Breaking Changes**: Existing code continues to work

### Extensibility

- **Dynamic Loading**: Policies can change without code changes
- **Registry Types**: Supports multiple registry types (issuer, key, schema)
- **Future-Proof**: Can add new registry types without policy engine changes

## Consequences

### Positive

- **Flexibility**: Policies adapt to user/tenant context
- **User Control**: Users define their own trust boundaries
- **Federation**: Supports federated trust networks
- **Extensibility**: Easy to add new registry types
- **Backward Compatible**: Existing code continues to work

### Negative

- **Complexity**: More complex than hardcoded lists
- **Performance**: Registry lookups add latency (mitigated by caching)
- **Dependency**: Requires registry service availability
- **Migration**: Need to migrate existing hardcoded lists to registries

## Implementation Details

### Registry Service Integration

```typescript
// packages/ove-storage/src/services/registry-service.ts
export class RegistryService {
  async isSubjectInRegistry(
    ownerDid: string,
    registryType: RegistryType,
    subjectDid: string
  ): Promise<boolean>
  
  async getEntries(registryId: string): Promise<RegistryEntry[]>
}
```

### Trust Policy Evaluation Flow

1. **Context Setup**: Risk Analyzer receives `governanceContext`
2. **Policy Engine**: Trust Policy Engine loads registry context
3. **Trust Check**: `isTrustedSigner()` checks registry
4. **Fallback**: If no registry context, uses default behavior
5. **Result**: Trust decision returned to Risk Analyzer

### Migration Path

1. **Phase 1**: Registry system in place, fallback to hardcoded lists
2. **Phase 2**: Migrate system registries (trusted signers) to registries
3. **Phase 3**: Users create their own registries
4. **Phase 4**: Remove hardcoded lists (optional, keep as ultimate fallback)

## Alternatives Considered

1. **Hardcoded Lists Only**
   - **Rejected**: Doesn't support user-defined trust or federation

2. **Separate Policy Engine Per Tenant**
   - **Rejected**: Too complex, doesn't scale

3. **Configuration Files**
   - **Rejected**: Not dynamic, doesn't support user-defined trust

4. **External Policy Service**
   - **Deferred**: Could add later, registries provide sufficient flexibility

## References

- **ADR-004**: Trust Policy Engine (original design)
- **ADR-016**: User-Defined Trust Registries (registry system)
- **Implementation**: 
  - `packages/ove-risk/src/trust-policy.ts`
  - `packages/ove-risk/src/risk-analyzer.ts`
  - `packages/ove-storage/src/services/registry-service.ts`
- **Related ADRs**: ADR-004 (Trust Policy Engine), ADR-016 (User-Defined Trust Registries), ADR-011 (Multi-Tenancy)













