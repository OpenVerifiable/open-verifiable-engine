# Studio Extraction to SDK - Development Plan

**Goal**: Extract Cheqd Studio's Veramo patterns into SDK for reuse  
**Timeline**: 2 weeks (Week 2-3 of Consolidation)  
**Constraint**: No Studio refactoring yet - SDK prepared for future use  
**Risk**: Low (Studio untouched, SDK enhanced independently)  

---

## Strategy: Extract & Prepare (Don't Modify Studio)

### Phase 1: Copy Best Patterns to SDK
Extract Studio's Veramo code into SDK as new modules

### Phase 2: Test SDK Standalone  
Verify SDK can do everything Studio does (for identity ops)

### Phase 3: Document Future Studio Refactor
Prepare guide for when Studio team is ready to use SDK

**Studio continues running unchanged** - SDK becomes capable of replacing it eventually.

---

## What to Extract (Pure Identity Operations)

### ✅ Extract These from Studio:

| Studio File | Lines | Extract To SDK | Purpose |
|-------------|-------|----------------|---------|
| `identity/agent.ts` | 88-164 | `agents/veramo/factory.ts` | Agent creation |
| `identity/agent.ts` | 166-195 | `key-management/veramo-key-ops.ts` | Key operations |
| `identity/agent.ts` | 196-340 | `did/veramo-did-ops.ts` | DID operations |
| `identity/agent.ts` | 334-426 | `credentialing/veramo-issuer.ts` | VC issuance |
| `identity/agent.ts` | 428-499 | `validation/veramo-verifier.ts` | VC verification |
| `identity/agent.ts` | 500-800 | `revocation/status-list-ops.ts` | StatusList2021 |
| `identity/agent.ts` | 400-499 | `resource/dlr-ops.ts` | DID-Linked Resources |

### ❌ DO NOT Extract (Business Logic):

| Studio File | Why Keep in Studio |
|-------------|-------------------|
| `api/customer.ts` | Multi-tenancy SaaS |
| `api/payment.ts` | Stripe integration |
| `admin/stripe.ts` | Billing logic |
| `api/subscription.ts` | SaaS tiers |
| `api/api-key.ts` | Studio auth |
| `track/*` | Analytics/monitoring |
| `admin/*` | Admin features |

---

## Week-by-Week Plan

### Week 1: Preparation

#### Day 1: Audit & Document
```bash
# Create extraction inventory
cat > extraction-inventory.md <<EOF
# Studio Code Extraction Inventory

## Files to Extract

### identity/agent.ts
- Lines 88-164: createVeramoAgent → veramo-factory.ts
- Lines 166-195: Key ops → veramo-key-ops.ts
- Lines 196-340: DID ops → veramo-did-ops.ts
- Lines 334-426: VC issuance → veramo-issuer.ts
- Lines 428-499: VC verification → veramo-verifier.ts
- Lines 500-800: StatusList ops → status-list-ops.ts

## Dependencies Needed
- @cheqd/did-provider-cheqd: ^7.0.0
- @cheqd/sdk: ^4.0.0
- @veramo/* versions from Studio

## Customer Logic to Remove
- All CustomerEntity parameters
- All customer filtering
- All Stripe/payment calls
EOF
```

#### Day 2-3: Setup SDK Structure
```bash
cd open-verifiable-id-sdk

# Create directories
mkdir -p src/core/agents/veramo
mkdir -p src/core/key-management/veramo
mkdir -p src/core/did/veramo
mkdir -p src/core/credentialing/veramo
mkdir -p src/core/validation/veramo
mkdir -p src/core/revocation/veramo
mkdir -p src/core/resource/veramo

# Add dependencies
pnpm add @cheqd/did-provider-cheqd@^7.0.0
pnpm add @cheqd/sdk@^4.0.0
pnpm add @veramo/credential-ld@^6.0.0

# Create stub files
touch src/core/agents/veramo/factory.ts
touch src/core/key-management/veramo/key-operations.ts
# ... etc
```

