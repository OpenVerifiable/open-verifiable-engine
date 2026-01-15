# Code Domain Migration Plan

**Date:** 2025-12-28  
**Purpose:** Actionable steps to separate OVE infrastructure from OriginVault business logic

## Overview

This plan outlines the migration of OriginVault-specific business logic from the OpenVerifiable Engine repository to a separate OriginVault repository, ensuring OVE remains a pure infrastructure layer.

## Migration Goals

1. **Separate Concerns**: OVE = infrastructure, OriginVault = business logic
2. **Maintain Functionality**: No breaking changes during migration
3. **Clear Dependencies**: OriginVault depends on OVE packages (npm)
4. **Preserve History**: Git history preserved where possible

---

## Phase 1: Preparation (1-2 days)

### 1.1 Create OriginVault Repository Structure

```bash
# Create new OriginVault repository
mkdir OriginVault
cd OriginVault
git init

# Create package structure
mkdir -p packages/{ov-patreon,ov-vault-manager,ov-payments,ov-creator-identity,ov-pipeline}
mkdir -p apps/{originvault-api,originvault-web}
mkdir -p docs/platform-integration

# Initialize package.json
npm init -y
# Add OVE dependencies
```

### 1.2 Document Current Dependencies

- List all files that reference Patreon, vaults, payments, creator-specific features
- Create dependency graph
- Identify breaking points

### 1.3 Create Migration Branch

```bash
git checkout -b migrate/originvault-separation
```

---

## Phase 2: Move Clear Business Logic (3-5 days)

### 2.1 Move Patreon Integration (EPIC 2)

**Source**: `apps/server-cloud/src/services/patreon/`  
**Destination**: `OriginVault/packages/ov-patreon/src/`

**Steps**:
1. Create `OriginVault/packages/ov-patreon/package.json`
2. Copy Patreon service files
3. Update imports to use `@ove/*` packages
4. Move `apps/server-cloud/src/routes/patreon-webhook.ts` → `OriginVault/apps/originvault-api/routes/`
5. Update OVE to remove Patreon references
6. Add OVE packages as dependencies in OriginVault

**Files to Move**:
```
apps/server-cloud/src/services/patreon/
├── oauth.ts          → OriginVault/packages/ov-patreon/src/oauth.ts
├── campaign.ts       → OriginVault/packages/ov-patreon/src/campaign.ts
└── index.ts          → OriginVault/packages/ov-patreon/src/index.ts

apps/server-cloud/src/routes/patreon-webhook.ts
└── → OriginVault/apps/originvault-api/routes/patreon.ts
```

**Dependencies to Add in OriginVault**:
```json
{
  "dependencies": {
    "@ove/engine-core": "^1.0.0",
    "@ove/storage": "^1.0.0",
    "@ove/vc": "^1.0.0"
  }
}
```

### 2.2 Move Payment Integration (EPIC 3)

**When EPIC 3 is implemented**, move to:
- `OriginVault/packages/ov-x402/` (X.402 protocol)
- `OriginVault/packages/ov-payments/` (USDC payment processing)

### 2.3 Move Creator Identity Workflows (EPIC 6)

**When EPIC 6 is implemented**, move to:
- `OriginVault/packages/ov-creator-identity/` (identity provider integrations, creator workflows)
- Keep VPC schemas in OVE (generic)

---

## Phase 3: Split Mixed Components (5-7 days)

### 3.1 Split server-cloud Routes

**Keep in OVE** (`apps/server-cloud/src/routes/`):
- `api.ts` - Generic API metadata
- `evidence.ts` - Generic verification
- `signing.ts` - Generic C2PA signing
- `schemas.ts` - Generic schema registry
- `registries.ts` - Generic trust registry

**Move to OriginVault** (`OriginVault/apps/originvault-api/routes/`):
- `patreon-webhook.ts` → `patreon.ts`
- `tenant-membership.ts` → `tenant-membership.ts`
- `tenants.ts` → `tenants.ts`
- `content.ts` → `content.ts` (if creator-specific)

**Update OVE server-cloud**:
- Remove creator-specific route registrations
- Keep generic routes only

### 3.2 Split put-web Frontend

**Keep in OVE** (`apps/put-web/src/`):
- `pages/VerifyPage.tsx` - Generic verification
- `pages/VerifyInputPage.tsx` - Generic verification input
- `components/VerificationResult.tsx` - Generic result display
- `components/RiskBadge.tsx` - Generic risk display

**Move to OriginVault** (`OriginVault/apps/originvault-web/src/`):
- Future: `pages/MyVault.tsx`
- Future: `pages/EarningsPage.tsx`
- Future: `pages/PatreonVaultPage.tsx`
- Future: `components/vault/` directory

**Rename OVE app**:
- Consider renaming `put-web` → `ove-verify-web` to reflect generic nature

---

## Phase 4: Vault Infrastructure Decision (2-3 days)

### 4.1 Decision: Vault Manager Location

**Option A: OVE (Generic)**
- Vault manager as generic storage organization
- Any platform can use vault structure
- **Pros**: Reusable, generic
- **Cons**: May include creator-specific concepts

**Option B: OriginVault (Creator-Specific)**
- Vault manager as creator business logic
- **Pros**: Clear separation, creator-focused
- **Cons**: Less reusable

**Recommendation**: **Option B** - Creator vaults are business logic. Generic storage abstractions already exist in `ove-storage`.

