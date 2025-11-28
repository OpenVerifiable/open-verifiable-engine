# ADR 001: Entity-Native Architecture

**Status**: Accepted  
**Date**: 2025-11-22  
**Deciders**: Core Engineering Team  

## Context

The legacy OriginVault codebase used domain-specific terminology like "Vaults," "Creators," and "Platforms" to describe different types of storage containers and identities. As we build the Open Verifiable Engine to be a neutral, sovereign trust machine that can serve multiple tenants (including OriginVault as one tenant), we needed a more generic abstraction.

## Decision

We adopt an **Entity-Native Architecture** where all containers, personas, groups, and storage endpoints are modeled as generic "Entities" with DIDs.

### Key Principles:
1. **Entity as the Universal Primitive**: An Entity is anything with a DID (Decentralized Identifier) that can hold credentials, store assets, or participate in trust relationships.
2. **Type Taxonomy**: Entities are typed as `storage`, `persona`, or `group` rather than using product-specific labels.
3. **Terminology Migration**:
   - `vaultId` → `entityId`
   - `Vault` → `Entity (type: storage)`
   - `Creator` → `Entity (type: persona)`
   - `Platform` → `Entity (type: group)`

### Schema Example:
```typescript
export const EntitySchema = z.object({
  did: z.string(),
  controllerDid: z.string(),
  type: z.enum(['storage', 'persona', 'group'])
});
```

### TrustRecord Example:
```typescript
export const TrustRecordSchema = z.object({
  id: z.string().uuid(),
  assetHash: z.string(),
  entityId: z.string().nullable().optional(), // Generic entity reference
  metadata: z.record(z.any()).optional(),
  ...
});
```

## Consequences

### Positive:
- **Multi-Tenancy**: The engine can serve any application without imposing domain-specific concepts.
- **Interoperability**: Other projects can reuse the engine without renaming concepts.
- **Clarity**: "Entity" is a clear, neutral term that maps well to W3C standards (DIDs, VCs).

### Negative:
- **Migration Burden**: Existing OriginVault code must be refactored to use `entityId` instead of `vaultId`.
- **Learning Curve**: New developers must understand the abstraction rather than relying on familiar domain terms.

## References
- W3C DID Specification: https://www.w3.org/TR/did-core/
- OriginVault Legacy Schema: `ov-content-manager/packages/ov-storage`



