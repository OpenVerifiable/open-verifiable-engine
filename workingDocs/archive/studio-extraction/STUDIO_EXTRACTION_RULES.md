# Code Transformation Rules - Studio to SDK

**Purpose**: Step-by-step guide for transforming Studio code into SDK-compatible code  
**Use**: Follow these rules when extracting from Cheqd Studio  

---

## Transformation Rules

### Rule 1: Remove CustomerEntity Parameter

**Pattern**: Any function with `customer: CustomerEntity` parameter

**Before (Studio)**:
```typescript
async createKey(
  agent: TAgent<IKeyManager>,
  type: SupportedKeyTypes,
  customer: CustomerEntity,  // ❌ REMOVE THIS
  alias?: string
): Promise<IKey> {
  const key = await agent.keyManagerCreate({ type, kms: 'local', meta: { alias } });
  
  // Link to customer
  await KeyService.instance.update(key.kid, customer, alias);  // ❌ REMOVE THIS
  
  return key;
}
```

**After (SDK)**:
```typescript
async createKey(
  type: SupportedKeyTypes,
  metadata?: Record<string, any>  // ✅ Generic metadata
): Promise<IKey> {
  const [kms] = await this.agent.keyManagerGetKeyManagementSystems();
  return await this.agent.keyManagerCreate({
    type,
    kms,
    meta: metadata  // Caller can pass { customerId: '...' } if needed
  });
}
```

**Usage**:
```typescript
// Studio can still associate with customer
const key = await sdkKeys.createKey('Ed25519', {
  customerId: customer.customerId,  // Add as metadata
  alias: 'my-key'
});

// Then update Studio's customer table
await KeyService.instance.update(key.kid, customer, alias);
```

---

### Rule 2: Remove Payment/Fee Logic

**Pattern**: Lines with `FeeAnalyzer`, `PaymentCondition`, `Stripe`, `makeFeePayment`

**Before (Studio)**:
```typescript
async createStatusList(..., paymentConditions?: PaymentCondition[]) {  // ❌ REMOVE param
  const args = {
    ...,
    paymentConditions: paymentConditions || this.buildDefaultPaymentConditions()  // ❌ REMOVE
  };
  
  const result = await agent.cheqdCreateStatusList2021(args);
  
  // Track for billing
  await FeeAnalyzer.trackFee(customer, result);  // ❌ REMOVE THIS
  
  return result;
}
```

**After (SDK)**:
```typescript
async createStatusList(options: StatusListConfig): Promise<StatusList2021> {
  const args = {
    kms: 'local',
    did: options.did,
    statusListName: options.name,
    statusPurpose: options.purpose,
    encrypted: options.encrypted || false,
    // NO paymentConditions
  };

  return await this.agent.cheqdCreateStatusList2021(args);
}
```

**Studio Wraps** (adds payment AFTER using SDK):
```typescript
async createStatusList(options, customer: CustomerEntity) {
  // SDK creates the list
  const statusList = await sdkStatusOps.createStatusList(options);
  
  // Studio adds payment if needed
  if (options.encrypted) {
    const paymentConditions = this.buildPaymentConditions(customer);
    await this.attachPaymentConditions(statusList, paymentConditions);
  }
  
  // Track for billing
  await this.billing.trackStatusListCreation(customer, statusList);
  
  return statusList;
}
```

---

### Rule 3: Remove Environment Variables

**Pattern**: `process.env.*` usage

**Before (Studio)**:
```typescript
const rpcUrl = process.env.TESTNET_RPC_URL || 'https://rpc.cheqd.network';
const network = process.env.DEFAULT_NETWORK || 'testnet';
const mnemonic = process.env.DEFAULT_FEE_PAYER_MNEMONIC;
```

**After (SDK)**:
```typescript
// Explicit configuration required
createAgent(config: {
  network: 'testnet',  // No default
  cheqd: {
    rpcUrl: string,  // Must provide
    cosmosPayerSeed?: string
  }
})
```

