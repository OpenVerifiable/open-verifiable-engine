# EPIC 2 - Phase 4: Evidence Bundles & Disclosure

**Epic:** EPIC 2 - Patreon-Gated Vaults  
**Phase:** 4 of 6  
**Duration:** 12 days (2.4 weeks)  
**Status:** 🟡 Ready to Start (After Phase 3)  
**Dependencies:** Phase 1-3 complete, EPIC 3 (X.402) helpful but not required

---

## 📋 Phase Overview

This phase implements the evidence bundle system that organizes provenance evidence into tier-based bundles. This is the **strategic value** of EPIC 2 - enabling creators to monetize provenance itself through tiered disclosure.

**What We're Building:**
- ✅ Evidence bundle system (5 bundle types)
- ✅ Disclosure policy system (maps tiers → bundles)
- ✅ Evidence access control integration
- ✅ Evidence retrieval API

---

## 🎯 Phase Goals

1. ✅ Define 5 evidence bundle types (public → forensic)
2. ✅ Implement tier-to-bundle mapping policies
3. ✅ Integrate evidence access with vault access control
4. ✅ Enable both human (Patreon) and machine (X.402) evidence access

---

## 📊 Evidence Bundle Structure

### Bundle Types

| Bundle | Tier Access | Includes | Use Case |
|--------|-------------|----------|----------|
| **public** | Free | PoU summary, hash, timestamp | Public verification |
| **supporter-lite** | Patreon Tier 1 | + duplicate count, flags summary | Casual supporters |
| **supporter-pro** | Patreon Tier 2 | + partial duplicate list, partial EXIF | Engaged supporters |
| **supporter-master** | Patreon Tier 3 | + full provenance, C2PA summary, trust score | Premium supporters |
| **forensic** | X.402 only | + full TrustRecord (decrypted) | Machine verifiers |

### Evidence Fields by Bundle

```typescript
// Public bundle
{
  assetHash: string;
  timestamp: string;
  pouVcId: string;
  publicFlags: string[];
}

// Supporter-lite bundle (extends public)
{
  ...public,
  duplicateCount: number;
  flagsSummary: { category: string; count: number }[];
  trustScore: number;
}

// Supporter-pro bundle (extends lite)
{
  ...supporterLite,
  duplicateMatches: Array<{ hash: string; similarity: number }>;
  partialExif: { timestamp: string; device?: string };
  c2paPresent: boolean;
}

// Supporter-master bundle (extends pro)
{
  ...supporterPro,
  fullProvenance: ProvenanceGraph;
  c2paSummary: C2PASummary;
  riskAnalysis: RiskAnalysis;
  identitySummary?: IdentitySummary;
}

// Forensic bundle (full access)
{
  ...supporterMaster,
  fullTrustRecord: TrustRecord; // Decrypted
  fullExif: ExifData;
  deviceMetadata: DeviceMetadata;
  merkleProof: MerkleProof;
}
```

---

## 🎫 Detailed Tickets

### **Ticket 2.9.1: Evidence Bundle System**

**Priority:** P0  
**Estimate:** 4 days

#### Database Schema

```sql
-- Migration: 011-evidence-bundles.sql

CREATE TABLE IF NOT EXISTS evidence_bundle_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bundle_type TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT,
  fields_included TEXT[] NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT evidence_bundle_type_check CHECK (
    bundle_type IN ('public', 'supporter-lite', 'supporter-pro', 'supporter-master', 'forensic')
  )
);

-- Pre-populate bundle definitions
INSERT INTO evidence_bundle_definitions (bundle_type, display_name, description, fields_included) VALUES
('public', 'Public Summary', 'Basic verification info visible to everyone', ARRAY['assetHash', 'timestamp', 'pouVcId', 'publicFlags']),
('supporter-lite', 'Supporter Lite', 'For Tier 1 supporters', ARRAY['all_public', 'duplicateCount', 'flagsSummary', 'trustScore']),
('supporter-pro', 'Supporter Pro', 'For Tier 2 supporters', ARRAY['all_lite', 'duplicateMatches', 'partialExif', 'c2paPresent']),
('supporter-master', 'Supporter Master', 'For Tier 3 supporters', ARRAY['all_pro', 'fullProvenance', 'c2paSummary', 'riskAnalysis', 'identitySummary']),
('forensic', 'Forensic (X.402)', 'Full evidence for paid verifiers', ARRAY['all_master', 'fullTrustRecord', 'fullExif', 'deviceMetadata', 'merkleProof']);

CREATE TABLE IF NOT EXISTS evidence_bundles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  asset_hash TEXT NOT NULL,
  bundle_type TEXT NOT NULL REFERENCES evidence_bundle_definitions(bundle_type),
  bundle_data JSONB NOT NULL,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  
  CONSTRAINT evidence_bundles_unique UNIQUE (vault_id, asset_hash, bundle_type)
);

CREATE INDEX idx_evidence_bundles_vault_asset ON evidence_bundles(vault_id, asset_hash);
CREATE INDEX idx_evidence_bundles_type ON evidence_bundles(bundle_type);
CREATE INDEX idx_evidence_bundles_expires_at ON evidence_bundles(expires_at);
```

