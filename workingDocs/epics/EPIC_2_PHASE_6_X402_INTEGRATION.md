# EPIC 2 - Phase 6: X.402 Integration & Polish

**Epic:** EPIC 2 - Patreon-Gated Vaults  
**Phase:** 6 of 6 (Final)  
**Duration:** 9 days (1.8 weeks)  
**Status:** 🟡 Ready to Start (After Phase 5 + EPIC 3)  
**Dependencies:** Phase 5 complete, **EPIC 3 (X.402 + USDC) complete**

---

## 📋 Phase Overview

This final phase integrates the Patreon vault system with X.402 payment-gated verification, creating a **unified evidence access model** where both humans (via Patreon) and machines (via X.402 payment) can access appropriate evidence levels.

**What We're Building:**
- ✅ X.402 forensic evidence integration
- ✅ Unified access policy (Patreon OR X.402)
- ✅ Machine verifier forensic bundle access
- ✅ E2E testing and documentation

**Strategic Value:** This completes the **first human + machine provenance economy**, where:
- Supporters get authenticity insights as a membership perk
- Verifiers pay for forensic-level evidence access

---

## 🎯 Phase Goals

1. ✅ Enable forensic bundle access via X.402 payment
2. ✅ Unify Patreon and X.402 access policies
3. ✅ Complete end-to-end testing
4. ✅ Deliver comprehensive documentation

---

## 🎫 Detailed Tickets

### **Ticket 2.15.1: X.402 Evidence Integration**

**Priority:** P0  
**Estimate:** 4 days

#### Overview

Integrate the evidence bundle system with X.402 payment flow, enabling machine verifiers to purchase forensic-level evidence access.

#### Code Implementation

```typescript
// apps/server-cloud/src/services/vault/evidence/x402-integration.ts

import { EvidenceBundleService, type BundleType } from './bundles';
import { DisclosurePolicyService } from './disclosure-policy';
import type { Pool } from 'pg';
import type { TrustRecord } from '@ove/schemas';

export class X402EvidenceService {
  private bundleService: EvidenceBundleService;
  private policyService: DisclosurePolicyService;

  constructor(private db: Pool) {
    this.bundleService = new EvidenceBundleService(db);
    this.policyService = new DisclosurePolicyService(db);
  }

  /**
   * Get evidence bundle based on access method
   * Supports both Patreon tier access AND X.402 payment access
   */
  async getEvidenceByAccessMethod(
    vaultId: string,
    assetHash: string,
    trustRecord: TrustRecord,
    accessMethod: {
      type: 'patreon' | 'x402' | 'public';
      patronTier?: { tierId: string; amountCents: number };
      paymentReceipt?: string; // X.402 payment receipt
    }
  ): Promise<{ bundleType: BundleType; bundle: any }> {
    let bundleType: BundleType;

    switch (accessMethod.type) {
      case 'public':
        bundleType = 'public';
        break;

      case 'patreon':
        if (!accessMethod.patronTier) {
          bundleType = 'public';
        } else {
          bundleType = await this.policyService.getBundleForTier(vaultId, accessMethod.patronTier);
        }
        break;

      case 'x402':
        if (!accessMethod.paymentReceipt) {
          throw new Error('Payment receipt required for X.402 access');
        }
        // Verify payment (assumes EPIC 3 payment verification service)
        const paymentValid = await this.verifyX402Payment(assetHash, accessMethod.paymentReceipt);
        if (!paymentValid) {
          throw new Error('Invalid or expired payment');
        }
        bundleType = 'forensic'; // X.402 always gets forensic bundle
        break;

      default:
        bundleType = 'public';
    }

    const bundle = await this.bundleService.getBundle(vaultId, assetHash, bundleType, trustRecord);

    return { bundleType, bundle: bundle.data };
  }

  /**
   * Verify X.402 payment receipt
   * Integrates with EPIC 3 payment verification
   */
  private async verifyX402Payment(assetHash: string, paymentReceipt: string): Promise<boolean> {
    // Query payments table from EPIC 3
    const result = await this.db.query(
      `SELECT * FROM x402_payments
       WHERE asset_hash = $1 AND payment_receipt = $2
         AND verified = TRUE AND expires_at > NOW()`,
      [assetHash, paymentReceipt]
    );

    return result.rows.length > 0;
  }

  /**
   * Check if X.402 forensic access is available
   */
  async isForensicAccessAvailable(vaultId: string, assetHash: string): Promise<boolean> {
    // Check if asset is in vault
    const result = await this.db.query(
      `SELECT 1 FROM vault_assets WHERE vault_id = $1 AND asset_hash = $2`,
      [vaultId, assetHash]
    );

    return result.rows.length > 0;
  }

  /**
   * Get X.402 offer for forensic evidence
   */
  async getForensicOffer(
    vaultId: string,
    assetHash: string
  ): Promise<{
    offerId: string;
    price: number;
    currency: string;
    description: string;
    paymentAddress: string;
  }> {
    // Generate X.402 offer (integrates with EPIC 3)
    // This would call the X.402 OfferBuilder from EPIC 3
    
    return {
      offerId: `forensic-${vaultId}-${assetHash}`,
      price: 10.0, // $10 for forensic bundle
      currency: 'USDC',
      description: 'Forensic evidence bundle with full TrustRecord, EXIF, and device metadata',
      paymentAddress: process.env.X402_PAYMENT_ADDRESS || '',
    };
  }
}
```