**Usage Pattern**:
```typescript
// Caller (Studio or Engine) handles env vars
import dotenv from 'dotenv';
dotenv.config();

const agent = VeramoFactory.createAgent({
  network: process.env.CHEQD_NETWORK as 'testnet' | 'mainnet',
  cheqd: {
    rpcUrl: process.env.TESTNET_RPC_URL!,  // Caller validates env
    cosmosPayerSeed: process.env.FEE_PAYER_SEED
  }
});
```

---

### Rule 4: Remove Logto/Auth Logic

**Pattern**: Auth middleware, `requireAuth`, `req.auth`, token validation

**Before (Studio - Controller)**:
```typescript
router.post('/did/create', requireAuth, async (req, res) => {  // ❌ Auth middleware
  const { userId } = req.auth;  // ❌ Auth context
  const customer = await getCustomer(userId);  // ❌ Customer lookup
  
  const did = await identityService.createDid(network, doc, customer);
  res.json({ did });
});
```

**After (SDK - Service)**:
```typescript
// SDK has no concept of auth/users
export class VeramoDIDOperations {
  async createDid(network, doc): Promise<IIdentifier> {
    // Pure Veramo operation
    return await this.agent.didManagerCreate({ ... });
  }
}
```

**Studio Still Handles Auth** (wraps SDK):
```typescript
router.post('/did/create', requireAuth, async (req, res) => {
  const customer = await getCustomer(req.auth.userId);
  
  // Use SDK for Veramo work
  const didOps = new VeramoDIDOperations(this.agent);
  const did = await didOps.createDid(network, doc);
  
  // Studio links to customer
  await IdentifierService.instance.update(did.did, customer);
  
  res.json({ did });
});
```

---

### Rule 5: Remove Analytics/Tracking

**Pattern**: Usage tracking, metrics, logging to analytics systems

**Before (Studio)**:
```typescript
async issueCredential(...) {
  const vc = await agent.createVerifiableCredential(...);
  
  // Track for analytics
  await this.tracker.trackCredentialIssuance(customer, vc);  // ❌ REMOVE
  await this.metrics.incrementCounter('credentials_issued');  // ❌ REMOVE
  
  return vc;
}
```

**After (SDK)**:
```typescript
async issueCredential(options): Promise<VerifiableCredential> {
  // Pure issuance, no tracking
  return await this.agent.createVerifiableCredential(options);
}
```

---

### Rule 6: Simplify Error Handling

**Pattern**: Studio returns `CommonReturn` with status codes

**Before (Studio)**:
```typescript
import { CommonReturn } from '../types/shared';

class Something extends CommonReturn {
  async doThing() {
    if (error) {
      return this.returnError(StatusCodes.BAD_REQUEST, 'Error message');
    }
    return this.returnOk(data);
  }
}
```

**After (SDK)**:
```typescript
// SDK throws standard errors
class Something {
  async doThing() {
    if (error) {
      throw new Error('Error message');  // Simple throw
    }
    return data;
  }
}
```

**Studio Catches and Converts**:
```typescript
try {
  const result = await sdk.doThing();
  return this.returnOk(result);
} catch (error) {
  return this.returnError(StatusCodes.BAD_REQUEST, error.message);
}
```

---

### Rule 7: Remove Multi-Tenant Database Queries

**Pattern**: Repository queries with customer filters

**Before (Studio - services/api/identifier.ts)**:
```typescript
public async find(
  where: Record<string, unknown>,
  relations?: FindOptionsRelations<IdentifierEntity>
) {
  return await this.identifierRepository.find({
    where: { ...where, customer },  // ❌ Customer filter
    relations
  });
}
```

**After (SDK)**:
```typescript
// SDK returns ALL results (single-tenant assumption)
async listIdentifiers(): Promise<IIdentifier[]> {
  return await this.agent.didManagerFind();
}
```

**Studio Filters** (post-SDK-call):
```typescript
async listIdentifiers(customer: CustomerEntity): Promise<IIdentifier[]> {
  // Get all from SDK
  const allDids = await sdkDIDOps.listIdentifiers();
  
  // Studio filters by customer
  return allDids.filter(did => 
    did.keys.some(k => k.meta?.customerId === customer.customerId)
  );
}
```

