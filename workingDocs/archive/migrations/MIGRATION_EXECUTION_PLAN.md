# Migration Execution Plan: Finishing the Consolidation

**Goal**: Complete the architectural consolidation by removing redundant code and wiring up the SDK.

**Target State**: 
- SDK → CLI → Engine dependency chain
- Engine uses SDK for all identity ops
- SDK is lean and focused
- CLI is unified (Identity + Engine commands)

**Timeline**: 2-3 weeks

---

## Dependency Chain Architecture

```
@openverifiable/open-verifiable-id-sdk (Base)
  ├── Core identity logic
  ├── Veramo factory
  ├── Storage adapters
  └── DIDComm primitives
         ▲
         │ dependency
         │
@openverifiable/cli (Middle)
  ├── Identity commands (uses SDK)
  ├── Engine commands (uses SDK)
  └── Unified `ove` command
         ▲
         │ dev dependency (or usage)
         │
@ove/engine-core (Top)
  ├── C2PA, Risk, Content Trust
  ├── Uses SDK for identity ops
  └── Uses CLI for tooling
```

---

## Phase 1: SDK Cleanup (The "Diet")

**Objective**: Remove 25% of SDK bloat to make it a lightweight dependency.

**Duration**: 3-4 days

### 1.1 Delete Non-Core Modules

- [ ] Remove `src/core/carbon/` (Not needed for identity)
- [ ] Remove `src/core/biometric/` (Defer to Epic 6)
- [ ] Remove `src/core/package-signer/` (Extract to separate repo if needed)
- [ ] Remove `src/utils/bluetooth.ts` & `src/server/bluetooth-server.ts`

**Verification**:
```bash
cd open-verifiable-id-sdk
pnpm build
pnpm test
# All tests should pass
```

### 1.2 Simplify Plugin System

- [ ] Delete `src/core/plugins/license-manager.ts`
- [ ] Delete `src/core/plugins/security/sandbox.ts`
- [ ] Delete `src/core/plugins/discovery/` (Keep basic registry only)
- [ ] Keep only `base-plugin.ts`, `manager.ts`, `interfaces.ts`

### 1.3 Simplify Agents

- [ ] Deprecate `PackageAgent` and `ParentAgent` (Focus on User/Service)
- [ ] Ensure `UserAgent` and `ServiceAgent` use the new `veramo-factory.ts` internally
- [ ] Update exports in `src/index.ts`

### 1.4 Update Exports

- [ ] Clean up `src/index.ts` to stop exporting deleted modules
- [ ] Update `package.json` exports field if needed
- [ ] Run full test suite

**Success Criteria**:
- SDK builds without errors
- All tests pass
- Package size reduced by ~25%
- No breaking changes to exported APIs

---

## Phase 2: Engine DIDComm Migration (The "Switch")

**Objective**: Switch Engine to use SDK's DIDComm instead of `@ove/didcomm`.

**Duration**: 4-5 days

### 2.1 Audit Current Usage

**Files using `@ove/didcomm`**:
- `apps/server-cloud/src/middleware/didcomm.ts`
- `apps/server-cloud/src/services/didcomm-service.ts`
- `apps/server-cloud/src/middleware/relationship.ts`
- Test files in `apps/server-cloud/src/__tests__/` and `__e2e__/`

**Action**: Document all imports and usage patterns.

### 2.2 Update Imports to SDK

**Replace**:
```typescript
import { DIDCommManager, generateKMSKey } from '@ove/didcomm';
```

**With**:
```typescript
import { 
  DIDCommManager, 
  createDIDCommAgent,
  RelationshipManager 
} from '@openverifiable/open-verifiable-id-sdk';
```

### 2.3 Refactor DIDComm Service

**File**: `apps/server-cloud/src/services/didcomm-service.ts`

**Current**:
```typescript
import { createDIDCommAgent, DIDCommManager } from '@ove/didcomm';

const agentWrapper = createDIDCommAgent({
  dbPath: './didcomm.sqlite',
  kmsSecretKey: kmsKey,
});
```

**New**:
```typescript
import { createDIDCommAgent } from '@openverifiable/open-verifiable-id-sdk';

const agent = await createDIDCommAgent({
  dbConnection: dataSource, // Use Engine's Postgres
  kmsSecretKey: kmsKey,
});
```

### 2.4 Update Middleware

**File**: `apps/server-cloud/src/middleware/didcomm.ts`

