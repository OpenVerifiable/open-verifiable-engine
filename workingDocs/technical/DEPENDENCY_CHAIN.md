# Dependency Chain Architecture

**Visual guide to the SDK → CLI → Engine dependency structure**

---

## Target Architecture

```
┌─────────────────────────────────────────────────────────┐
│  @openverifiable/open-verifiable-id-sdk                 │
│  (Base Layer)                                           │
├─────────────────────────────────────────────────────────┤
│  • Core identity logic                                  │
│  • Veramo factory & operations                         │
│  • Storage adapters (S3, Postgres)                     │
│  • DIDComm primitives                                  │
│  • Key management                                      │
│  • DID operations                                      │
│  • VC operations                                       │
│                                                         │
│  Dependencies:                                          │
│  • @veramo/*                                           │
│  • @cheqd/*                                            │
│  • typeorm                                             │
│                                                         │
│  NO dependencies on:                                   │
│  • Engine                                              │
│  • CLI                                                 │
│  • Studio                                              │
└─────────────────────────────────────────────────────────┘
                          ▲
                          │ dependency
                          │
┌─────────────────────────────────────────────────────────┐
│  @openverifiable/cli                                    │
│  (Middle Layer)                                         │
├─────────────────────────────────────────────────────────┤
│  • Identity commands (uses SDK)                        │
│  • Engine commands (uses SDK)                         │
│  • Unified `ove` command                                │
│                                                         │
│  Dependencies:                                          │
│  • @openverifiable/open-verifiable-id-sdk              │
│  • commander, inquirer, ora, chalk                     │
│  • execa (for Engine scripts)                          │
│                                                         │
│  NO dependencies on:                                    │
│  • Engine (runtime)                                    │
│  • Studio                                              │
└─────────────────────────────────────────────────────────┘
                          ▲
                          │ dev dependency
                          │ (or usage)
┌─────────────────────────────────────────────────────────┐
│  @ove/engine-core                                       │
│  (Top Layer)                                            │
├─────────────────────────────────────────────────────────┤
│  • C2PA operations                                     │
│  • Risk analysis                                        │
│  • Content trust                                        │
│  • File ingestion                                       │
│                                                         │
│  Dependencies:                                          │
│  • @openverifiable/open-verifiable-id-sdk (runtime)    │
│  • @openverifiable/cli (dev, for tooling)              │
│  • @ove/c2pa, @ove/risk, @ove/schemas                  │
│                                                         │
│  Uses SDK for:                                         │
│  • DID creation                                         │
│  • Key management                                       │
│  • VC signing                                           │
│  • DIDComm messaging                                    │
│  • Storage operations                                   │
└─────────────────────────────────────────────────────────┘
```

---

## Package Dependency Graph

```
open-verifiable-id-sdk/
├── package.json
│   └── dependencies: @veramo/*, @cheqd/*, typeorm
│
open-verifiable-id-cli/
├── package.json
│   └── dependencies: 
│       ├── @openverifiable/open-verifiable-id-sdk
│       └── commander, inquirer, ora, execa
│
open-verifiable-engine/
├── packages/ove-engine-core/
│   └── package.json
│       └── dependencies:
│           ├── @openverifiable/open-verifiable-id-sdk
│           └── @ove/c2pa, @ove/risk, @ove/schemas
├── package.json (root)
│   └── devDependencies:
│       └── @openverifiable/cli
└── apps/server-cloud/
    └── package.json
        └── dependencies:
            └── @ove/engine-core (which uses SDK)
```

---

## Import Patterns

### SDK (No external dependencies)
```typescript
// open-verifiable-id-sdk/src/core/agents/user-agent.ts
import { TAgent } from '@veramo/core';
import { KeyManager } from '@veramo/key-manager';
// ✅ Only Veramo/Cheqd dependencies
```

### CLI (Depends on SDK)
```typescript
// open-verifiable-id-cli/src/commands/identity.ts
import { createUserAgent } from '@openverifiable/open-verifiable-id-sdk';
// ✅ Uses SDK, no Engine imports
```

### Engine (Depends on SDK)
```typescript
// open-verifiable-engine/packages/ove-engine-core/src/index.ts
import { VeramoFactory } from '@openverifiable/open-verifiable-id-sdk';
// ✅ Uses SDK for identity ops
```

### Engine Scripts (Use CLI)
```json
// open-verifiable-engine/package.json
{
  "scripts": {
    "init": "ove engine:init",
    "services:start": "ove engine:services start"
  },
  "devDependencies": {
    "@openverifiable/cli": "file:../open-verifiable-id-cli"
  }
}
```

---

## What Gets Deleted

### From Engine
- ❌ `packages/ove-didcomm/` → Use SDK's DIDComm
- ❌ `packages/ove-cli/` → Use unified CLI

### From SDK
- ❌ `src/core/carbon/` → Not core identity
- ❌ `src/core/biometric/` → Defer to Epic 6
- ❌ `src/core/package-signer/` → Separate concern
- ❌ `src/utils/bluetooth.ts` → Not needed

---

## What Gets Created

### In CLI
- ✅ `src/commands/engine/init.ts` (from Engine's ove-cli)
- ✅ `src/commands/engine/services.ts` (from Engine's ove-cli)
- ✅ `src/commands/engine/config.ts` (from Engine's ove-cli)

### In SDK
- ✅ Already has Veramo operations (extracted from Studio)
- ✅ Already has DIDComm primitives
- ✅ Already has storage adapters

---

## Migration Flow

```
BEFORE:
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│    SDK      │    │    CLI      │    │   Engine    │
│             │    │             │    │             │
│  (bloated)  │    │  (empty)    │    │             │
│             │    │             │    │  ove-didcomm │
│             │    │             │    │  ove-cli     │
└─────────────┘    └─────────────┘    └─────────────┘

AFTER:
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│    SDK      │───▶│    CLI      │───▶│   Engine    │
│             │    │             │    │             │
│  (lean)     │    │  (unified)  │    │             │
│             │    │             │    │  (uses SDK)  │
│             │    │             │    │             │
└─────────────┘    └─────────────┘    └─────────────┘
```

---

## Verification Commands

### Check Dependency Chain
```bash
# SDK should NOT depend on Engine or CLI
cd open-verifiable-id-sdk
grep -r "open-verifiable-engine" package.json
grep -r "open-verifiable-id-cli" package.json
# Should return nothing

# CLI should depend on SDK only
cd open-verifiable-id-cli
grep -r "@openverifiable/open-verifiable-id-sdk" package.json
# Should find dependency

# Engine should depend on SDK
cd open-verifiable-engine
grep -r "@openverifiable/open-verifiable-id-sdk" packages/ove-engine-core/package.json
# Should find dependency
```

### Check No Circular Dependencies
```bash
# SDK → CLI → Engine (one direction only)
# No Engine → SDK
# No CLI → Engine (runtime)
```

---

## Benefits

1. **Clear Separation**: Each layer has a single responsibility
2. **Reusability**: SDK can be used by Studio, Engine, or any app
3. **Testability**: Each layer can be tested independently
4. **Maintainability**: Changes in SDK benefit all consumers
5. **Size Reduction**: Remove duplicate code (~30% reduction)

---

## Related Documents

- **MIGRATION_EXECUTION_PLAN.md** - Detailed execution steps
- **MIGRATION_CHECKLIST.md** - Day-to-day checklist
- **CONSOLIDATION_MASTER_PLAN.md** - Overall strategy




