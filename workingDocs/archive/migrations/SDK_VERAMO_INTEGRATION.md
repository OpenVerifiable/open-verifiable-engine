# SDK Veramo Integration Guide

**Purpose**: How SDK provides Studio-quality Veramo operations  
**Audience**: SDK developers extracting from Studio  
**Timeline**: Week 2-3  

---

## Overview

This guide details how to extract Cheqd Studio's Veramo patterns into the SDK, creating a reusable Veramo layer that:
1. ✅ Uses Studio's proven patterns
2. ✅ Removes Studio-specific dependencies (Customer, Stripe, Logto)
3. ✅ Works with Studio's database (Veramo entities)
4. ✅ Enables Engine to use same patterns

---

## Shared Database Architecture

### Database Tables (All Systems Share)

```sql
-- Veramo Core Tables (SDK, Studio, Engine share these)
key (from @veramo/data-store)
  ├── kid (PK)
  ├── type
  ├── publicKeyHex
  ├── privateKeyHex (encrypted)
  ├── kms
  └── meta (JSONB) ← Studio adds { customerId }, Engine adds { entityId }

identifier (from @veramo/data-store)
  ├── did (PK)
  ├── alias
  ├── provider
  └── controllerKeyId

message (from @veramo/data-store)
  └── DIDComm messages

credential (from @veramo/data-store)
  └── Issued VCs

presentation (from @veramo/data-store)
  └── VPs

-- Studio Extensions (Studio only)
customer
  └── Multi-tenant customers

payment
  └── Stripe payments

subscription
  └── SaaS tiers

-- Engine Extensions (Engine only)
trust_records
  └── Content evidence
```

### How Systems Use Shared Tables

**SDK** (Single-tenant by default):
```typescript
// Creates keys with generic metadata
const key = await keyOps.createKey('Ed25519', {
  alias: 'my-key'
});

// Stored in 'key' table:
// { kid: '...', type: 'Ed25519', meta: { alias: 'my-key' } }
```

**Studio** (Adds customer to metadata):
```typescript
// Wraps SDK, adds customerId
const key = await sdk.createKey('Ed25519', {
  customerId: customer.customerId,
  alias: 'my-key'
});

// Stored in 'key' table:
// { kid: '...', meta: { customerId: 'cust_123', alias: 'my-key' } }

// Then links in customer table
await KeyEntity.update({ kid, customer });
```

**Engine** (Adds entityId to metadata):
```typescript
// Uses SDK, adds entityId
const key = await sdk.createKey('Ed25519', {
  entityId: 'did:ove:entity123'
});

// Stored in 'key' table:
// { kid: '...', meta: { entityId: 'did:ove:entity123' } }
```

**Result**: Same database, different metadata, all systems compatible.

---

## Extraction Patterns

### Pattern 1: Veramo Agent Creation

**Studio's Implementation** (agent.ts:88-164):
```typescript
public createVeramoAgent({
  providers,
  kms,
  dbConnection,
  cheqdProviders,
  enableResolver,
  enableCredential,
}: CreateAgentRequest): VeramoAgent {
  const plugins: IAgentPlugin[] = [];
  
  plugins.push(new DataStore(dbConnection));
  plugins.push(new DataStoreORM(dbConnection));
  
  if (providers) {
    plugins.push(new DIDManager({
      store: new DIDStore(dbConnection),
      defaultProvider: 'did:cheqd:mainnet',
      providers,
    }));
  }
  
  // ... more plugins
  
  return createAgent({ plugins });
}
```

**SDK Extraction** (Pure, Configurable):
```typescript
// src/core/agents/veramo/factory.ts

export class VeramoFactory {
  /**
   * Create Veramo agent
   * Pattern from Cheqd Studio (agent.ts:88-164)
   * 
   * @param config - Agent configuration
   * @returns Configured Veramo agent
   */
  static createAgent(config: VeramoAgentConfig): TAgent {
    const plugins: IAgentPlugin[] = [];

    // Always include persistence
    plugins.push(new DataStore(config.dbConnection));
    plugins.push(new DataStoreORM(config.dbConnection));

    // DID Management
    const providers = this.buildDIDProviders(config.network);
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
        kms: { local: new KeyManagementSystem() },
      })
    );

    // DID Resolution
    plugins.push(this.buildResolver(config.network));

    // Credential Plugin
    plugins.push(this.buildCredentialPlugin());

    // Optional: Cheqd Provider (for on-chain operations)
    if (config.cheqd) {
      plugins.push(this.buildCheqdProvider(config));
    }

    return createAgent({ plugins });
  }

  private static buildDIDProviders(network: string) {
    // Extract from Studio but make network-agnostic
  }

  private static buildResolver(network: string) {
    const resolverUrl = network === 'testnet'
      ? 'https://resolver.cheqd.network/1.0/identifiers/'
      : 'https://resolver.cheqd.net/1.0/identifiers/';

    return new DIDResolverPlugin({
      resolver: new Resolver({
        ...CheqdDidResolver({ url: resolverUrl }),
        ...getDidKeyResolver(),
      })
    });
  }

  private static buildCredentialPlugin() {
    const provider = new CredentialProviderLD({
      contextMaps: [LdDefaultContexts],
      suites: [
        new VeramoJsonWebSignature2020(),
        new VeramoEd25519Signature2018(),
        new VeramoEd25519Signature2020(),
      ],
    });

    return new CredentialPlugin({
      issuers: [provider],
    });
  }

  private static buildCheqdProvider(config: VeramoAgentConfig) {
    // Extract from Studio's cheqdProviders logic
  }
}
```