#### Code Implementation

```typescript
// apps/server-cloud/src/services/vault/evidence/bundles.ts

import type { Pool } from 'pg';
import type { TrustRecord } from '@ove/schemas';

export type BundleType = 'public' | 'supporter-lite' | 'supporter-pro' | 'supporter-master' | 'forensic';

export interface EvidenceBundle {
  bundleType: BundleType;
  assetHash: string;
  data: Record<string, unknown>;
  generatedAt: Date;
}

export class EvidenceBundleService {
  constructor(private db: Pool) {}

  /**
   * Generate evidence bundle for an asset
   */
  async generateBundle(
    vaultId: string,
    assetHash: string,
    bundleType: BundleType,
    trustRecord: TrustRecord
  ): Promise<EvidenceBundle> {
    let bundleData: Record<string, unknown>;

    switch (bundleType) {
      case 'public':
        bundleData = this.buildPublicBundle(trustRecord);
        break;
      case 'supporter-lite':
        bundleData = this.buildSupporterLiteBundle(trustRecord);
        break;
      case 'supporter-pro':
        bundleData = this.buildSupporterProBundle(trustRecord);
        break;
      case 'supporter-master':
        bundleData = this.buildSupporterMasterBundle(trustRecord);
        break;
      case 'forensic':
        bundleData = this.buildForensicBundle(trustRecord);
        break;
      default:
        throw new Error(`Unknown bundle type: ${bundleType}`);
    }

    // Store bundle (with 1 hour cache)
    await this.db.query(
      `INSERT INTO evidence_bundles (vault_id, asset_hash, bundle_type, bundle_data, expires_at)
       VALUES ($1, $2, $3, $4, NOW() + INTERVAL '1 hour')
       ON CONFLICT (vault_id, asset_hash, bundle_type) DO UPDATE SET
         bundle_data = $4,
         generated_at = NOW(),
         expires_at = NOW() + INTERVAL '1 hour'`,
      [vaultId, assetHash, bundleType, JSON.stringify(bundleData)]
    );

    return {
      bundleType,
      assetHash,
      data: bundleData,
      generatedAt: new Date(),
    };
  }

  /**
   * Get cached bundle or generate new one
   */
  async getBundle(
    vaultId: string,
    assetHash: string,
    bundleType: BundleType,
    trustRecord: TrustRecord
  ): Promise<EvidenceBundle> {
    // Check for cached bundle
    const result = await this.db.query(
      `SELECT * FROM evidence_bundles
       WHERE vault_id = $1 AND asset_hash = $2 AND bundle_type = $3
         AND expires_at > NOW()`,
      [vaultId, assetHash, bundleType]
    );

    if (result.rows.length > 0) {
      return {
        bundleType,
        assetHash,
        data: result.rows[0].bundle_data,
        generatedAt: result.rows[0].generated_at,
      };
    }

    // Generate new bundle
    return this.generateBundle(vaultId, assetHash, bundleType, trustRecord);
  }

  /**
   * Build public bundle (free tier)
   */
  private buildPublicBundle(trustRecord: TrustRecord): Record<string, unknown> {
    return {
      assetHash: trustRecord.assetHash,
      timestamp: trustRecord.timestamp,
      pouVcId: trustRecord.pouVcId,
      publicFlags: trustRecord.flags?.filter(f => f.scope === 'public') || [],
    };
  }

  /**
   * Build supporter-lite bundle
   */
  private buildSupporterLiteBundle(trustRecord: TrustRecord): Record<string, unknown> {
    const publicData = this.buildPublicBundle(trustRecord);
    
    return {
      ...publicData,
      duplicateCount: trustRecord.metadata?.duplicateCount || 0,
      flagsSummary: this.summarizeFlags(trustRecord.flags || []),
      trustScore: trustRecord.riskScore || 0,
    };
  }

  /**
   * Build supporter-pro bundle
   */
  private buildSupporterProBundle(trustRecord: TrustRecord): Record<string, unknown> {
    const liteData = this.buildSupporterLiteBundle(trustRecord);
    
    return {
      ...liteData,
      duplicateMatches: (trustRecord.metadata?.duplicates || []).slice(0, 5), // First 5
      partialExif: {
        timestamp: trustRecord.metadata?.exif?.timestamp,
        device: trustRecord.metadata?.exif?.make,
      },
      c2paPresent: !!trustRecord.c2paSummary,
    };
  }

  /**
   * Build supporter-master bundle
   */
  private buildSupporterMasterBundle(trustRecord: TrustRecord): Record<string, unknown> {
    const proData = this.buildSupporterProBundle(trustRecord);
    
    return {
      ...proData,
      fullProvenance: trustRecord.metadata?.provenance || {},
      c2paSummary: trustRecord.c2paSummary || null,
      riskAnalysis: {
        score: trustRecord.riskScore,
        flags: trustRecord.flags,
        category: this.categorizeRisk(trustRecord.riskScore || 0),
      },
      identitySummary: trustRecord.metadata?.identity || null,
    };
  }

  /**
   * Build forensic bundle (full access for X.402)
   */
  private buildForensicBundle(trustRecord: TrustRecord): Record<string, unknown> {
    const masterData = this.buildSupporterMasterBundle(trustRecord);
    
    return {
      ...masterData,
      fullTrustRecord: trustRecord, // Complete record
      fullExif: trustRecord.encryptedData?.exif || {}, // Decrypted EXIF
      deviceMetadata: trustRecord.metadata?.device || {},
      merkleProof: trustRecord.metadata?.merkleProof || null,
    };
  }

  /**
   * Summarize flags by category
   */
  private summarizeFlags(flags: any[]): Array<{ category: string; count: number }> {
    const summary = flags.reduce((acc, flag) => {
      const category = flag.category || 'other';
      acc[category] = (acc[category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(summary).map(([category, count]) => ({ category, count }));
  }

  /**
   * Categorize risk score
   */
  private categorizeRisk(score: number): string {
    if (score >= 80) return 'high';
    if (score >= 50) return 'medium';
    if (score >= 20) return 'low';
    return 'minimal';
  }
}
```

