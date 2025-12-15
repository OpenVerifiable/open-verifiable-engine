# EPIC 2 - Phase 3: Access Control & Tier Management

**Epic:** EPIC 2 - Patreon-Gated Vaults  
**Phase:** 3 of 6  
**Duration:** 9 days (1.8 weeks)  
**Status:** 🟡 Ready to Start (After Phase 2)  
**Dependencies:** Phase 1 (Vault Foundation), Phase 2 (Patreon Integration)

---

## 📋 Phase Overview

This phase implements the core access control logic that determines who can access what in a Patreon vault. It builds the `isPatronOf()` function, asset-to-vault mapping, and vault access API endpoints.

**What We're Building:**
- ✅ Tier-based access checking (`isPatronOf()`)
- ✅ Asset-to-vault mapping with tier requirements
- ✅ Vault access API endpoints
- ✅ Redis caching for performance

---

## 🎯 Phase Goals

1. ✅ Implement fast, cached access control checks
2. ✅ Map assets to vaults with content and evidence tier requirements
3. ✅ Create RESTful API for vault access
4. ✅ Support separate tiers for content vs. evidence access

---

## 🎫 Detailed Tickets

### **Ticket 2.4.1: isPatronOf() Implementation**

**Priority:** P0 - Critical Path  
**Estimate:** 3 days

#### Overview

Implement the core access control function that checks if a user is a patron of a creator at a specific tier level.

#### Database Schema

```sql
-- No new tables needed - uses existing patreon_pledges from Phase 2
```

#### Code Implementation

```typescript
// apps/server-cloud/src/services/vault/access-control.ts

import { AccessControlService } from '@ove/vault-manager';
import type { Pool } from 'pg';
import Redis from 'ioredis';

export class VaultAccessControlService extends AccessControlService {
  private redis: Redis;
  private readonly CACHE_TTL = 300; // 5 minutes

  constructor(db: Pool, redis: Redis) {
    super(db);
    this.redis = redis;
  }

  /**
   * Check if a user is a patron of a creator
   * Supports tier-based access checks
   */
  async isPatronOf(
    patronDid: string,
    creatorDid: string,
    requiredTier?: string
  ): Promise<boolean> {
    // Check cache first
    const cacheKey = `patron:${patronDid}:creator:${creatorDid}:tier:${requiredTier || 'any'}`;
    const cached = await this.redis.get(cacheKey);
    
    if (cached !== null) {
      return cached === '1';
    }

    // Query database
    let query = `
      SELECT pp.tier_id, pp.amount_cents, pp.status
      FROM patreon_pledges pp
      WHERE pp.patron_did = $1 
        AND pp.creator_did = $2
        AND pp.status = 'active'
        AND pp.deleted_at IS NULL
    `;

    const params: any[] = [patronDid, creatorDid];

    if (requiredTier) {
      query += ` AND pp.tier_id = $3`;
      params.push(requiredTier);
    }

    const result = await this.db.query(query, params);
    const hasAccess = result.rows.length > 0;

    // Cache result
    await this.redis.setex(cacheKey, this.CACHE_TTL, hasAccess ? '1' : '0');

    return hasAccess;
  }

  /**
   * Get patron's tier for a creator
   */
  async getPatronTier(
    patronDid: string,
    creatorDid: string
  ): Promise<{ tierId: string; tierTitle: string; amountCents: number } | null> {
    const cacheKey = `patron:${patronDid}:creator:${creatorDid}:tier-info`;
    const cached = await this.redis.get(cacheKey);
    
    if (cached) {
      return JSON.parse(cached);
    }

    const result = await this.db.query(
      `SELECT tier_id, tier_title, amount_cents
       FROM patreon_pledges
       WHERE patron_did = $1 
         AND creator_did = $2
         AND status = 'active'
         AND deleted_at IS NULL
       LIMIT 1`,
      [patronDid, creatorDid]
    );

    if (result.rows.length === 0) return null;

    const tierInfo = {
      tierId: result.rows[0].tier_id,
      tierTitle: result.rows[0].tier_title,
      amountCents: result.rows[0].amount_cents,
    };

    await this.redis.setex(cacheKey, this.CACHE_TTL, JSON.stringify(tierInfo));
    return tierInfo;
  }

  /**
   * Check if patron meets minimum tier amount
   */
  async meetsMinimumTier(
    patronDid: string,
    creatorDid: string,
    minimumAmountCents: number
  ): Promise<boolean> {
    const tierInfo = await this.getPatronTier(patronDid, creatorDid);
    if (!tierInfo) return false;
    return tierInfo.amountCents >= minimumAmountCents;
  }

  /**
   * Invalidate cache for patron-creator relationship
   */
  async invalidatePatronCache(patronDid: string, creatorDid: string): Promise<void> {
    const pattern = `patron:${patronDid}:creator:${creatorDid}:*`;
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}
```