#### Day 4-5: Create Interfaces
**File**: `src/core/agents/veramo/types.ts`
```typescript
export interface VeramoAgentConfig {
  dbConnection: DataSource;
  network: 'testnet' | 'mainnet';
  cheqd?: {
    rpcUrl: string;
    cosmosPayerSeed?: string;
  };
  enableDIDComm?: boolean;
  customPlugins?: IAgentPlugin[];
}

export interface StatusListConfig {
  did: string;
  name: string;
  purpose: 'revocation' | 'suspension';
  encrypted?: boolean;
  length?: number;
  encoding?: string;
}

export interface DLRConfig {
  did: string;
  name: string;
  resourceType: string;
  data: any;
  network: 'testnet' | 'mainnet';
  version?: string;
}
```

---

### Week 2: Core Extraction

#### Day 1: Veramo Factory

**File**: `src/core/agents/veramo/factory.ts`

**Copy from Studio, Remove Customer Logic**:
```typescript
import { createAgent, IAgentPlugin } from '@veramo/core';
import { KeyManager } from '@veramo/key-manager';
import { DIDStore, KeyStore, DataStore, DataStoreORM } from '@veramo/data-store';
import { DIDManager } from '@veramo/did-manager';
import { DIDResolverPlugin } from '@veramo/did-resolver';
import { CredentialPlugin } from '@veramo/credential-w3c';
import { CredentialProviderLD, LdDefaultContexts, ... } from '@veramo/credential-ld';
import { Cheqd, getResolver as CheqdDidResolver } from '@cheqd/did-provider-cheqd';
import { getDidKeyResolver } from '@veramo/did-provider-key';
import { Resolver } from 'did-resolver';
import type { DataSource } from 'typeorm';

export class VeramoFactory {
  /**
   * Create Veramo agent with Cheqd support
   * Based on Cheqd Studio's production implementation
   * 
   * REMOVED: CustomerEntity, Stripe, Logto dependencies
   * PURE: Only identity operations
   */
  static createAgent(config: VeramoAgentConfig): TAgent {
    const plugins: IAgentPlugin[] = [];

    // Core persistence (Veramo entities)
    plugins.push(new DataStore(config.dbConnection));
    plugins.push(new DataStoreORM(config.dbConnection));

    // DID Management
    const providers = this.getDIDProviders(config.network);
    plugins.push(
      new DIDManager({
        store: new DIDStore(config.dbConnection),
        defaultProvider: `did:cheqd:${config.network}`,
        providers,
      })
    );

    // Key Management
    plugins.push(
      new KeyManager({
        store: new KeyStore(config.dbConnection),
        kms: this.getKMS(),
      })
    );

    // DID Resolution
    const resolverUrl = config.network === 'testnet'
      ? 'https://resolver.cheqd.network/1.0/identifiers/'
      : 'https://resolver.cheqd.net/1.0/identifiers/';

    plugins.push(
      new DIDResolverPlugin({
        resolver: new Resolver({
          ...CheqdDidResolver({ url: resolverUrl }),
          ...getDidKeyResolver(),
        })
      })
    );

    // Credential Operations
    const credentialProviderLD = new CredentialProviderLD({
      contextMaps: [LdDefaultContexts],
      suites: [
        new VeramoJsonWebSignature2020(),
        new VeramoEd25519Signature2018(),
        new VeramoEd25519Signature2020(),
      ],
    });

    plugins.push(
      new CredentialPlugin({
        issuers: [credentialProviderLD],
      })
    );

    // Cheqd Provider (optional - for on-chain operations)
    if (config.cheqd) {
      plugins.push(
        new Cheqd({
          providers: this.getCheqdProviders(config)
        })
      );
    }

    // Custom plugins
    if (config.customPlugins) {
      plugins.push(...config.customPlugins);
    }

    return createAgent({ plugins });
  }

  private static getDIDProviders(network: string) {
    // Copy from Studio but without customer references
    // ...
  }

  private static getCheqdProviders(config: VeramoAgentConfig) {
    // Copy from Studio's cheqdProviders setup
    // ...
  }

  private static getKMS() {
    // Copy from Studio's KMS setup
    // ...
  }
}
```