#### API Endpoints

```typescript
// apps/server-cloud/src/routes/vaults.ts (extend)

/**
 * GET /api/v1/vaults/:vaultId/assets/:hash/evidence
 * Get evidence bundle (supports Patreon and X.402 access)
 */
fastify.get('/api/v1/vaults/:vaultId/assets/:hash/evidence', async (request, reply) => {
  const { vaultId, hash } = request.params as { vaultId: string; hash: string };
  const userDid = request.user?.did;
  const paymentReceipt = request.headers['x-payment-receipt'] as string | undefined;

  // Get vault and trust record
  const vault = await fastify.vaultDIDService.getVaultByDID(vaultId);
  if (!vault) {
    return reply.status(404).send({ error: 'Vault not found' });
  }

  const trustRecord = await fastify.trustStore.getRecord(hash);
  if (!trustRecord) {
    return reply.status(404).send({ error: 'Asset not found' });
  }

  const x402Service = new X402EvidenceService(fastify.db);
  const accessControl = new VaultAccessControlService(fastify.db, fastify.redis);

  // Determine access method
  let accessMethod: any;

  if (paymentReceipt) {
    // X.402 payment access
    accessMethod = { type: 'x402', paymentReceipt };
  } else if (userDid) {
    // Patreon tier access
    const patronTier = await accessControl.getPatronTier(userDid, vault.creatorDid);
    accessMethod = { type: 'patreon', patronTier };
  } else {
    // Public access
    accessMethod = { type: 'public' };
  }

  try {
    const { bundleType, bundle } = await x402Service.getEvidenceByAccessMethod(
      vaultId,
      hash,
      trustRecord,
      accessMethod
    );

    return reply.send({
      assetHash: hash,
      bundleType,
      evidence: bundle,
      accessMethod: accessMethod.type,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Payment receipt required')) {
      // Return X.402 offer
      const offer = await x402Service.getForensicOffer(vaultId, hash);
      return reply.status(402).send({
        error: 'Payment Required',
        x402Offer: offer,
      });
    }
    throw error;
  }
});

/**
 * GET /api/v1/vaults/:vaultId/assets/:hash/forensic-offer
 * Get X.402 offer for forensic evidence
 */
fastify.get('/api/v1/vaults/:vaultId/assets/:hash/forensic-offer', async (request, reply) => {
  const { vaultId, hash } = request.params as { vaultId: string; hash: string };

  const x402Service = new X402EvidenceService(fastify.db);
  
  const available = await x402Service.isForensicAccessAvailable(vaultId, hash);
  if (!available) {
    return reply.status(404).send({ error: 'Forensic evidence not available' });
  }

  const offer = await x402Service.getForensicOffer(vaultId, hash);
  return reply.send({ offer });
});
```

#### Acceptance Criteria

- ✅ X.402 payment unlocks forensic bundle
- ✅ Patreon tier unlocks tier-appropriate bundle
- ✅ Public access gets public bundle
- ✅ Unified access policy working
- ✅ HTTP 402 returned when payment required
- ✅ Integration with EPIC 3 payment verification

---

### **Ticket 2.16.1: E2E Testing & Documentation**

**Priority:** P1  
**Estimate:** 5 days

#### E2E Test Scenarios