#### Acceptance Criteria

- ✅ 5 bundle types defined
- ✅ Each bundle has clear content mapping
- ✅ Bundle generation working
- ✅ Forensic bundle = full TrustRecord
- ✅ Bundles cached for 1 hour
- ✅ Progressive disclosure (each tier includes previous)

---

### **Ticket 2.10.1: Disclosure Policy System**

**Priority:** P0  
**Estimate:** 3 days

#### Database Schema

```sql
-- Migration: 012-disclosure-policies.sql

CREATE TABLE IF NOT EXISTS disclosure_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  policy_name TEXT NOT NULL,
  default_bundle TEXT NOT NULL REFERENCES evidence_bundle_definitions(bundle_type),
  created_by TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT disclosure_policies_vault_unique UNIQUE (vault_id)
);

CREATE TABLE IF NOT EXISTS tier_evidence_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID NOT NULL REFERENCES disclosure_policies(id) ON DELETE CASCADE,
  tier_id TEXT, -- Patreon tier ID, or NULL for default
  tier_amount_min INTEGER, -- Minimum amount in cents, or NULL
  bundle_type TEXT NOT NULL REFERENCES evidence_bundle_definitions(bundle_type),
  priority INTEGER DEFAULT 100,
  
  CONSTRAINT tier_evidence_mappings_unique UNIQUE (policy_id, tier_id)
);

CREATE INDEX idx_disclosure_policies_vault_id ON disclosure_policies(vault_id);
CREATE INDEX idx_tier_evidence_mappings_policy_id ON tier_evidence_mappings(policy_id);
```

#### Code Implementation