**Test**:
```typescript
// src/core/agents/veramo/__tests__/factory.test.ts
import { VeramoFactory } from '../factory';
import { DataSource } from 'typeorm';

describe('VeramoFactory', () => {
  let dataSource: DataSource;
  
  beforeAll(async () => {
    dataSource = await createTestDataSource();
  });

  it('creates agent for testnet', () => {
    const agent = VeramoFactory.createAgent({
      dbConnection: dataSource,
      network: 'testnet'
    });
    
    expect(agent).toBeDefined();
    expect(agent.didManagerCreate).toBeDefined();
  });

  it('creates agent with Cheqd provider', () => {
    const agent = VeramoFactory.createAgent({
      dbConnection: dataSource,
      network: 'testnet',
      cheqd: {
        rpcUrl: 'https://rpc.cheqd.network',
        cosmosPayerSeed: 'test seed'
      }
    });
    
    expect(agent.cheqdCreateIdentifier).toBeDefined();
  });
});
```

---

#### Day 2: Key Operations

**File**: `src/core/key-management/veramo/key-operations.ts`

**Extract from Studio agent.ts lines 166-195**:
```typescript
import type { TAgent, IKeyManager, IKey } from '@veramo/core';
import { SupportedKeyTypes } from '@veramo/utils';

export class VeramoKeyOperations {
  constructor(private agent: TAgent<IKeyManager>) {}

  /**
   * Create new key
   * Based on Studio's createKey (agent.ts:166)
   * REMOVED: Customer parameter
   */
  async createKey(
    type: SupportedKeyTypes = SupportedKeyTypes.Ed25519,
    metadata?: Record<string, any>
  ): Promise<IKey> {
    const [kms] = await this.agent.keyManagerGetKeyManagementSystems();
    return await this.agent.keyManagerCreate({
      type: type || 'Ed25519',
      kms,
      meta: metadata  // Generic metadata (Studio can add customerId here)
    });
  }

  /**
   * Import existing key
   * Based on Studio's importKey (agent.ts:175)
   */
  async importKey(
    privateKeyHex: string,
    type: SupportedKeyTypes = SupportedKeyTypes.Ed25519
  ): Promise<IKey> {
    const [kms] = await this.agent.keyManagerGetKeyManagementSystems();
    return await this.agent.keyManagerImport({
      type: type || 'Ed25519',
      kms,
      privateKeyHex,
    });
  }

  /**
   * Get key by ID
   * Based on Studio's getKey (agent.ts:188)
   */
  async getKey(kid: string): Promise<IKey> {
    return await this.agent.keyManagerGet({ kid });
  }

  /**
   * Export key (public + optionally private)
   * Based on Studio's exportKey (agent.ts:192)
   */
  async exportKey(kid: string): Promise<IKey> {
    return await this.agent.keyManagerGet({ kid });
  }

  /**
   * List all keys
   * NOTE: Returns ALL keys - Studio filters by customer
   */
  async listKeys(): Promise<IKey[]> {
    return await this.agent.keyManagerFind();
  }

  /**
   * Delete key
   */
  async deleteKey(kid: string): Promise<boolean> {
    return await this.agent.keyManagerDelete({ kid });
  }
}
```

---

#### Day 3: StatusList Operations

**File**: `src/core/revocation/veramo/status-list-operations.ts`