#### Testing

```typescript
// apps/server-cloud/src/services/vault/__tests__/access-control.test.ts

describe('VaultAccessControlService', () => {
  let service: VaultAccessControlService;
  let db: Pool;
  let redis: Redis;

  beforeEach(() => {
    // Setup test database and Redis
  });

  it('should check if user is patron', async () => {
    // Create test pledge
    await db.query(
      `INSERT INTO patreon_pledges (pledge_id, patron_did, creator_did, tier_id, amount_cents, status)
       VALUES ('pledge-1', 'did:test:patron', 'did:test:creator', 'tier-1', 1000, 'active')`
    );

    const isPatron = await service.isPatronOf('did:test:patron', 'did:test:creator');
    expect(isPatron).toBe(true);
  });

  it('should cache access checks', async () => {
    const spy = jest.spyOn(db, 'query');
    
    await service.isPatronOf('did:test:patron', 'did:test:creator');
    await service.isPatronOf('did:test:patron', 'did:test:creator');
    
    // Should only query DB once (second is cached)
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('should check tier requirements', async () => {
    await db.query(
      `INSERT INTO patreon_pledges (pledge_id, patron_did, creator_did, tier_id, amount_cents, status)
       VALUES ('pledge-1', 'did:test:patron', 'did:test:creator', 'tier-1', 1000, 'active')`
    );

    const hasTier1 = await service.isPatronOf('did:test:patron', 'did:test:creator', 'tier-1');
    const hasTier2 = await service.isPatronOf('did:test:patron', 'did:test:creator', 'tier-2');
    
    expect(hasTier1).toBe(true);
    expect(hasTier2).toBe(false);
  });
});
```

#### Acceptance Criteria

- ✅ Returns true if patron has active pledge
- ✅ Validates tier if specified
- ✅ Cached for performance (<50ms with cache)
- ✅ Test coverage >90%
- ✅ Handles edge cases (expired pledges, deleted pledges)

---

### **Ticket 2.5.1: Asset-to-Vault Mapping**

**Priority:** P0  
**Estimate:** 3 days

#### Database Schema

```sql
-- Migration: 010-vault-assets.sql

CREATE TABLE IF NOT EXISTS vault_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  asset_hash TEXT NOT NULL,
  content_tier TEXT, -- Minimum tier to view content (tier-id or amount-cents)
  evidence_tier TEXT, -- Minimum tier to view evidence (tier-id or amount-cents)
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  added_by TEXT, -- Creator DID who added it
  display_order INTEGER DEFAULT 0,
  metadata JSONB DEFAULT '{}',
  
  CONSTRAINT vault_assets_unique UNIQUE (vault_id, asset_hash)
);

CREATE INDEX idx_vault_assets_vault_id ON vault_assets(vault_id);
CREATE INDEX idx_vault_assets_asset_hash ON vault_assets(asset_hash);
CREATE INDEX idx_vault_assets_display_order ON vault_assets(vault_id, display_order);
```

#### Code Implementation