### 4.2 Implement Vault Manager

**If Option B (OriginVault)**:
1. Create `OriginVault/packages/ov-vault-manager/`
2. Implement VaultFactory, VaultIntegrityService
3. Use `@ove/storage` for storage operations
4. Use `@ove/vc` for DID operations

**If Option A (OVE)**:
1. Create `packages/ove-vault-manager/`
2. Keep generic, no creator-specific concepts
3. OriginVault extends for creator-specific features

---

## Phase 5: Update Dependencies (2-3 days)

### 5.1 Publish OVE Packages to npm

```bash
# In open-verifiable-engine/
cd packages/ove-engine-core
npm publish --access public

cd ../ove-vc
npm publish --access public

# ... publish all OVE packages
```

### 5.2 Update OriginVault Dependencies

```json
// OriginVault/package.json
{
  "dependencies": {
    "@ove/engine-core": "^1.0.0",
    "@ove/vc": "^1.0.0",
    "@ove/risk": "^1.0.0",
    "@ove/c2pa": "^1.0.0",
    "@ove/storage": "^1.0.0",
    "@ove/schemas": "^1.0.0"
  }
}
```

### 5.3 Update Imports in OriginVault

```typescript
// Before (in OVE)
import { Engine } from '../../../packages/ove-engine-core';
import { VaultManager } from '../services/vault-manager';

// After (in OriginVault)
import { Engine } from '@ove/engine-core';
import { VaultManager } from '@originvault/vault-manager';
```

---

## Phase 6: Testing & Validation (3-5 days)

### 6.1 Unit Tests

- Update test imports
- Ensure all tests pass in both repos
- Add integration tests for OVE → OriginVault interaction

### 6.2 Integration Tests

- Test OriginVault using OVE packages
- Verify no circular dependencies
- Test npm package installation

### 6.3 E2E Tests

- Full workflow: Upload → Verify (OVE)
- Full workflow: Upload → Vault → Patreon (OriginVault)
- Verify both work independently

---

## Phase 7: Documentation Updates (1-2 days)

### 7.1 Update README Files

- OVE README: Focus on infrastructure, developer tools
- OriginVault README: Focus on creator features, business logic

### 7.2 Update Epic Documentation

- Update `ALL_EPICS_COMBINED.md` with domain classifications
- Add links to implementation audits
- Document migration decisions

### 7.3 Create Developer Guides

- OVE: "How to build on OpenVerifiable"
- OriginVault: "How to use OriginVault as a creator"

---

## Migration Checklist

### Immediate Actions

- [ ] Create OriginVault repository structure
- [ ] Document all Patreon references
- [ ] Create migration branch
- [ ] **Decision**: Vault manager location (OVE vs OriginVault)

### Phase 2: Move Business Logic

- [ ] Move Patreon services to OriginVault
- [ ] Move Patreon webhook route to OriginVault
- [ ] Update OVE to remove Patreon code
- [ ] Test Patreon integration in OriginVault

### Phase 3: Split Mixed Components

- [ ] Split server-cloud routes (generic vs creator)
- [ ] Split put-web frontend (generic vs creator)
- [ ] Update route registrations
- [ ] Test both apps independently

### Phase 4: Vault Infrastructure

- [ ] Implement vault manager (location TBD)
- [ ] Create vault schemas
- [ ] Implement vault DID creation
- [ ] Test vault operations

### Phase 5: Dependencies

- [ ] Publish OVE packages to npm
- [ ] Update OriginVault package.json
- [ ] Update all imports
- [ ] Verify no circular dependencies

### Phase 6: Testing

- [ ] Run all unit tests
- [ ] Run integration tests
- [ ] Run E2E tests
- [ ] Verify both repos work independently

### Phase 7: Documentation

- [ ] Update README files
- [ ] Update epic documentation
- [ ] Create developer guides
- [ ] Document migration decisions

---

## Risk Mitigation

### Risk: Breaking Changes

**Mitigation**:
- Maintain backward compatibility during migration
- Use feature flags if needed
- Gradual migration (not all at once)

### Risk: Circular Dependencies

**Mitigation**:
- OVE packages have no dependencies on OriginVault
- OriginVault depends on OVE via npm (one-way)
- Clear dependency graph

### Risk: Lost Functionality

**Mitigation**:
- Comprehensive testing at each phase
- E2E tests verify full workflows
- Code review for each migration step

---

## Success Criteria

1. ✅ OVE repository contains only generic infrastructure
2. ✅ OriginVault repository contains only business logic
3. ✅ No circular dependencies
4. ✅ All tests pass in both repos
5. ✅ Documentation updated
6. ✅ Clear separation of concerns
7. ✅ OVE packages published to npm
8. ✅ OriginVault uses OVE as dependency

---

## Timeline Estimate

- **Phase 1**: 1-2 days
- **Phase 2**: 3-5 days
- **Phase 3**: 5-7 days
- **Phase 4**: 2-3 days
- **Phase 5**: 2-3 days
- **Phase 6**: 3-5 days
- **Phase 7**: 1-2 days

**Total: 17-27 days (3.5-5.5 weeks)**

---

## Next Steps

1. **Review and approve this migration plan**
2. **Make vault manager location decision** (critical blocker)
3. **Create OriginVault repository**
4. **Begin Phase 1: Preparation**













