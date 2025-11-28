# Studio Future Refactor Guide

**Status**: FUTURE (Not Immediate)  
**Purpose**: Document how Studio can use SDK when ready  
**Audience**: Studio team (for reference)  
**Timeline**: After SDK v0.2.0 is stable  

---

## Vision: Studio as Thin SaaS Layer

**Current Studio**: Monolithic (identity + billing + UI)  
**Future Studio**: SDK + Business Logic

```
Before:                          After:
┌─────────────────────┐         ┌──────────────────────┐
│   Cheqd Studio      │         │  Cheqd Studio (Thin) │
│  (1,044 line       │         │                      │
│   agent.ts)         │         │  SDK ←─────────┐    │
│                     │         │  +               │    │
│  • Veramo setup     │   →     │  • Customer mgmt│    │
│  • DID operations   │         │  • Stripe       │    │
│  • Key operations   │         │  • Logto        │    │
│  • VC operations    │         │  • Admin UI     │    │
│  • StatusLists      │         │  • Analytics    │    │
│  • DLRs             │         └──────────────────────┘
│  +                  │
│  • Customer         │
│  • Stripe           │
│  • Logto            │
│  • Admin UI         │
└─────────────────────┘

Size: ~5,000 lines          Size: ~2,500 lines (50% reduction)
```

---

## Benefits for Studio Team

### Code Maintenance:
✅ 50% less code to maintain  
✅ SDK team handles Veramo updates  
✅ Bug fixes in SDK benefit Studio automatically  
✅ Focus on SaaS features (billing, UI, analytics)  

### Features:
✅ Get SDK improvements for free  
✅ Cross-platform support (if Studio adds mobile)  
✅ Better tested (SDK has comprehensive tests)  
✅ Standardized patterns  

### Performance:
✅ SDK optimized for all platforms  
✅ Shared caching strategies  
✅ Better TypeScript types  

---

## Refactoring Approach (When Ready)

### Step 1: Install SDK

```bash
cd cheqd-studio
pnpm add @openverifiable/id-sdk@^0.2.0
```

### Step 2: Create Adapter Layer

**File**: `src/services/identity/sdk-adapter.ts` (NEW)

```typescript
import {
  VeramoFactory,
  VeramoKeyOperations,
  VeramoDIDOperations,
  VeramoStatusListOperations,
  VeramoDLROperations,
  VeramoCredentialIssuer
} from '@openverifiable/id-sdk';
import type { CustomerEntity } from '../../database/entities/customer.entity';
import { Connection } from '../../database/connection/connection';

/**
 * Adapter: SDK operations + Studio's customer scoping
 */
export class StudioSDKAdapter {
  private agent: TAgent;
  private keys: VeramoKeyOperations;
  private dids: VeramoDIDOperations;
  private statusLists: VeramoStatusListOperations;
  private dlr: VeramoDLROperations;
  private credentials: VeramoCredentialIssuer;

  async initialize(customer?: CustomerEntity) {
    // Create agent using SDK
    this.agent = VeramoFactory.createAgent({
      dbConnection: Connection.instance.dbConnection,
      network: process.env.DEFAULT_NETWORK as 'testnet' | 'mainnet',
      cheqd: {
        rpcUrl: process.env.TESTNET_RPC_URL!,
        cosmosPayerSeed: process.env.DEFAULT_FEE_PAYER_MNEMONIC
      }
    });

    // Initialize SDK operations
    this.keys = new VeramoKeyOperations(this.agent);
    this.dids = new VeramoDIDOperations(this.agent);
    this.statusLists = new VeramoStatusListOperations(this.agent);
    this.dlr = new VeramoDLROperations(this.agent);
    this.credentials = new VeramoCredentialIssuer(this.agent);
  }

  // Wrap SDK methods with Studio's customer logic
  async createKey(customer: CustomerEntity, type: string, alias?: string): Promise<IKey> {
    const key = await this.keys.createKey(type, {
      customerId: customer.customerId,
      alias
    });

    // Studio-specific: Link key to customer in DB
    await KeyService.instance.update(key.kid, customer, alias);

    // Studio-specific: Track for billing
    await this.trackUsage(customer, 'key_created');

    return key;
  }

  async createDid(customer: CustomerEntity, network: string, doc?: any): Promise<IIdentifier> {
    const did = await this.dids.createDid(network, doc);

    // Studio-specific: Link DID to customer
    await IdentifierService.instance.update(did.did, customer);

    // Studio-specific: Track usage
    await this.trackUsage(customer, 'did_created');

    return did;
  }

  // Similar wrappers for all operations
}
```

### Step 3: Gradually Replace Services