---

## Extraction Workflow

### Step-by-Step for Each File

**1. Identify Block to Extract**
```bash
# Example: Extracting createKey from agent.ts
grep -n "async createKey" cheqd-studio/src/services/identity/agent.ts
# Output: 166:  async createKey(agent, type, alias)
```

**2. Copy Function Signature**
```typescript
// Copy lines 166-173 from Studio
async createKey(agent: TAgent<IKeyManager>, type: SupportedKeyTypes, alias?: string) {
  const [kms] = await agent.keyManagerGetKeyManagementSystems();
  return await agent.keyManagerCreate({
    type: type || 'Ed25519',
    kms,
    meta: alias ? { alias } : undefined
  });
}
```

**3. Apply Transformation Rules**
```typescript
// Remove 'agent' parameter (use this.agent)
// Remove any customer references
// Simplify metadata handling

async createKey(type: SupportedKeyTypes, metadata?: Record<string, any>): Promise<IKey> {
  const [kms] = await this.agent.keyManagerGetKeyManagementSystems();
  return await this.agent.keyManagerCreate({
    type: type || 'Ed25519',
    kms,
    meta: metadata
  });
}
```

**4. Add TypeScript Interfaces**
```typescript
export interface KeyCreationOptions {
  type: SupportedKeyTypes;
  metadata?: Record<string, any>;
}

async createKey(options: KeyCreationOptions): Promise<IKey>
```

**5. Write Tests**
```typescript
describe('VeramoKeyOperations.createKey', () => {
  it('creates Ed25519 key', async () => { ... });
  it('creates Secp256k1 key', async () => { ... });
  it('includes metadata', async () => { ... });
});
```

**6. Document in SDK**
```typescript
/**
 * Create cryptographic key
 * 
 * Based on Cheqd Studio's production implementation
 * (cheqd-studio/src/services/identity/agent.ts:166)
 * 
 * @param type - Key type (Ed25519 or Secp256k1)
 * @param metadata - Optional metadata (can include customerId for multi-tenant apps)
 * @returns Created key
 * 
 * @example
 * ```typescript
 * const key = await keyOps.createKey('Ed25519', { alias: 'signing-key-1' });
 * ```
 */
async createKey(type, metadata?): Promise<IKey>
```

---

## Common Pitfalls & Solutions

### Pitfall 1: Copying Too Much
**Problem**: Accidentally copying Studio's business logic  
**Solution**: Review each line - if it mentions customer/payment/stripe, don't copy

### Pitfall 2: Missing Dependencies
**Problem**: Studio uses @cheqd packages SDK doesn't have  
**Solution**: Add to SDK's package.json first

### Pitfall 3: Circular Dependencies
**Problem**: Studio files import each other  
**Solution**: Extract in dependency order (helpers first, then services)

### Pitfall 4: Environment-Dependent Code
**Problem**: Code relies on Studio's env vars  
**Solution**: Make all config explicit parameters

### Pitfall 5: TypeORM Entity References
**Problem**: Studio's custom entities (CustomerEntity, etc.)  
**Solution**: SDK uses base Veramo entities only, make customer optional

---

## Success Criteria

### SDK After Extraction:
- [ ] Can create Veramo agent (same as Studio)
- [ ] Can perform all DID operations
- [ ] Can perform all key operations
- [ ] Can issue/verify credentials
- [ ] Can manage StatusList2021
- [ ] Can create DID-Linked Resources
- [ ] **Zero Studio dependencies** (no Customer, Stripe, Logto)
- [ ] All tests pass
- [ ] Works with Engine
- [ ] Works standalone

### Studio (Unchanged):
- [ ] Still runs
- [ ] All features work
- [ ] No code changes needed
- [ ] Can migrate to SDK later (optional)

---

**Document Version**: 1.0  
**Last Updated**: 2025-11-22  
**Related**: STUDIO_EXTRACTION_PLAN.md, CONSOLIDATION_MASTER_PLAN.md