**Extract from Studio agent.ts lines 500-800, REMOVE payment logic**:
```typescript
import type { TAgent } from '@veramo/core';
import type { 
  ICheqdCreateStatusList2021Args,
  ICheqdBroadcastStatusListArgs,
  ICheqdCheckCredentialStatusWithStatusListArgs,
  ICheqdRevokeBulkCredentialsWithStatusListArgs,
  ICheqdSuspendBulkCredentialsWithStatusListArgs,
  StatusList2021,
  TransactionResult
} from '@cheqd/did-provider-cheqd';

export class VeramoStatusListOperations {
  constructor(private agent: TAgent) {}

  /**
   * Create StatusList2021
   * Based on Studio's implementation
   * REMOVED: Payment condition creation, customer tracking
   */
  async createStatusList(options: {
    did: string;
    statusListName: string;
    statusPurpose: 'revocation' | 'suspension';
    encrypted?: boolean;
    length?: number;
    encoding?: string;
  }): Promise<StatusList2021> {
    const args: ICheqdCreateStatusList2021Args = {
      kms: 'local',
      did: options.did,
      statusListName: options.statusListName,
      statusPurpose: options.statusPurpose,
      encrypted: options.encrypted || false,
      // NO paymentConditions - that's Studio's business logic
      length: options.length,
      encoding: options.encoding,
    };

    return await this.agent.cheqdCreateStatusList2021(args);
  }

  /**
   * Broadcast status list to chain
   * REMOVED: Fee payment tracking
   */
  async broadcastStatusList(options: {
    did: string;
    statusListName: string;
    statusPurpose: 'revocation' | 'suspension';
  }): Promise<TransactionResult> {
    const args: ICheqdBroadcastStatusListArgs = {
      kms: 'local',
      ...options,
    };

    // Just broadcast - no payment/customer tracking
    return await this.agent.cheqdBroadcastStatusList2021(args);
  }

  /**
   * Check credential status
   * REMOVED: makeFeePayment option (Studio handles payment separately)
   */
  async checkStatus(options: {
    credential: VerifiableCredential;
    statusListName: string;
  }): Promise<{ checked: boolean; revoked: boolean; suspended: boolean }> {
    const args: ICheqdCheckCredentialStatusWithStatusListArgs = {
      credential: options.credential,
      statusListName: options.statusListName,
      // NO makeFeePayment - caller handles payment externally
    };

    return await this.agent.cheqdCheckCredentialStatusWithStatusList2021(args);
  }

  /**
   * Revoke credentials in bulk
   */
  async revokeCredentials(options: {
    statusListName: string;
    statusListVersion?: string;
    indices: number[];
  }): Promise<TransactionResult> {
    const args: ICheqdRevokeBulkCredentialsWithStatusListArgs = {
      kms: 'local',
      ...options,
    };

    return await this.agent.cheqdRevokeBulkCredentialsWithStatusList2021(args);
  }

  /**
   * Suspend credentials in bulk
   */
  async suspendCredentials(options: {
    statusListName: string;
    indices: number[];
  }): Promise<TransactionResult> {
    const args: ICheqdSuspendBulkCredentialsWithStatusListArgs = {
      kms: 'local',
      ...options,
    };

    return await this.agent.cheqdSuspendBulkCredentialsWithStatusList2021(args);
  }

  /**
   * Unsuspend credentials
   */
  async unsuspendCredentials(options: {
    statusListName: string;
    indices: number[];
  }): Promise<TransactionResult> {
    return await this.agent.cheqdUnsuspendBulkCredentialsWithStatusList2021({
      kms: 'local',
      ...options,
    });
  }

  /**
   * Search for status list
   */
  async searchStatusList(options: {
    did: string;
    statusListName: string;
    statusPurpose: 'revocation' | 'suspension';
  }): Promise<{ found: boolean; resource?: StatusList2021 }> {
    try {
      const result = await this.agent.cheqdSearchStatusList2021(options);
      return { found: true, resource: result };
    } catch (error) {
      return { found: false };
    }
  }
}
```

---

#### Day 4: DID Operations

**File**: `src/core/did/veramo/did-operations.ts`

```typescript
import type { TAgent, IDIDManager, IIdentifier, DIDDocument } from '@veramo/core';

export class VeramoDIDOperations {
  constructor(private agent: TAgent<IDIDManager>) {}

  /**
   * Create DID
   * Based on Studio agent.ts:196
   * REMOVED: Customer parameter
   */
  async createDid(
    network: 'testnet' | 'mainnet',
    didDocument?: Partial<DIDDocument>
  ): Promise<IIdentifier> {
    const [kms] = await this.agent.keyManagerGetKeyManagementSystems();

    return await this.agent.didManagerCreate({
      kms,
      provider: `did:cheqd:${network}`,
      options: {
        network,
        ...(didDocument && { document: didDocument })
      }
    });
  }

  /**
   * Update DID document
   * Based on Studio agent.ts:250
   */
  async updateDid(
    did: string,
    didDocument: Partial<DIDDocument>
  ): Promise<IIdentifier> {
    return await this.agent.didManagerUpdate({
      did,
      document: didDocument,
    });
  }

  /**
   * Deactivate DID
   */
  async deactivateDid(did: string): Promise<TransactionResult> {
    return await this.agent.cheqdDeactivateIdentifier({
      kms: 'local',
      did,
    });
  }

  /**
   * Resolve DID
   */
  async resolveDid(did: string): Promise<DIDResolutionResult> {
    return await this.agent.resolveDid({ didUrl: did });
  }

  /**
   * Import DID with keys
   */
  async importDid(
    did: string,
    keys: MinimalImportableKey[],
    privateKeys?: string[]
  ): Promise<IIdentifier> {
    return await this.agent.didManagerImport({
      did,
      keys,
      ...(privateKeys && { privateKeys })
    });
  }

  /**
   * List DIDs
   * NOTE: Returns ALL DIDs - Studio filters by customer
   */
  async listDids(): Promise<IIdentifier[]> {
    return await this.agent.didManagerFind();
  }
}
```