**Before (agent.ts - 1,044 lines)**:
```typescript
export class Veramo {
  createVeramoAgent({ ... }) { /* 76 lines */ }
  async createKey(...) { /* 7 lines */ }
  async createDid(...) { /* 54 lines */ }
  async createStatusList(...) { /* 150 lines */ }
  // ... 800 more lines
}
```

**After (sdk-adapter.ts - 300 lines)**:
```typescript
import SDK from '@openverifiable/id-sdk';

export class StudioSDKAdapter {
  // All Veramo work delegated to SDK
  // Only customer/payment logic here
}
```

**Gradual Migration**:
```typescript
// Week 1: Replace key operations
router.post('/key/create', async (req, res) => {
  // OLD: const key = await Veramo.instance.createKey(...)
  // NEW: const key = await sdkAdapter.createKey(customer, ...)
});

// Week 2: Replace DID operations
// Week 3: Replace credential operations
// Week 4: Delete old Veramo class
```

---

## Compatibility Matrix

| Operation | Current Studio | SDK Provides | Studio Adds |
|-----------|----------------|--------------|-------------|
| **Create Key** | Veramo + Customer link | Veramo only | Customer link |
| **Create DID** | Veramo + Customer link | Veramo only | Customer link |
| **Issue VC** | Veramo + Payment tracking | Veramo only | Payment tracking |
| **StatusList** | Veramo + Fee conditions | Veramo only | Fee conditions |
| **Create DLR** | Veramo + Billing | Veramo only | Billing |

**Pattern**: SDK does heavy lifting, Studio adds thin business layer.

---

## Migration Timeline (Future)

**When**: After SDK v0.2.0 is stable and Engine has validated it

### Month 1: Preparation
- [ ] SDK v0.2.0 proven in Engine
- [ ] Studio team reviews SDK
- [ ] Identify first service to migrate (keys?)
- [ ] Create adapter layer

### Month 2: Gradual Migration
- [ ] Week 1: Key operations → SDK
- [ ] Week 2: DID operations → SDK
- [ ] Week 3: Credential operations → SDK
- [ ] Week 4: StatusList operations → SDK

### Month 3: Cleanup
- [ ] Delete old Veramo boilerplate
- [ ] Update tests
- [ ] Performance validation
- [ ] Release Studio v2.0

---

## Code Savings Estimate

### Current Studio (identity layer):
```
services/identity/agent.ts:      1,044 lines
services/identity/postgres.ts:     750 lines
services/identity/local.ts:        283 lines
services/api/key.ts:                72 lines
services/api/identifier.ts:         46 lines
────────────────────────────────────────────
Total:                          ~2,195 lines
```

### After Using SDK:
```
services/identity/sdk-adapter.ts:   300 lines (wraps SDK)
services/api/key.ts:                 50 lines (customer queries)
services/api/identifier.ts:          30 lines (customer queries)
────────────────────────────────────────────
Total:                            ~380 lines
```

**Reduction**: ~1,815 lines (83% reduction in identity code)  
**Studio focuses on**: Customer mgmt, billing, UI, analytics

---

## Risk Assessment

### Low Risk Because:
- ✅ SDK tested independently first
- ✅ Adapter layer allows gradual migration
- ✅ Can rollback operation-by-operation
- ✅ No customer data migration needed
- ✅ Database schema unchanged

### Mitigation:
- Parallel implementation during transition
- Feature flags for each migrated operation
- Comprehensive testing before each switch
- Rollback plan for each operation

---

## Studio Team Decision Points

### Question 1: When to Migrate?
**Options**:
- A) After SDK v0.2.0 + Engine validation (3 months)
- B) After SDK v1.0.0 (6 months)
- C) Never (Studio maintains own Veramo code)

**Recommendation**: Option A (proven but not rushed)

### Question 2: All at Once or Gradual?
**Options**:
- A) Big bang (migrate all in one release)
- B) Gradual (one operation type per week)

**Recommendation**: Option B (lower risk)

### Question 3: Keep Veramo Code?
**Options**:
- A) Delete old code after migration
- B) Keep as fallback for 6 months
- C) Keep indefinitely

**Recommendation**: Option B (safety net)

---

## Success Metrics

### For Studio:
- [ ] Code reduction ≥ 80%
- [ ] All features still work
- [ ] Performance unchanged or better
- [ ] Test coverage maintained
- [ ] Customer data intact

### For SDK:
- [ ] Studio's patterns extracted
- [ ] Works standalone
- [ ] Works with Studio
- [ ] Works with Engine
- [ ] Published to npm

---

**Document Owner**: SDK Team (for execution), Studio Team (for future reference)  
**Status**: Reference Document (Not Actionable Yet)  
**Review Date**: After SDK v0.2.0 release