---

### Pattern 2: StatusList Operations

**Studio's Implementation** (agent.ts:500-600):
```typescript
async createStatusList2021(
  agent,
  did,
  statusListName,
  statusPurpose,
  encrypted,
  paymentConditions?,  // ❌ Business logic
  customer?            // ❌ Business logic
) {
  const args = {
    kms: 'local',
    did,
    statusListName,
    statusPurpose,
    encrypted,
    paymentConditions: paymentConditions || this.buildDefaultPayment()  // ❌
  };

  const result = await agent.cheqdCreateStatusList2021(args);
  
  // Track for billing
  await this.trackResourceCreation(customer, result);  // ❌
  
  return result;
}
```

**SDK Extraction** (Payment-agnostic):
```typescript
// src/core/revocation/veramo/status-list-operations.ts

export class VeramoStatusListOperations {
  constructor(private agent: TAgent) {}

  /**
   * Create StatusList2021
   * Pattern from Studio (agent.ts:500-600)
   * REMOVED: Payment conditions, customer tracking
   * 
   * @param options - StatusList configuration
   * @returns Created status list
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
      length: options.length || 140000,
      encoding: options.encoding || 'base64url',
      // NO paymentConditions - pure StatusList creation
    };

    return await this.agent.cheqdCreateStatusList2021(args);
  }

  /**
   * Get payment info (if list is encrypted)
   * SDK provides DATA but doesn't PROCESS payment
   */
  getPaymentRequirement(statusList: StatusList2021): {
    paymentRequired: boolean;
    metadata?: any;
  } {
    if (statusList.metadata?.encrypted) {
      return {
        paymentRequired: true,
        metadata: statusList.metadata.paymentConditions  // Just return data
      };
    }
    return { paymentRequired: false };
  }
}
```

**Studio Wraps** (Adds payment processing):
```typescript
// Studio's refactored service
async createStatusList(options, customer: CustomerEntity) {
  // SDK creates list
  const statusList = await sdkStatusOps.createStatusList(options);

  // Studio adds payment conditions if encrypted
  if (options.encrypted) {
    const paymentConditions = this.buildPaymentConditions(customer);
    await this.attachPaymentToResource(statusList, paymentConditions);
    await this.billing.trackEncryptedResource(customer, statusList);
  }

  return statusList;
}
```

---

## TypeORM Entity Sharing

### SDK Uses Base Veramo Entities

```typescript
// SDK's DataSource configuration
import { Entities as VeramoEntities, migrations } from '@veramo/data-store';

export function createSDKDataSource(url: string): DataSource {
  return new DataSource({
    type: 'postgres',
    url,
    entities: VeramoEntities,  // Just Veramo core
    migrations,
    synchronize: false  // Production-safe
  });
}
```

### Studio Extends Veramo Entities

```typescript
// Studio's DataSource (unchanged)
import { Entities as VeramoEntities } from '@veramo/data-store';
import { CustomerEntity, PaymentEntity, ... } from './entities';

export function createStudioDataSource(url: string): DataSource {
  return new DataSource({
    type: 'postgres',
    url,
    entities: [
      ...VeramoEntities,  // Veramo core
      CustomerEntity,     // Studio extension
      PaymentEntity,      // Studio extension
      // ...
    ],
    migrations: [...veramoMigrations, ...studioMigrations]
  });
}
```

### Engine Extends Veramo Entities