- [ ] Replace `@ove/didcomm` imports with SDK imports
- [ ] Update message unpacking to use SDK's methods
- [ ] Ensure relationship checks use SDK's `RelationshipManager`

### 2.5 Update Relationship Middleware

**File**: `apps/server-cloud/src/middleware/relationship.ts`

- [ ] Use SDK's `RelationshipManager` instead of `@ove/didcomm`'s
- [ ] Update all relationship operations

### 2.6 Update Tests

- [ ] Update all test imports
- [ ] Update mocks to use SDK types
- [ ] Run test suite

### 2.7 Delete ove-didcomm Package

**After all tests pass**:
```bash
cd open-verifiable-engine
rm -rf packages/ove-didcomm
pnpm remove @ove/didcomm
```

**Update**:
- `apps/server-cloud/package.json` - Remove dependency
- `pnpm-lock.yaml` - Will auto-update

**Success Criteria**:
- All Engine tests pass
- DIDComm functionality works end-to-end
- `packages/ove-didcomm` deleted
- No references to `@ove/didcomm` remain

---

## Phase 3: CLI Unification (The "Merge")

**Objective**: Move Engine CLI commands to unified CLI repo.

**Duration**: 3-4 days

### 3.1 Migrate Engine Commands

**Source**: `open-verifiable-engine/packages/ove-cli/src/commands/`

**Destination**: `open-verifiable-id-cli/src/commands/engine/`

**Commands to migrate**:
- [ ] `init.ts` → `engine/init.ts`
- [ ] `services.ts` → `engine/services.ts`
- [ ] `config.ts` → `engine/config.ts` (or shared config)

### 3.2 Update CLI Structure

**New structure**:
```
open-verifiable-id-cli/src/
├── commands/
│   ├── identity.ts          (existing)
│   └── engine/
│       ├── init.ts          (migrated)
│       ├── services.ts      (migrated)
│       └── config.ts        (migrated)
├── config.ts                (shared or engine-specific)
└── index.ts                 (main CLI entry)
```

### 3.3 Update CLI Package.json

**Add dependencies**:
```json
{
  "dependencies": {
    "@openverifiable/open-verifiable-id-sdk": "^0.0.2",
    "execa": "^8.0.1",
    "chalk": "^5.3.0",
    "commander": "^12.0.0",
    "inquirer": "^9.2.12",
    "ora": "^8.0.1"
  }
}
```

### 3.4 Update CLI Commands Registration

**File**: `open-verifiable-id-cli/src/index.ts` (or main command file)

**Add**:
```typescript
import { initCommand } from './commands/engine/init.js';
import { servicesCommand } from './commands/engine/services.js';
import { identityCommand } from './commands/identity.js';

program
  .command('engine:init')
  .description('Initialize Open Verifiable Engine')
  .action(initCommand);

program
  .command('engine:services')
  .description('Manage Engine services')
  .action(servicesCommand);

program
  .command('identity:create')
  .description('Create a new identity')
  .action(identityCommand);
```

### 3.5 Handle Engine-Specific Paths

**Issue**: Engine commands need to know where the Engine repo is.

**Solution**: Use environment variable or config:
```typescript
// In engine commands
const ENGINE_ROOT = process.env.OVE_ENGINE_ROOT || 
  path.resolve(process.cwd(), '../open-verifiable-engine');
```

### 3.6 Update Engine to Use Unified CLI

**File**: `open-verifiable-engine/package.json`

**Add dev dependency**:
```json
{
  "devDependencies": {
    "@openverifiable/cli": "file:../open-verifiable-id-cli"
  },
  "scripts": {
    "init": "ove engine:init",
    "services:start": "ove engine:services start",
    "services:stop": "ove engine:services stop"
  }
}
```

### 3.7 Delete ove-cli Package

**After CLI migration complete**:
```bash
cd open-verifiable-engine
rm -rf packages/ove-cli
pnpm remove @ove/cli
```

**Success Criteria**:
- `ove engine:init` works from CLI repo
- `ove engine:services` works from CLI repo
- `ove identity:create` works from CLI repo
- Engine can use CLI as dev dependency
- `packages/ove-cli` deleted

---

## Phase 4: Engine SDK Integration (The "Wire")

**Objective**: Ensure Engine uses SDK for all identity operations.

**Duration**: 3-4 days

### 4.1 Add SDK Dependency

**File**: `open-verifiable-engine/packages/ove-engine-core/package.json`

**Add**:
```json
{
  "dependencies": {
    "@openverifiable/open-verifiable-id-sdk": "^0.0.2",
    // ... existing deps
  }
}
```