---

#### Day 5: DLR Operations

**File**: `src/core/resource/veramo/dlr-operations.ts`

```typescript
import type { TAgent } from '@veramo/core';
import type { ResourcePayload } from '@cheqd/did-provider-cheqd';

export class VeramoDLROperations {
  constructor(private agent: TAgent) {}

  /**
   * Create DID-Linked Resource
   * Based on Studio agent.ts:400-450
   * REMOVED: Customer parameter, payment tracking
   */
  async createResource(options: {
    did: string;
    resourcePayload: ResourcePayload;
    network: 'testnet' | 'mainnet';
  }): Promise<{ resourceId: string; transactionHash: string }> {
    const result = await this.agent.cheqdCreateLinkedResource({
      kms: 'local',
      did: options.did,
      resourcePayload: options.resourcePayload,
      network: options.network,
    });

    return {
      resourceId: result.resourceMetadata.resourceId,
      transactionHash: result.transactionHash
    };
  }

  /**
   * Query resources by DID
   */
  async queryResources(
    did: string,
    resourceType?: string
  ): Promise<Resource[]> {
    return await this.agent.cheqdQueryResources({
      did,
      ...(resourceType && { type: resourceType })
    });
  }

  /**
   * Get specific resource
   */
  async getResource(
    did: string,
    resourceId: string
  ): Promise<Resource> {
    return await this.agent.cheqdGetResource({
      did,
      resourceId
    });
  }
}
```

---

## Removal Rules (Code Transformation)

### Rule 1: Remove All Customer References