```typescript
// apps/server-cloud/src/__e2e__/patreon-vault.e2e.test.ts

describe('EPIC 2: Patreon Vault E2E', () => {
  describe('Creator Flow', () => {
    it('should connect Patreon and create vault', async () => {
      // 1. Creator initiates Patreon OAuth
      // 2. OAuth completes successfully
      // 3. Vault created automatically
      // 4. Vault linked to campaign
      // 5. Creator sees vault in dashboard
    });

    it('should add assets to vault with tier requirements', async () => {
      // 1. Creator uploads asset
      // 2. Creator adds to vault
      // 3. Sets content tier: Tier 1
      // 4. Sets evidence tier: Tier 2
      // 5. Asset visible to appropriate patrons
    });

    it('should configure evidence disclosure policy', async () => {
      // 1. Creator opens policy editor
      // 2. Maps Tier 1 → supporter-lite
      // 3. Maps Tier 2 → supporter-pro
      // 4. Saves policy
      // 5. Policy applied to all assets
    });
  });

  describe('Patron Flow', () => {
    it('should unlock vault with Patreon', async () => {
      // 1. Patron clicks "Unlock with Patreon"
      // 2. OAuth redirect to Patreon
      // 3. Patron authorizes
      // 4. Pledge verified
      // 5. Vault unlocked
      // 6. Assets visible
    });

    it('should see tier-appropriate evidence', async () => {
      // 1. Patron (Tier 1) views asset
      // 2. Sees supporter-lite evidence
      // 3. Cannot see supporter-pro evidence
      // 4. Upgrade CTA shown
    });

    it('should receive updated access when tier changes', async () => {
      // 1. Patron has Tier 1 access
      // 2. Webhook: patron upgrades to Tier 2
      // 3. Access updated in real-time
      // 4. Patron now sees supporter-pro evidence
    });
  });

  describe('X.402 Machine Verifier Flow', () => {
    it('should get forensic evidence via X.402 payment', async () => {
      // 1. Verifier requests evidence
      // 2. Receives HTTP 402 with offer
      // 3. Verifier pays USDC
      // 4. Payment verified
      // 5. Forensic bundle returned
      // 6. Full TrustRecord accessible
    });

    it('should deny access without payment', async () => {
      // 1. Verifier requests forensic evidence
      // 2. No payment receipt provided
      // 3. Returns HTTP 402
      // 4. No evidence disclosed
    });
  });

  describe('Unified Access Policy', () => {
    it('should respect both Patreon and X.402 access', async () => {
      // 1. Asset in vault
      // 2. Tier 3 patron gets supporter-master
      // 3. X.402 paid verifier gets forensic
      // 4. Public user gets public
      // 5. All access paths working
    });
  });
});
```

#### Documentation Deliverables

**1. Creator Setup Guide**
```markdown
# Patreon Vault Setup Guide

## Prerequisites
- Active Patreon campaign
- OriginVault account
- At least one uploaded asset

## Steps

### 1. Connect Patreon
1. Go to Settings → Integrations
2. Click "Connect Patreon"
3. Authorize OriginVault
4. Your vault will be created automatically

### 2. Add Assets to Vault
1. Go to your uploads
2. Select assets
3. Click "Add to Patreon Vault"
4. Set tier requirements

### 3. Configure Evidence Disclosure
1. Open Vault Dashboard
2. Go to "Disclosure Policy" tab
3. Map tiers to evidence bundles
4. Save policy

### 4. Share Your Vault
- Share vault URL with supporters
- Patrons auto-unlock based on tier
```

**2. Patron Guide**
```markdown
# Accessing Patreon Vaults

## How It Works
When you support a creator on Patreon, you automatically get access to their OriginVault content based on your tier level.

## Steps

1. **Find Creator's Vault**
   - Visit creator's OriginVault page
   - Look for "Patreon Vault" badge

2. **Unlock with Patreon**
   - Click "Unlock with Patreon"
   - Authorize OriginVault
   - Your tier is verified
   - Vault unlocked!

3. **View Content & Provenance**
   - Browse tier-appropriate assets
   - View authenticity insights
   - See provenance evidence based on your tier
```

**3. API Documentation**
```markdown
# Patreon Vault API

## Endpoints

### Check Vault Access
```
GET /api/v1/vaults/:vaultId/access
Authorization: Bearer <token>

Response:
{
  "hasAccess": true,
  "patronTier": {
    "tierId": "tier-123",
    "tierTitle": "Gold Supporter",
    "amountCents": 1000
  },
  "creatorDid": "did:cheqd:testnet:..."
}
```

### Get Evidence Bundle
```
GET /api/v1/vaults/:vaultId/assets/:hash/evidence
Authorization: Bearer <token> (for Patreon access)
X-Payment-Receipt: <receipt> (for X.402 access)

Response:
{
  "assetHash": "sha256:...",
  "bundleType": "supporter-pro",
  "evidence": { ... },
  "accessMethod": "patreon"
}
```

### Get Forensic Offer (X.402)
```
GET /api/v1/vaults/:vaultId/assets/:hash/forensic-offer