```typescript
// apps/server-cloud/src/services/vault/evidence/disclosure-policy.ts

import type { Pool } from 'pg';
import type { BundleType } from './bundles';

export interface DisclosurePolicy {
  id: string;
  vaultId: string;
  policyName: string;
  defaultBundle: BundleType;
  createdBy: string;
}

export interface TierMapping {
  tierId?: string;
  tierAmountMin?: number;
  bundleType: BundleType;
  priority: number;
}

export class DisclosurePolicyService {
  constructor(private db: Pool) {}

  /**
   * Create or update disclosure policy
   */
  async createPolicy(
    vaultId: string,
    policyName: string,
    defaultBundle: BundleType,
    createdBy: string
  ): Promise<DisclosurePolicy> {
    const result = await this.db.query(
      `INSERT INTO disclosure_policies (vault_id, policy_name, default_bundle, created_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (vault_id) DO UPDATE SET
         policy_name = $2,
         default_bundle = $3,
         updated_at = NOW()
       RETURNING *`,
      [vaultId, policyName, defaultBundle, createdBy]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      vaultId: row.vault_id,
      policyName: row.policy_name,
      defaultBundle: row.default_bundle,
      createdBy: row.created_by,
    };
  }

  /**
   * Add tier mapping to policy
   */
  async addTierMapping(
    policyId: string,
    mapping: {
      tierId?: string;
      tierAmountMin?: number;
      bundleType: BundleType;
      priority?: number;
    }
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO tier_evidence_mappings (policy_id, tier_id, tier_amount_min, bundle_type, priority)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (policy_id, tier_id) DO UPDATE SET
         tier_amount_min = $3,
         bundle_type = $4,
         priority = $5`,
      [policyId, mapping.tierId, mapping.tierAmountMin, mapping.bundleType, mapping.priority || 100]
    );
  }

  /**
   * Get bundle type for patron tier
   */
  async getBundleForTier(
    vaultId: string,
    patronTier?: { tierId: string; amountCents: number }
  ): Promise<BundleType> {
    // Get policy
    const policyResult = await this.db.query(
      `SELECT * FROM disclosure_policies WHERE vault_id = $1`,
      [vaultId]
    );

    if (policyResult.rows.length === 0) {
      return 'public'; // Default if no policy
    }

    const policy = policyResult.rows[0];

    if (!patronTier) {
      return policy.default_bundle || 'public';
    }

    // Get tier mappings
    const mappingsResult = await this.db.query(
      `SELECT * FROM tier_evidence_mappings
       WHERE policy_id = $1
         AND (tier_id = $2 OR tier_amount_min <= $3)
       ORDER BY priority ASC, tier_amount_min DESC
       LIMIT 1`,
      [policy.id, patronTier.tierId, patronTier.amountCents]
    );

    if (mappingsResult.rows.length === 0) {
      return policy.default_bundle || 'public';
    }

    return mappingsResult.rows[0].bundle_type;
  }

  /**
   * Get full policy with mappings
   */
  async getPolicy(vaultId: string): Promise<{
    policy: DisclosurePolicy;
    mappings: TierMapping[];
  } | null> {
    const policyResult = await this.db.query(
      `SELECT * FROM disclosure_policies WHERE vault_id = $1`,
      [vaultId]
    );

    if (policyResult.rows.length === 0) return null;

    const policy = policyResult.rows[0];

    const mappingsResult = await this.db.query(
      `SELECT * FROM tier_evidence_mappings WHERE policy_id = $1 ORDER BY priority ASC`,
      [policy.id]
    );

    return {
      policy: {
        id: policy.id,
        vaultId: policy.vault_id,
        policyName: policy.policy_name,
        defaultBundle: policy.default_bundle,
        createdBy: policy.created_by,
      },
      mappings: mappingsResult.rows.map(row => ({
        tierId: row.tier_id,
        tierAmountMin: row.tier_amount_min,
        bundleType: row.bundle_type,
        priority: row.priority,
      })),
    };
  }
}
```

#### Acceptance Criteria

- ✅ Policies stored in database
- ✅ Tier mappings working
- ✅ Override system (tier > amount > default)
- ✅ Policy validation prevents misconfiguration
- ✅ Supports both tier ID and minimum amount matching

---

### **Ticket 2.11.1: Evidence Access Control Integration**

**Priority:** P0  
**Estimate:** 3 days

Extend `VaultAccessControlService` with evidence-specific access checks.

#### Code Implementation

```typescript
// apps/server-cloud/src/services/vault/access-control.ts (extend)

import { EvidenceBundleService } from './evidence/bundles';
import { DisclosurePolicyService } from './evidence/disclosure-policy';