**Studio Code (DON'T COPY)**:
```typescript
async createKey(agent, type, customer: CustomerEntity) {
  const key = await agent.keyManagerCreate({ ... });
  key.customer = customer;  // ❌ REMOVE
  await this.trackUsage(customer);  // ❌ REMOVE
  return key;
}
```

**SDK Code (EXTRACT THIS)**:
```typescript
async createKey(type: string, metadata?: any): Promise<IKey> {
  const key = await this.agent.keyManagerCreate({ 
    type, 
    kms: 'local',
    meta: metadata  // Caller can add { customerId: '...' } if needed
  });
  return key;
}
```

---

### Rule 2: Remove All Payment Logic

**Studio Code (DON'T COPY)**:
```typescript
async createStatusList(..., paymentConditions?) {
  const args = {
    ...,
    paymentConditions: this.buildPaymentConditions(...)  // ❌ REMOVE
  };
  
  const result = await agent.cheqdCreateStatusList2021(args);
  await this.billing.trackStatusListCreation(customer);  // ❌ REMOVE
  return result;
}
```

**SDK Code (EXTRACT THIS)**:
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

---

### Rule 3: Remove All Stripe/Logto Imports

**Studio Imports (DON'T COPY)**:
```typescript
import { FeeAnalyzer } from '../helpers/fee-analyzer';  // ❌ REMOVE
import Stripe from 'stripe';  // ❌ REMOVE
import { requireAuth } from '../middleware/authentication';  // ❌ REMOVE
import type { CustomerEntity } from '../database/entities/customer.entity';  // ❌ REMOVE
```

**SDK Imports (PURE)**:
```typescript
import type { TAgent, IKeyManager } from '@veramo/core';  // ✅ Keep
import { Cheqd } from '@cheqd/did-provider-cheqd';  // ✅ Keep
import type { DataSource } from 'typeorm';  // ✅ Keep
// NO business logic imports
```

---

### Rule 4: Configuration Over Environment

**Studio Code (Env-dependent)**:
```typescript
const rpcUrl = process.env.TESTNET_RPC_URL;
const seed = process.env.DEFAULT_FEE_PAYER_MNEMONIC;
```

**SDK Code (Explicit config)**:
```typescript
// Force caller to provide config
createAgent(config: {
  network: 'testnet',
  cheqd: {
    rpcUrl: string,  // REQUIRED
    cosmosPayerSeed: string  // REQUIRED (or optional)
  }
})
```

---

## Testing Strategy

### SDK Tests (Standalone)
```typescript
// Can test without Studio, without database
describe('VeramoKeyOperations', () => {
  const mockAgent = {
    keyManagerCreate: vi.fn(),
    keyManagerGetKeyManagementSystems: vi.fn(() => ['local'])
  };

  it('creates key', async () => {
    const ops = new VeramoKeyOperations(mockAgent as any);
    await ops.createKey('Ed25519', { alias: 'test' });
    
    expect(mockAgent.keyManagerCreate).toHaveBeenCalledWith({
      type: 'Ed25519',
      kms: 'local',
      meta: { alias: 'test' }
    });
  });
});
```

### Integration Tests (With Real Veramo)
```typescript
// Test with actual TypeORM database
describe('VeramoFactory Integration', () => {
  it('creates working agent', async () => {
    const dataSource = await createTestDataSource();
    const agent = VeramoFactory.createAgent({
      dbConnection: dataSource,
      network: 'testnet'
    });

    // Should create real DID
    const did = await agent.didManagerCreate({
      provider: 'did:key'
    });

    expect(did.did).toMatch(/^did:key:/);
  });
});
```

---

## Deliverables Checklist

### Week 1:
- [ ] Extraction inventory document
- [ ] SDK directory structure created
- [ ] Dependencies added to SDK
- [ ] Interface definitions created
- [ ] Stub files created

### Week 2:
- [ ] VeramoFactory extracted and tested
- [ ] VeramoKeyOperations extracted and tested
- [ ] VeramoDIDOperations extracted and tested
- [ ] VeramoStatusListOperations extracted and tested
- [ ] VeramoDLROperations extracted and tested
- [ ] All SDK tests passing
- [ ] SDK v0.2.0 published

### Documentation:
- [ ] SDK API docs updated
- [ ] Migration guide for Studio (future)
- [ ] Examples of SDK usage
- [ ] Comparison: Studio vs SDK patterns

---

## Future Studio Refactor (Not Now - Just Document)

**File to Create**: `STUDIO_FUTURE_REFACTOR.md`

```markdown
# How Studio Will Use SDK (Future)

When Studio team is ready, they can refactor to use SDK:

## Before (Current):
```typescript
// 1,044 lines of Veramo boilerplate in agent.ts
```

## After (Using SDK):
```typescript
import { 
  VeramoFactory,
  VeramoKeyOperations,
  VeramoStatusListOperations 
} from '@openverifiable/id-sdk';

export class StudioIdentityService {
  async createAgent(customer: CustomerEntity) {
    // SDK creates agent
    const agent = VeramoFactory.createAgent({
      dbConnection: this.db,
      network: 'testnet'
    });
    
    // Studio wraps with customer context
    return new CustomerScopedAgent(agent, customer);
  }
  
  async createKey(customer: CustomerEntity, type: string) {
    // SDK does Veramo work
    const key = await new VeramoKeyOperations(this.agent).createKey(type, {
      customerId: customer.customerId  // Add customer to metadata
    });
    
    // Studio adds business logic
    await this.billing.trackKeyCreation(customer);
    await this.analytics.logKeyCreated(customer);
    
    return key;
  }
}
```

**Savings**: 700+ lines removed from Studio
```
---

**Status**: Ready to Execute  
**Owner**: SDK Team  
**Timeline**: Week 2-3  
**Next Steps**: Begin Day 1 extraction