Response:
{
  "offer": {
    "offerId": "forensic-vault-123-hash-456",
    "price": 10.0,
    "currency": "USDC",
    "description": "Forensic evidence bundle",
    "paymentAddress": "0x..."
  }
}
```

#### Unified Access Flow

```mermaid
graph TD
    A[Evidence Request] --> B{Access Method?}
    B -->|Public| C[Public Bundle]
    B -->|Patreon| D{Check Tier}
    B -->|X.402| E{Verify Payment}
    
    D -->|Tier 1| F[Supporter-Lite]
    D -->|Tier 2| G[Supporter-Pro]
    D -->|Tier 3| H[Supporter-Master]
    D -->|None| C
    
    E -->|Valid| I[Forensic Bundle]
    E -->|Invalid| J[HTTP 402 + Offer]
    
    C --> K[Return Evidence]
    F --> K
    G --> K
    H --> K
    I --> K
```

#### Code Implementation

```typescript
// apps/server-cloud/src/routes/evidence.ts (new unified endpoint)

import type { FastifyInstance } from 'fastify';
import { X402EvidenceService } from '../services/vault/evidence/x402-integration';

export async function registerEvidenceRoutes(fastify: FastifyInstance): Promise<void> {
  const x402Evidence = new X402EvidenceService(fastify.db);

  /**
   * Unified evidence endpoint
   * Supports: Public, Patreon tier, X.402 payment
   */
  fastify.get('/api/v1/evidence/:hash', async (request, reply) => {
    const { hash } = request.params as { hash: string };
    const userDid = request.user?.did;
    const paymentReceipt = request.headers['x-payment-receipt'] as string | undefined;

    // Get trust record
    const trustRecord = await fastify.trustStore.getRecord(hash);
    if (!trustRecord) {
      return reply.status(404).send({ error: 'Asset not found' });
    }

    // Find vault containing this asset
    const vaultResult = await fastify.db.query(
      `SELECT v.* FROM vaults v
       JOIN vault_assets va ON v.id = va.vault_id
       WHERE va.asset_hash = $1
       LIMIT 1`,
      [hash]
    );

    if (vaultResult.rows.length === 0) {
      // Asset not in any vault, return public evidence only
      return reply.send({
        assetHash: hash,
        bundleType: 'public',
        evidence: {
          assetHash: trustRecord.assetHash,
          timestamp: trustRecord.timestamp,
          pouVcId: trustRecord.pouVcId,
          publicFlags: trustRecord.flags?.filter(f => f.scope === 'public') || [],
        },
      });
    }

    const vault = vaultResult.rows[0];
    const accessControl = new VaultAccessControlService(fastify.db, fastify.redis);

    // Determine access method
    let accessMethod: any;

    if (paymentReceipt) {
      accessMethod = { type: 'x402', paymentReceipt };
    } else if (userDid) {
      const patronTier = await accessControl.getPatronTier(userDid, vault.creator_did);
      accessMethod = { type: 'patreon', patronTier };
    } else {
      accessMethod = { type: 'public' };
    }

    try {
      const { bundleType, bundle } = await x402Evidence.getEvidenceByAccessMethod(
        vault.id,
        hash,
        trustRecord,
        accessMethod
      );

      return reply.send({
        assetHash: hash,
        bundleType,
        evidence: bundle,
        accessMethod: accessMethod.type,
        vaultId: vault.id,
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('Payment')) {
        // Return X.402 offer
        const offer = await x402Evidence.getForensicOffer(vault.id, hash);
        return reply.status(402).send({
          error: 'Payment Required',
          x402Offer: offer,
        });
      }
      throw error;
    }
  });

  fastify.log.info('✅ Unified evidence routes registered');
}
```

#### Acceptance Criteria

- ✅ Unified endpoint supports all access methods
- ✅ Patreon access works
- ✅ X.402 payment access works
- ✅ Public access works
- ✅ HTTP 402 returned correctly
- ✅ Payment verification integrated with EPIC 3

---

### **Ticket 2.16.2: Comprehensive Testing Suite**

**Priority:** P0  
**Estimate:** 3 days

#### Test Coverage Requirements

**Unit Tests:**
- EvidenceBundleService: >90%
- DisclosurePolicyService: >90%
- X402EvidenceService: >90%
- All UI components: >85%

**Integration Tests:**
- Patreon OAuth flow
- Webhook processing
- Evidence bundle generation
- Access control checks
- API endpoints

**E2E Tests (see above):**
- Creator setup flow
- Patron unlock flow
- X.402 payment flow
- Unified access flow

#### Performance Tests

```typescript
// apps/server-cloud/src/__tests__/performance/vault-access.perf.test.ts

describe('Vault Access Performance', () => {
  it('should handle 1000 access checks/second', async () => {
    const start = Date.now();
    const promises = Array(1000).fill(0).map(() =>
      accessControl.isPatronOf('patron', 'creator')
    );
    await Promise.all(promises);
    const duration = Date.now() - start;
    
    expect(duration).toBeLessThan(1000); // <1 second for 1000 checks
  });

  it('should generate 100 bundles/second', async () => {
    const start = Date.now();
    const promises = Array(100).fill(0).map(() =>
      bundleService.generateBundle(vaultId, hash, 'supporter-pro', trustRecord)
    );
    await Promise.all(promises);
    const duration = Date.now() - start;
    
    expect(duration).toBeLessThan(1000);
  });
});
```

#### Acceptance Criteria

- ✅ All unit tests passing
- ✅ All integration tests passing
- ✅ All E2E tests passing
- ✅ Performance tests passing
- ✅ Code coverage >85%
- ✅ No critical bugs
- ✅ Load testing complete

---

### **Ticket 2.16.3: Documentation & Launch Prep**

**Priority:** P1  
**Estimate:** 2 days

#### Documentation Checklist

- [ ] Creator setup guide
- [ ] Patron user guide
- [ ] API reference (OpenAPI complete)
- [ ] Integration guide for X.402
- [ ] Troubleshooting guide
- [ ] Security best practices
- [ ] Deployment runbook
- [ ] Migration guide

#### Launch Checklist

- [ ] All tests green
- [ ] Documentation published
- [ ] Security audit complete
- [ ] Performance benchmarks met
- [ ] Monitoring configured
- [ ] Beta users identified
- [ ] Support team trained
- [ ] Rollback plan documented

---

## 📊 Phase Success Criteria

### Completion Checklist

- [ ] All 3 tickets completed
- [ ] X.402 integration working
- [ ] E2E tests passing
- [ ] Documentation complete
- [ ] Ready for production deployment

### Performance Targets

- ✅ Evidence API: <500ms (any access method)
- ✅ X.402 payment verification: <2 seconds
- ✅ Forensic bundle generation: <3 seconds
- ✅ Cache hit rate: >70%

### Quality Metrics

- ✅ E2E test suite: >95% pass rate
- ✅ Code coverage: >85%
- ✅ Zero critical bugs
- ✅ Security audit passed

---

## 🎉 EPIC 2 Completion

Upon Phase 6 completion, EPIC 2 is **100% complete** and ready for production:

### What You've Built

✅ **Patreon OAuth Integration**
- Token management with encryption
- Campaign and tier fetching
- Real-time webhook processing

✅ **Vault Infrastructure**
- Vault DID creation and management
- Hierarchical storage organization
- Access control with caching

✅ **Evidence Disclosure System**
- 5-tier evidence bundle system
- Configurable disclosure policies
- Tier-based access control

✅ **Unified Access Model**
- Human access (Patreon tiers)
- Machine access (X.402 payment)
- Public access (free tier)

✅ **Creator & Patron Experience**
- Vault management dashboard
- Patreon unlock flow
- Provenance visualization
- Policy configuration

### Business Impact

- 🎨 **Creators:** Can monetize both content AND provenance
- 💰 **Revenue Model:** Tier-based evidence access is unique to OriginVault
- 🤖 **Machine Verifiers:** Can purchase forensic-level evidence
- 🌟 **Strategic Differentiation:** First platform with human + machine provenance economy

---

## 🔗 Integration Points

### With Other Epics

- **EPIC 1:** Uses TrustRecords and PoU VCs
- **EPIC 3:** X.402 payment verification
- **EPIC 11:** Risk analysis in evidence bundles
- **EPIC 13:** Vault infrastructure foundation

### External Integrations

- **Patreon API:** OAuth, campaigns, webhooks
- **Base Blockchain:** USDC payment verification (via EPIC 3)
- **Cheqd:** Vault DID resolution

---

## ✅ Definition of Done

- [ ] All 6 phases complete
- [ ] E2E tests passing
- [ ] Documentation published
- [ ] Security audit passed
- [ ] Deployed to production
- [ ] Beta users onboarded
- [ ] Feedback collected
- [ ] Metrics dashboard live

**🎊 EPIC 2 COMPLETE!**


