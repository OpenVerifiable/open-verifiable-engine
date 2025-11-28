# Migration Execution Checklist

**Quick reference for day-to-day execution**

---

## Phase 1: SDK Cleanup ✅

### Delete Non-Core Modules
- [ ] `rm -rf open-verifiable-id-sdk/src/core/carbon`
- [ ] `rm -rf open-verifiable-id-sdk/src/core/biometric`
- [ ] `rm -rf open-verifiable-id-sdk/src/core/package-signer`
- [ ] `rm open-verifiable-id-sdk/src/utils/bluetooth.ts`
- [ ] `rm open-verifiable-id-sdk/src/server/bluetooth-server.ts`

### Simplify Plugins
- [ ] `rm open-verifiable-id-sdk/src/core/plugins/license-manager.ts`
- [ ] `rm open-verifiable-id-sdk/src/core/plugins/security/sandbox.ts`
- [ ] `rm -rf open-verifiable-id-sdk/src/core/plugins/discovery`

### Update Exports
- [ ] Edit `open-verifiable-id-sdk/src/index.ts` - Remove deleted exports
- [ ] `cd open-verifiable-id-sdk && pnpm build`
- [ ] `cd open-verifiable-id-sdk && pnpm test`

---

## Phase 2: Engine DIDComm Migration ✅

### Audit Usage
- [x] `grep -r "@ove/didcomm" open-verifiable-engine/` → Document all files

### Update Imports
- [x] `apps/server-cloud/src/services/didcomm-service.ts` - Now uses SDK's `createDIDCommAgent`
- [x] `apps/server-cloud/src/middleware/didcomm.ts` - Updated imports
- [x] `apps/server-cloud/src/middleware/relationship.ts` - Uses SDK primitives
- [x] All test files in `apps/server-cloud/src/__tests__/` - Updated imports

### Replace Code
- [x] Replace `createDIDCommAgent` import - Now from `@openverifiable/open-verifiable-id-sdk`
- [x] Replace `generateKMSKey` import - Now local utility in `server-cloud/src/utils/kms-key.ts`
- [x] `@ove/didcomm` package now uses SDK primitives internally (verified)
- [x] `DIDCommManager` kept as domain-specific wrapper (uses SDK internally)

### Test
- [ ] `cd open-verifiable-engine && pnpm test`
- [ ] `cd apps/server-cloud && pnpm test`

### Package Status
- [x] `@ove/didcomm` verified to use SDK primitives (`createDIDCommAgent`, `RelationshipManager`)
- [x] Package kept as domain-specific wrapper (decision: keep as package, not internal service)

---

## Phase 3: CLI Unification ✅

### Migrate Commands
- [x] Commands already in unified CLI (`init.ts`, `services.ts`)
- [x] Commands copied to `engine/` directory for organization
- [x] Unified CLI has all engine commands working

### Update Imports
- [x] Commands use correct imports (verified)
- [x] Config imports working correctly

### Register Commands
- [x] Commands registered in unified CLI (`ove.ts`)
- [x] Top-level commands: `ove init`, `ove start`, `ove stop`, etc.
- [x] Identity commands: `ove identity:did:create`, etc.
- [x] Engine wrapper delegates to unified CLI

### Update Engine
- [x] Engine's `ove` wrapper delegates to unified CLI
- [x] `packages/ove-cli/bin/ove.ts` is a thin wrapper (kept for compatibility)
- [x] Engine root detection working via `OVE_ENGINE_ROOT` env var

### Package Status
- [x] `@ove/cli` package is now just a wrapper (delegates to unified CLI)
- [x] Can be kept for backward compatibility or removed later
- [x] All functionality in unified CLI

---

## Phase 4: Engine SDK Integration ✅

### Add SDK Dependency
- [ ] Edit `open-verifiable-engine/packages/ove-engine-core/package.json`
- [ ] Add `"@openverifiable/open-verifiable-id-sdk": "^0.0.2"`
- [ ] `cd open-verifiable-engine && pnpm install`

### Update Storage
- [ ] Edit `open-verifiable-engine/packages/ove-storage/src/adapters/postgres.ts`
- [ ] Import SDK's `PostgresStorageAdapter` or `IStorageAdapter`
- [ ] Extend or implement SDK interface

### Update VC Operations
- [ ] Edit `open-verifiable-engine/packages/ove-vc/src/local-signer.ts`
- [ ] Import SDK's `KeyManager` or `VeramoKeyOperations`
- [ ] Replace manual key operations

### Update Server
- [ ] Edit `apps/server-cloud/src/server.ts`
- [ ] Import SDK's `VeramoFactory`
- [ ] Replace Veramo setup with SDK factory

### Test
- [ ] `cd open-verifiable-engine && pnpm build`
- [ ] `cd open-verifiable-engine && pnpm test`
- [ ] `cd apps/server-cloud && pnpm test`

---

## Final Verification ✅

### Build All
- [ ] `cd open-verifiable-id-sdk && pnpm build`
- [ ] `cd open-verifiable-id-cli && pnpm build`
- [ ] `cd open-verifiable-engine && pnpm build`

### Test All
- [ ] `cd open-verifiable-id-sdk && pnpm test`
- [ ] `cd open-verifiable-id-cli && pnpm test`
- [ ] `cd open-verifiable-engine && pnpm test`

### Integration Test
- [ ] Create DID in Engine → Verify in SDK
- [ ] Create key in SDK → Use in Engine
- [ ] Issue VC in Engine → Verify in SDK

### Cleanup Check
- [ ] No `@ove/didcomm` references
- [ ] No `@ove/cli` references
- [ ] `packages/ove-didcomm` deleted
- [ ] `packages/ove-cli` deleted
- [ ] SDK bloat removed

---

## Quick Commands

```bash
# Find all references to old packages
grep -r "@ove/didcomm" open-verifiable-engine/
grep -r "@ove/cli" open-verifiable-engine/

# Build all
cd open-verifiable-id-sdk && pnpm build
cd open-verifiable-id-cli && pnpm build
cd open-verifiable-engine && pnpm build

# Test all
cd open-verifiable-id-sdk && pnpm test
cd open-verifiable-id-cli && pnpm test
cd open-verifiable-engine && pnpm test

# Check package sizes
du -sh open-verifiable-id-sdk/dist
du -sh open-verifiable-engine/packages/
```

