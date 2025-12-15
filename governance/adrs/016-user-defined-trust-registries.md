# ADR 016: User-Defined Trust Registries

**Status**: Accepted  
**Date**: 2025-01-28  
**Deciders**: Core Engineering Team  

## Context

The OpenVerifiable Engine currently uses hardcoded trust lists (e.g., `TRUSTED_SIGNERS` in `RiskAnalyzer`) and system-wide trust frameworks. To support the vision of "users as their own roots of trust" and enable federated governance, we need a flexible registry system where:

1. **Users/Tenants can define their own registries** (e.g., "My Trusted Photographers", "FPP Official Schemas")
2. **Registries are generic** (same data model for issuers, keys, schemas, content)
3. **Governance is unique** (each registry has its own rules for what gets in)
4. **System registries govern the engine itself** (Engine Identity, Plugins, Apps, API Keys)

This aligns with ToIP principles where governance frameworks operate at different stack levels, and each ecosystem can define its own trust boundaries.

## Decision

We will implement a **Generic Registry Model** with the following architecture:

### Core Data Model

1. **`registries` Table**: Container for any type of registry
   - `id`: UUID primary key
   - `owner_did`: DID of the user/tenant/vault that owns this registry
   - `type`: Enum ('issuer', 'key', 'schema', 'content', 'plugin', 'app', 'engine', 'api')
   - `name`: Human-readable name (e.g., "Luke's Trusted Photographers")
   - `governance_framework_id`: Link to `trust_frameworks` table (defines entry rules)
   - `metadata`: JSONB for registry-specific config (e.g., public endpoint, DLR reference)
   - `status`: Enum ('active', 'revoked', 'archived')
   - `created_at`, `updated_at`: Timestamps

2. **`registry_entries` Table**: Individual entries in a registry
   - `id`: UUID primary key
   - `registry_id`: Foreign key to `registries`
   - `subject_did`: DID or identifier of the entry (e.g., issuer DID, key ID, schema ID)
   - `metadata`: JSONB for entry-specific data (e.g., public key, allowed credential types, permissions)
   - `status`: Enum ('active', 'revoked', 'pending')
   - `added_by_did`: DID of who added this entry
   - `created_at`, `updated_at`: Timestamps

### Registry Types

**User-Defined Registries:**
- **Issuer Registry**: "I trust credentials from these DIDs"
- **Key Registry**: "These are my signing keys" (auto-populated from KeyManager)
- **Schema Registry**: "I recognize these schemas" (can reference external schemas)
- **Content Registry**: "These assets are verified" (links to TrustRecords)
- **Rights Registry**: "These assets have Forward Permissions" (Epic 10)

**System Governance Registries:**
- **Engine Identity Registry**: Valid OVE instances in federated network
- **Tenant/User Registry**: Valid tenants and their plan tiers
- **Plugin Registry**: Authorized plugins and services
- **App Registry**: Frontend apps authorized to use the engine
- **API Registry**: API keys and their scopes (extends existing `apiKey` table)

### Governance Model

Each registry links to a `trust_frameworks` entry that defines:
- **Entry Rules**: What credentials/evidence are required to add an entry
- **Validation Rules**: How entries are validated (e.g., "Must have PhotographerAccreditation VC")
- **Scoring Rules**: How entries contribute to trust scores (policy-driven)

This separates **Registry** (the container) from **Governance** (the rules), allowing the same registry type to have different governance across tenants.

## Rationale

### Alignment with ToIP Principles

- **Layer 2/3 Separation**: Registries operate at Layer 2 (governance), while entries are Layer 3 (credentials/artifacts)
- **Federated Trust**: Each user/tenant is their own root of trust
- **Transitive Trust**: Registry entries can reference other registries (e.g., "I trust anyone in Registry X")

### Flexibility

- **Generic Model**: Same tables work for issuers, keys, schemas, content
- **User Control**: Users define their own trust boundaries
- **System Control**: Engine operator maintains system registries

### Extensibility

- **New Registry Types**: Add new types without schema changes
- **Custom Governance**: Each registry can have unique entry/validation rules
- **Plugin Integration**: Plugins can create their own registries

## Consequences

### Positive

- **User Sovereignty**: Users control their own trust lists
- **Federation Ready**: Registries can be published as DLRs on Cheqd
- **Policy-Driven**: Risk analysis becomes context-dependent ("valid according to Alice's rules")
- **Scalable**: Supports both single-tenant and multi-tenant deployments

### Negative

- **Complexity**: Risk analysis must now consider multiple registries
- **Performance**: Registry lookups add latency (mitigated by caching)
- **Migration**: Existing hardcoded lists must be migrated to registries

## Implementation

### Phase 1: Data Model
- Create `registries` and `registry_entries` tables
- Add indexes for common queries (owner_did, type, subject_did)
- Enable RLS for tenant isolation

### Phase 2: Service Layer
- Create `RegistryService` in `ove-storage` (similar to `TrustFrameworkRegistry`)
- Methods: `createRegistry()`, `addEntry()`, `getEntries()`, `validateEntry()`

### Phase 3: Integration
- Refactor `TrustPolicyEngine` to load policies from registries
- Update `RiskAnalyzer` to accept `governanceContext` (registry IDs)
- Auto-register keys in user's Key Registry when generated

### Phase 4: System Registries
- Seed system registries during `ove init`:
  - Engine Identity Registry (self-registration)
  - Plugin Registry (empty, populated by plugin installation)
  - App Registry (populated from Logto apps)

### Phase 5: API & Discovery
- Add REST endpoints: `GET /api/v1/registries/:did`, `GET /api/v1/registries/:id/entries`
- Publish registry DIDs as DLRs on Cheqd for global discovery

## Alternatives Considered

1. **Separate Tables Per Type (Rejected)**: Would require schema changes for each new type
2. **Hardcoded Lists (Current State)**: Doesn't support user-defined trust or federation
3. **External Registry Service (Deferred)**: Could add later for global registry federation

## References

- **ToIP Governance Metamodel**: Trust registries as Layer 2 governance artifacts
- **ADR-011**: Multi-Tenancy Architecture (tenant isolation patterns)
- **ADR-012**: Federated Trust Network (cross-namespace trust)
- **Epic 2**: Tenant Access Policies (trust framework integration)
- **Epic 7**: Producer Vaults (vaults as registry owners)