### 4.2 Update Storage Adapter

**File**: `open-verifiable-engine/packages/ove-storage/src/adapters/postgres.ts`

**Option A**: Extend SDK's adapter
```typescript
import { PostgresStorageAdapter } from '@openverifiable/open-verifiable-id-sdk';

export class EnginePostgresAdapter extends PostgresStorageAdapter {
  // Add Engine-specific methods
}
```

**Option B**: Implement SDK's interface
```typescript
import { IStorageAdapter } from '@openverifiable/open-verifiable-id-sdk';

export class EnginePostgresAdapter implements IStorageAdapter {
  // Implement interface
}
```

### 4.3 Update VC Operations

**File**: `open-verifiable-engine/packages/ove-vc/src/local-signer.ts`

**Use SDK's key management**:
```typescript
import { KeyManager } from '@openverifiable/open-verifiable-id-sdk';

export class LocalSigner {
  private keyManager: KeyManager;
  
  constructor(agent: VeramoAgent) {
    this.keyManager = new KeyManager(agent);
  }
  
  async sign(vc: PoUCredential): Promise<PoUCredential> {
    // Use SDK's key operations
    const key = await this.keyManager.getOrCreateKey('Ed25519');
    // ... signing logic
  }
}
```

### 4.4 Update Server Cloud

**File**: `apps/server-cloud/src/server.ts`

**Use SDK for identity operations**:
```typescript
import { 
  VeramoFactory,
  VeramoKeyOperations,
  VeramoDIDOperations 
} from '@openverifiable/open-verifiable-id-sdk';

// Initialize SDK components
const agent = VeramoFactory.createAgent({
  dbConnection: dataSource,
  network: 'testnet'
});

const keyOps = new VeramoKeyOperations(agent);
const didOps = new VeramoDIDOperations(agent);
```

**Success Criteria**:
- Engine builds successfully
- All Engine tests pass
- Identity operations use SDK
- No duplicate Veramo setup code

---

## Verification Checklist

### SDK Verification
- [ ] SDK builds: `cd open-verifiable-id-sdk && pnpm build`
- [ ] SDK tests pass: `pnpm test`
- [ ] Package size reduced
- [ ] No breaking changes to public API

### CLI Verification
- [ ] CLI builds: `cd open-verifiable-id-cli && pnpm build`
- [ ] CLI tests pass: `pnpm test`
- [ ] `ove engine:init` works
- [ ] `ove engine:services` works
- [ ] `ove identity:create` works

### Engine Verification
- [ ] Engine builds: `cd open-verifiable-engine && pnpm build`
- [ ] Engine tests pass: `pnpm test`
- [ ] DIDComm works (uses SDK)
- [ ] Storage works (uses SDK)
- [ ] VC signing works (uses SDK)
- [ ] No references to `@ove/didcomm`
- [ ] No references to `@ove/cli`

### Integration Verification
- [ ] End-to-end test: Create DID in Engine → Use in SDK
- [ ] End-to-end test: Create key in SDK → Use in Engine
- [ ] End-to-end test: Issue VC in Engine → Verify in SDK

---

## Rollback Plan

If tests fail > 10%:

1. **SDK Rollback**:
   - Revert deleted modules from git
   - Restore exports in `index.ts`

2. **Engine DIDComm Rollback**:
   - Restore `packages/ove-didcomm` from git
   - Revert imports in `server-cloud`

3. **CLI Rollback**:
   - Keep `packages/ove-cli` in Engine
   - Revert Engine's `package.json` scripts

**Success Metric**: All Engine tests pass, but `packages/` folder is 30% smaller.

---

## Timeline Summary

| Phase | Duration | Dependencies |
|-------|----------|--------------|
| Phase 1: SDK Cleanup | 3-4 days | None |
| Phase 2: DIDComm Migration | 4-5 days | Phase 1 complete |
| Phase 3: CLI Unification | 3-4 days | None (parallel to Phase 2) |
| Phase 4: Engine SDK Integration | 3-4 days | Phase 2 complete |
| **Total** | **2-3 weeks** | |

---

## Related Documents

- **CONSOLIDATION_MASTER_PLAN.md** - Overall consolidation strategy
- **CONSOLIDATION_DIDCOMM.md** - DIDComm migration details
- **STUDIO_EXTRACTION_PLAN.md** - Studio pattern extraction
- **SDK_VERAMO_INTEGRATION.md** - Database sharing architecture