```typescript
// apps/server-cloud/src/services/vault/asset-mapper.ts

import type { Pool } from 'pg';

export interface VaultAsset {
  id: string;
  vaultId: string;
  assetHash: string;
  contentTier?: string;
  evidenceTier?: string;
  addedAt: Date;
  addedBy: string;
  displayOrder: number;
  metadata: Record<string, unknown>;
}

export class AssetVaultService {
  constructor(private db: Pool) {}

  /**
   * Add asset to vault with tier requirements
   */
  async addAssetToVault(
    vaultId: string,
    assetHash: string,
    options: {
      contentTier?: string;
      evidenceTier?: string;
      addedBy: string;
      displayOrder?: number;
      metadata?: Record<string, unknown>;
    }
  ): Promise<VaultAsset> {
    const result = await this.db.query(
      `INSERT INTO vault_assets (
        vault_id, asset_hash, content_tier, evidence_tier, 
        added_by, display_order, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (vault_id, asset_hash) DO UPDATE SET
        content_tier = $3,
        evidence_tier = $4,
        display_order = $6,
        metadata = $7
      RETURNING *`,
      [
        vaultId,
        assetHash,
        options.contentTier,
        options.evidenceTier,
        options.addedBy,
        options.displayOrder || 0,
        JSON.stringify(options.metadata || {}),
      ]
    );

    return this.mapRowToAsset(result.rows[0]);
  }

  /**
   * Get assets in vault (filtered by patron tier)
   */
  async getVaultAssets(
    vaultId: string,
    patronTier?: { tierId: string; amountCents: number }
  ): Promise<VaultAsset[]> {
    let query = `
      SELECT * FROM vault_assets
      WHERE vault_id = $1
    `;

    const params: any[] = [vaultId];

    if (patronTier) {
      query += ` AND (
        content_tier IS NULL
        OR content_tier = $2
        OR content_tier::integer <= $3
      )`;
      params.push(patronTier.tierId, patronTier.amountCents);
    }

    query += ` ORDER BY display_order ASC, added_at DESC`;

    const result = await this.db.query(query, params);
    return result.rows.map(row => this.mapRowToAsset(row));
  }

  /**
   * Check if patron can access asset content
   */
  async canAccessContent(
    vaultId: string,
    assetHash: string,
    patronTier?: { tierId: string; amountCents: number }
  ): Promise<boolean> {
    const result = await this.db.query(
      `SELECT content_tier FROM vault_assets 
       WHERE vault_id = $1 AND asset_hash = $2`,
      [vaultId, assetHash]
    );

    if (result.rows.length === 0) return false;

    const contentTier = result.rows[0].content_tier;
    if (!contentTier) return true; // No tier requirement = public

    if (!patronTier) return false; // Tier required but user not patron

    // Check tier match or amount threshold
    if (contentTier === patronTier.tierId) return true;
    if (!isNaN(parseInt(contentTier)) && patronTier.amountCents >= parseInt(contentTier)) {
      return true;
    }

    return false;
  }

  /**
   * Check if patron can access evidence
   */
  async canAccessEvidence(
    vaultId: string,
    assetHash: string,
    patronTier?: { tierId: string; amountCents: number }
  ): Promise<boolean> {
    const result = await this.db.query(
      `SELECT evidence_tier FROM vault_assets 
       WHERE vault_id = $1 AND asset_hash = $2`,
      [vaultId, assetHash]
    );

    if (result.rows.length === 0) return false;

    const evidenceTier = result.rows[0].evidence_tier;
    if (!evidenceTier) return true;

    if (!patronTier) return false;

    if (evidenceTier === patronTier.tierId) return true;
    if (!isNaN(parseInt(evidenceTier)) && patronTier.amountCents >= parseInt(evidenceTier)) {
      return true;
    }

    return false;
  }

  /**
   * Remove asset from vault
   */
  async removeAssetFromVault(vaultId: string, assetHash: string): Promise<void> {
    await this.db.query(
      `DELETE FROM vault_assets WHERE vault_id = $1 AND asset_hash = $2`,
      [vaultId, assetHash]
    );
  }

  private mapRowToAsset(row: any): VaultAsset {
    return {
      id: row.id,
      vaultId: row.vault_id,
      assetHash: row.asset_hash,
      contentTier: row.content_tier,
      evidenceTier: row.evidence_tier,
      addedAt: row.added_at,
      addedBy: row.added_by,
      displayOrder: row.display_order,
      metadata: row.metadata,
    };
  }
}
```

#### Acceptance Criteria

- ✅ Assets mapped to vaults
- ✅ Tier requirements per asset (content and evidence separate)
- ✅ Patron sees only tier-appropriate assets
- ✅ Tier can be tier-id or amount-cents
- ✅ Display order customizable

---

### **Ticket 2.6.1: Vault Access API Endpoints**

**Priority:** P0  
**Estimate:** 3 days

#### API Endpoints

```typescript
// apps/server-cloud/src/routes/vaults.ts

import type { FastifyInstance } from 'fastify';
import { VaultAccessControlService } from '../services/vault/access-control';
import { AssetVaultService } from '../services/vault/asset-mapper';

export async function registerVaultRoutes(fastify: FastifyInstance): Promise<void> {
  const accessControl = new VaultAccessControlService(fastify.db, fastify.redis);
  const assetService = new AssetVaultService(fastify.db);

  /**
   * GET /api/v1/vaults/:vaultId
   * Get vault information
   */
  fastify.get('/api/v1/vaults/:vaultId', async (request, reply) => {
    const { vaultId } = request.params as { vaultId: string };
    const userDid = request.user?.did;

    const vault = await fastify.vaultDIDService.getVaultByDID(vaultId);
    if (!vault) {
      return reply.status(404).send({ error: 'Vault not found' });
    }

    // Check access
    const hasAccess = userDid
      ? await accessControl.isPatronOf(userDid, vault.creatorDid)
      : false;

    return reply.send({
      vaultId: vault.vaultId,
      vaultDid: vault.vaultDid,
      vaultType: vault.vaultType,
      displayName: vault.displayName,
      description: vault.description,
      hasAccess,
    });
  });

  /**
   * GET /api/v1/vaults/:vaultId/assets
   * List assets in vault (filtered by access)
   */
  fastify.get('/api/v1/vaults/:vaultId/assets', async (request, reply) => {
    const { vaultId } = request.params as { vaultId: string };
    const userDid = request.user?.did;

    const vault = await fastify.vaultDIDService.getVaultByDID(vaultId);
    if (!vault) {
      return reply.status(404).send({ error: 'Vault not found' });
    }

    // Get patron tier (if patron)
    const patronTier = userDid
      ? await accessControl.getPatronTier(userDid, vault.creatorDid)
      : null;

    // Get accessible assets
    const assets = await assetService.getVaultAssets(vaultId, patronTier);

    return reply.send({
      vaultId,
      assets: assets.map(asset => ({
        assetHash: asset.assetHash,
        contentTier: asset.contentTier,
        evidenceTier: asset.evidenceTier,
        addedAt: asset.addedAt,
        displayOrder: asset.displayOrder,
      })),
      patronTier: patronTier
        ? { tierId: patronTier.tierId, tierTitle: patronTier.tierTitle }
        : null,
    });
  });

  /**
   * GET /api/v1/vaults/:vaultId/access
   * Check access permissions
   */
  fastify.get('/api/v1/vaults/:vaultId/access', async (request, reply) => {
    const { vaultId } = request.params as { vaultId: string };
    const userDid = request.user?.did;

    if (!userDid) {
      return reply.status(401).send({ error: 'Authentication required' });
    }

    const vault = await fastify.vaultDIDService.getVaultByDID(vaultId);
    if (!vault) {
      return reply.status(404).send({ error: 'Vault not found' });
    }

    const isPatron = await accessControl.isPatronOf(userDid, vault.creatorDid);
    const patronTier = isPatron
      ? await accessControl.getPatronTier(userDid, vault.creatorDid)
      : null;

    return reply.send({
      hasAccess: isPatron,
      patronTier,
      creatorDid: vault.creatorDid,
    });
  });

  /**
   * POST /api/v1/vaults/:vaultId/assets
   * Add asset to vault (creator only)
   */
  fastify.post('/api/v1/vaults/:vaultId/assets', async (request, reply) => {
    const { vaultId } = request.params as { vaultId: string };
    const userDid = request.user?.did;
    const { assetHash, contentTier, evidenceTier, displayOrder, metadata } = request.body as any;

    if (!userDid) {
      return reply.status(401).send({ error: 'Authentication required' });
    }

    const vault = await fastify.vaultDIDService.getVaultByDID(vaultId);
    if (!vault) {
      return reply.status(404).send({ error: 'Vault not found' });
    }

    // Check if user is vault owner
    if (vault.creatorDid !== userDid) {
      return reply.status(403).send({ error: 'Only vault owner can add assets' });
    }

    const asset = await assetService.addAssetToVault(vaultId, assetHash, {
      contentTier,
      evidenceTier,
      addedBy: userDid,
      displayOrder,
      metadata,
    });

    return reply.status(201).send({ asset });
  });

  fastify.log.info('✅ Vault routes registered');
}
```

#### OpenAPI Documentation

```yaml
# Add to OpenAPI spec
paths:
  /api/v1/vaults/{vaultId}:
    get:
      summary: Get vault information
      parameters:
        - name: vaultId
          in: path
          required: true
          schema:
            type: string
      responses:
        200:
          description: Vault information
        404:
          description: Vault not found
  
  /api/v1/vaults/{vaultId}/assets:
    get:
      summary: List vault assets (filtered by access)
      parameters:
        - name: vaultId
          in: path
          required: true
      responses:
        200:
          description: List of accessible assets
    post:
      summary: Add asset to vault (creator only)
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                assetHash:
                  type: string
                contentTier:
                  type: string
                evidenceTier:
                  type: string
      responses:
        201:
          description: Asset added
```

#### Acceptance Criteria

- ✅ Endpoints secured with auth
- ✅ Access control enforced
- ✅ Returns tier-filtered results
- ✅ Swagger docs updated
- ✅ Rate limiting applied
- ✅ Error handling comprehensive

---

## 📊 Phase Success Criteria

### Completion Checklist

- [ ] All 3 tickets completed
- [ ] Migration 010 applied
- [ ] Redis caching working
- [ ] API endpoints functional
- [ ] Integration tests passing
- [ ] OpenAPI docs updated

### Performance Targets

- ✅ Access check (cached): <50ms
- ✅ Access check (uncached): <200ms
- ✅ API response time: <300ms
- ✅ Cache hit rate: >80%

### Quality Metrics

- ✅ Code coverage: >85%
- ✅ All tests passing
- ✅ No SQL injection vulnerabilities
- ✅ Proper error handling

---

## 🔗 Dependencies & Next Steps

**Depends On:**
- Phase 1 (Vault Foundation)
- Phase 2 (Patreon Integration)

**Blocks:**
- Phase 4 (Evidence Bundles)

**Unblocks:**
- Evidence-level access control
- Tier-based disclosure policies

---

## ✅ Definition of Done

- [ ] All code merged
- [ ] Migration tested
- [ ] Redis configured
- [ ] API documented
- [ ] Demo prepared
- [ ] Ready for Phase 4