```typescript
// Engine's DataSource
import { Entities as VeramoEntities } from '@veramo/data-store';
import { TrustRecordEntity } from '@ove/schemas/entities';

export function createEngineDataSource(url: string): DataSource {
  return new DataSource({
    type: 'postgres',
    url,
    entities: [
      ...VeramoEntities,   // Veramo core (SDK provides)
      TrustRecordEntity,   // Engine extension
    ],
    migrations: [...veramoMigrations, ...engineMigrations]
  });
}
```

**Key**: All three systems share Veramo tables (key, identifier, credential), add their own tables.

---

## Cross-System Visibility Example

### Scenario: Create DID in Studio, Use in Engine

**Step 1: Create DID via Studio UI**
```typescript
// Studio controller
const did = await studioIdentity.createDid(customer, 'testnet');
// Stored in: identifier table with meta.customerId
```

**Step 2: Query from SDK CLI**
```bash
# SDK can see it (same DB)
ove identity did:list
# Output: did:cheqd:testnet:abc123 (created via Studio)
```

**Step 3: Use in Engine for Content Signing**
```typescript
// Engine uses that DID
const engine = new Engine(storage, db, {
  signerDid: 'did:cheqd:testnet:abc123'  // From Studio
});

await engine.ingest(file, 'did:cheqd:testnet:abc123', ...);
// VC issued with Studio-created DID
```

**Step 4: Verify in Studio UI**
```
Studio dashboard shows:
- Customer's DID: did:cheqd:testnet:abc123
- Keys: 2 (1 from Studio, 1 from Engine)
- Credentials: 15 (10 from Studio, 5 from Engine)
```

**Magic**: All systems see each other's data (same Veramo tables).

---

## SDK Package Structure (After Extraction)

```
open-verifiable-id-sdk/src/core/
├── agents/
│   └── veramo/
│       ├── factory.ts              ← FROM STUDIO agent.ts:88-164
│       ├── types.ts
│       └── __tests__/
├── key-management/
│   └── veramo/
│       ├── key-operations.ts       ← FROM STUDIO agent.ts:166-195
│       └── __tests__/
├── did/
│   └── veramo/
│       ├── did-operations.ts       ← FROM STUDIO agent.ts:196-340
│       └── __tests__/
├── credentialing/
│   └── veramo/
│       ├── credential-issuer.ts    ← FROM STUDIO agent.ts:334-426
│       └── __tests__/
├── validation/
│   └── veramo/
│       ├── credential-verifier.ts  ← FROM STUDIO agent.ts:428-499
│       └── __tests__/
├── revocation/
│   └── veramo/
│       ├── status-list-ops.ts      ← FROM STUDIO agent.ts:500-800
│       └── __tests__/
└── resource/
    └── veramo/
        ├── dlr-operations.ts       ← FROM STUDIO agent.ts:400-499
        └── __tests__/
```