export class VaultAccessControlService extends AccessControlService {
  private bundleService: EvidenceBundleService;
  private policyService: DisclosurePolicyService;

  constructor(db: Pool, redis: Redis) {
    super(db);
    this.redis = redis;
    this.bundleService = new EvidenceBundleService(db);
    this.policyService = new DisclosurePolicyService(db);
  }

  /**
   * Check if patron can access evidence
   * Returns appropriate bundle based on tier
   */
  async canAccessEvidence(
    patronDid: string,
    creatorDid: string,
    vaultId: string,
    assetHash: string
  ): Promise<{ canAccess: boolean; bundleType: BundleType }> {
    // Get patron tier
    const patronTier = await this.getPatronTier(patronDid, creatorDid);

    // Get appropriate bundle for tier
    const bundleType = await this.policyService.getBundleForTier(vaultId, patronTier);

    return {
      canAccess: bundleType !== 'public' || !patronTier, // Public is accessible to all
      bundleType,
    };
  }

  /**
   * Get evidence bundle for patron
   */
  async getEvidenceForPatron(
    patronDid: string,
    creatorDid: string,
    vaultId: string,
    assetHash: string,
    trustRecord: TrustRecord
  ): Promise<EvidenceBundle> {
    const patronTier = await this.getPatronTier(patronDid, creatorDid);
    const bundleType = await this.policyService.getBundleForTier(vaultId, patronTier);

    return this.bundleService.getBundle(vaultId, assetHash, bundleType, trustRecord);
  }
}
```

#### Acceptance Criteria

- ✅ Evidence filtered by tier
- ✅ Higher tiers see more evidence
- ✅ Forensic bundle requires X.402 payment
- ✅ Access decisions cached

---

### **Ticket 2.12.1: Evidence Retrieval API**

**Priority:** P0  
**Estimate:** 2 days

#### API Endpoints

```typescript
// apps/server-cloud/src/routes/vaults.ts (extend)

/**
 * GET /api/v1/vaults/:vaultId/assets/:hash/evidence
 * Get evidence bundle for asset
 */
fastify.get('/api/v1/vaults/:vaultId/assets/:hash/evidence', async (request, reply) => {
  const { vaultId, hash } = request.params as { vaultId: string; hash: string };
  const userDid = request.user?.did;

  if (!userDid) {
    return reply.status(401).send({ error: 'Authentication required' });
  }

  const vault = await fastify.vaultDIDService.getVaultByDID(vaultId);
  if (!vault) {
    return reply.status(404).send({ error: 'Vault not found' });
  }

  // Get trust record
  const trustRecord = await fastify.trustStore.getRecord(hash);
  if (!trustRecord) {
    return reply.status(404).send({ error: 'Asset not found' });
  }

  // Get appropriate evidence bundle
  const accessControl = new VaultAccessControlService(fastify.db, fastify.redis);
  const bundle = await accessControl.getEvidenceForPatron(
    userDid,
    vault.creatorDid,
    vaultId,
    hash,
    trustRecord
  );

  return reply.send({
    assetHash: hash,
    bundleType: bundle.bundleType,
    evidence: bundle.data,
    generatedAt: bundle.generatedAt,
  });
});
```

#### Acceptance Criteria

- ✅ Evidence returned based on tier
- ✅ Unauthorized requests blocked
- ✅ Rate limited
- ✅ Documented in Swagger
- ✅ Response cached

---

## 📊 Phase Success Criteria

### Completion Checklist

- [ ] All 4 tickets completed
- [ ] Migrations 011-012 applied
- [ ] Bundle generation working
- [ ] Disclosure policies functional
- [ ] Evidence API working
- [ ] Integration tests passing

### Performance Targets

- ✅ Bundle generation: <1 second
- ✅ Evidence retrieval (cached): <100ms
- ✅ Evidence retrieval (uncached): <500ms
- ✅ Cache hit rate: >70%

---

## 🔗 Dependencies & Next Steps

**Depends On:**
- Phase 1-3 complete
- TrustRecord schema from EPIC 1

**Blocks:**
- Phase 5 (Frontend - Provenance Viewer)
- Phase 6 (X.402 Integration)

---

## ✅ Definition of Done

- [ ] All code merged
- [ ] Migrations tested
- [ ] 5 bundle types working
- [ ] API documented
- [ ] Ready for Phase 5