**Total SDK Addition**: ~1,500 lines (extracted from Studio's 1,044 + helpers)

---

## Testing Strategy

### 1. Unit Tests (Mock Veramo Agent)
```typescript
// No database needed
const mockAgent = {
  keyManagerCreate: vi.fn(),
  didManagerCreate: vi.fn(),
  // ...
};

describe('VeramoKeyOperations', () => {
  it('creates key via agent', async () => {
    const ops = new VeramoKeyOperations(mockAgent);
    await ops.createKey('Ed25519');
    
    expect(mockAgent.keyManagerCreate).toHaveBeenCalled();
  });
});
```

### 2. Integration Tests (Real Veramo + DB)
```typescript
// Test with actual TypeORM
describe('VeramoFactory Integration', () => {
  let dataSource: DataSource;
  
  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: 'postgres://test:test@localhost:5432/sdk_test',
      entities: VeramoEntities,
      synchronize: true
    });
    await dataSource.initialize();
  });

  it('creates functioning agent', async () => {
    const agent = VeramoFactory.createAgent({
      dbConnection: dataSource,
      network: 'testnet'
    });

    const did = await agent.didManagerCreate({ provider: 'did:key' });
    expect(did.did).toMatch(/^did:key:/);

    // Verify stored in DB
    const stored = await dataSource
      .getRepository('identifier')
      .findOne({ where: { did: did.did } });
    expect(stored).toBeDefined();
  });
});
```

### 3. Compatibility Tests (SDK + Studio DB)
```typescript
// Test SDK works with Studio's database schema
describe('Studio Database Compatibility', () => {
  let studioDb: DataSource;  // Has CustomerEntity
  let sdkAgent: TAgent;

  beforeAll(async () => {
    studioDb = await createStudioDataSource();
    sdkAgent = VeramoFactory.createAgent({
      dbConnection: studioDb,
      network: 'testnet'
    });
  });

  it('SDK creates DID visible to Studio', async () => {
    // SDK creates DID
    const didOps = new VeramoDIDOperations(sdkAgent);
    const did = await didOps.createDid('testnet');

    // Studio can query it
    const studioIdentifier = await studioDb
      .getRepository(IdentifierEntity)
      .findOne({ where: { did: did.did } });

    expect(studioIdentifier).toBeDefined();
    expect(studioIdentifier.did).toBe(did.did);
  });

  it('Studio creates key, SDK can use it', async () => {
    // Studio creates key (with customer)
    const studioKey = await studioDb.getRepository(KeyEntity).save({
      kid: 'test-kid',
      type: 'Ed25519',
      publicKeyHex: '...',
      customer: testCustomer
    });

    // SDK can load and use it
    const sdkKeyOps = new VeramoKeyOperations(sdkAgent);
    const key = await sdkKeyOps.getKey('test-kid');

    expect(key.kid).toBe('test-kid');
    expect(key.meta.customerId).toBe(testCustomer.customerId);
  });
});
```

---

## Configuration Examples

### SDK Standalone (No Studio)
```typescript
import { VeramoFactory } from '@openverifiable/id-sdk';
import { DataSource } from 'typeorm';
import { Entities } from '@veramo/data-store';

const dataSource = new DataSource({
  type: 'postgres',
  url: 'postgres://user:pass@localhost/mydb',
  entities: Entities,  // Just Veramo
  synchronize: true
});

await dataSource.initialize();

const agent = VeramoFactory.createAgent({
  dbConnection: dataSource,
  network: 'testnet'
});

// Pure identity operations, no customers/payments
```

### SDK + Studio (Shared DB)
```typescript
// Studio and SDK point to same database
const DATABASE_URL = 'postgres://postgres:password@localhost:5432/studio_production';

// Studio uses it
const studioDb = createStudioDataSource(DATABASE_URL);  // Has CustomerEntity

// SDK uses same DB
const sdkAgent = VeramoFactory.createAgent({
  dbConnection: studioDb,  // SAME connection
  network: 'mainnet'
});

// Both see each other's DIDs/keys/credentials
```

### SDK + Engine (Shared DB)
```typescript
// Engine and SDK share Veramo tables
const DATABASE_URL = 'postgres://postgres:password@localhost:5432/openverifiable';

const engineDb = new DataSource({
  url: DATABASE_URL,
  entities: [...VeramoEntities, TrustRecordEntity]
});

const agent = VeramoFactory.createAgent({
  dbConnection: engineDb,
  network: 'testnet'
});

// Engine uses SDK's Veramo operations
const didOps = new VeramoDIDOperations(agent);
const engineDid = await didOps.createDid('testnet');

// Stored in shared 'identifier' table
```

---

## Migration Checklist

### For Each Extracted Component:

**1. Copy Code**
```bash
# Find relevant lines in Studio
# Copy to SDK file
```

**2. Remove Business Logic**
```bash
# Delete all references to:
- CustomerEntity
- Stripe
- Logto
- FeeAnalyzer
- payment tracking
- analytics tracking
```

**3. Make Configuration Explicit**
```bash
# Replace process.env with parameters
# Add TypeScript interfaces
```

**4. Add Tests**
```bash
# Unit tests (mocked)
# Integration tests (real DB)
# Compatibility tests (Studio DB)
```

**5. Document**
```bash
# JSDoc with Studio line reference
# Usage examples
# Migration notes
```

**6. Export from SDK**
```typescript
// Update src/core/agents/veramo/index.ts
export * from './factory';
export * from './types';
```

---

## Dependencies to Add to SDK

```json
{
  "dependencies": {
    "@veramo/core": "^6.0.0",
    "@veramo/data-store": "^6.0.0",
    "@veramo/did-manager": "^6.0.0",
    "@veramo/key-manager": "^6.0.0",
    "@veramo/kms-local": "^6.0.0",
    "@veramo/credential-w3c": "^6.0.0",
    "@veramo/credential-ld": "^6.0.0",
    "@veramo/did-resolver": "^6.0.0",
    "@veramo/did-provider-key": "^6.0.0",
    "@cheqd/did-provider-cheqd": "^7.0.0",
    "@cheqd/sdk": "^4.0.0",
    "typeorm": "^0.3.20",
    "did-resolver": "^4.1.0"
  },
  "peerDependencies": {
    "pg": "^8.11.0"  // For Postgres users
  }
}
```

**Note**: Check Studio's exact versions and match them.

---

**Document Owner**: SDK Team  
**Reference**: Cheqd Studio source code  
**Status**: Implementation Guide  
**Next**: Begin extraction (Week 2)


