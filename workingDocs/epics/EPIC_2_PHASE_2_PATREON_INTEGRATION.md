# EPIC 2 - Phase 2: Patreon Integration Foundation

**Epic:** EPIC 2 - Patreon-Gated Vaults  
**Phase:** 2 of 6  
**Duration:** 9-10 days (1.8-2 weeks)  
**Status:** 🟡 Ready to Start (After Phase 1)  
**Dependencies:** Phase 1 (Vault Foundation) complete

---

## 📋 Phase Overview

This phase completes the Patreon integration foundation, building on existing stubs in the codebase. It implements the full OAuth flow, webhook processing, and vault-Patreon linkage.

**What Exists:**
- ✅ `PatreonOAuthService` skeleton (token storage interface)
- ✅ `PatreonCampaignService` full implementation
- ✅ `PatreonWebhookRoutes` infrastructure with signature verification
- ✅ Logto Patreon connector

**What's Missing:**
- ❌ Database layer for tokens and pledges
- ❌ Webhook event processing (currently stubs)
- ❌ Automatic vault creation on Patreon connect
- ❌ Pledge state management

---

## 🎯 Phase Goals

1. ✅ Complete Patreon OAuth database layer
2. ✅ Implement webhook event handlers
3. ✅ Auto-create vaults when creators connect Patreon
4. ✅ Track patron-creator relationships
5. ✅ Enable real-time access permission updates

---

## 🎫 Tickets

### **Ticket 2.1.1: Complete Patreon OAuth Database Layer**

**Story:** Store and manage Patreon OAuth tokens  
**Epic:** EPIC 2  
**Sprint:** 2  
**Priority:** P0  
**Estimate:** 3 days

#### Tasks

- [ ] Create database migration: `008-patreon-tokens.sql`
- [ ] Schema: `patreon_tokens` table
- [ ] Implement token encryption using AES-256-GCM
- [ ] Complete `PatreonOAuthService.storeTokens()` (currently throws "Not implemented")
- [ ] Complete `PatreonOAuthService.getAccessToken()`
- [ ] Complete `PatreonOAuthService.refreshAccessToken()`
- [ ] Add automatic token refresh on expiry
- [ ] Add comprehensive tests

#### Database Schema

```sql
-- Migration: 008-patreon-tokens.sql

CREATE TABLE IF NOT EXISTS patreon_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL UNIQUE, -- Logto user ID
  creator_did TEXT, -- Link to creator DID (if verified)
  access_token_encrypted BYTEA NOT NULL,
  refresh_token_encrypted BYTEA,
  encryption_iv BYTEA NOT NULL,
  encryption_tag BYTEA NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  scope TEXT NOT NULL,
  patreon_user_id TEXT, -- Patreon's user ID
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_refreshed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_patreon_tokens_user_id ON patreon_tokens(user_id);
CREATE INDEX idx_patreon_tokens_creator_did ON patreon_tokens(creator_did);
CREATE INDEX idx_patreon_tokens_expires_at ON patreon_tokens(expires_at);
CREATE INDEX idx_patreon_tokens_patreon_user_id ON patreon_tokens(patreon_user_id);
```

#### Code Implementation

```typescript
// apps/server-cloud/src/services/patreon/oauth.ts (complete implementation)

import type { DataSource } from 'typeorm';
import crypto from 'crypto';
import axios from 'axios';

const ENCRYPTION_KEY = Buffer.from(process.env.PATREON_TOKEN_ENCRYPTION_KEY || '', 'hex');

export interface PatreonTokenData {
  userId: string;
  creatorDid?: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope: string;
  patreonUserId?: string;
  createdAt: number;
  updatedAt: number;
  lastRefreshedAt?: number;
}

export class PatreonOAuthService {
  constructor(private db: DataSource) {}

  /**
   * Encrypt token using AES-256-GCM
   */
  private encryptToken(token: string): { encrypted: Buffer; iv: Buffer; tag: Buffer } {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
    
    let encrypted = cipher.update(token, 'utf8');
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    const tag = cipher.getAuthTag();

    return { encrypted, iv, tag };
  }

  /**
   * Decrypt token using AES-256-GCM
   */
  private decryptToken(encrypted: Buffer, iv: Buffer, tag: Buffer): string {
    const decipher = crypto.createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
    decipher.setAuthTag(tag);

    let decrypted = decipher.update(encrypted);
    decrypted = Buffer.concat([decrypted, decipher.final()]);

    return decrypted.toString('utf8');
  }

  /**
   * Store Patreon OAuth tokens for a user
   */
  async storeTokens(
    userId: string,
    accessToken: string,
    refreshToken: string | undefined,
    expiresIn: number,
    scope: string,
    options: {
      creatorDid?: string;
      patreonUserId?: string;
    } = {}
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    
    const accessEncrypted = this.encryptToken(accessToken);
    const refreshEncrypted = refreshToken ? this.encryptToken(refreshToken) : null;

    await this.db.query(
      `INSERT INTO patreon_tokens (
        user_id, creator_did, access_token_encrypted, refresh_token_encrypted,
        encryption_iv, encryption_tag, expires_at, scope, patreon_user_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (user_id) DO UPDATE SET
        access_token_encrypted = $3,
        refresh_token_encrypted = $4,
        encryption_iv = $5,
        encryption_tag = $6,
        expires_at = $7,
        scope = $8,
        patreon_user_id = $9,
        updated_at = NOW()`,
      [
        userId,
        options.creatorDid,
        accessEncrypted.encrypted,
        refreshEncrypted?.encrypted,
        accessEncrypted.iv,
        accessEncrypted.tag,
        expiresAt,
        scope,
        options.patreonUserId,
      ]
    );
  }

  /**
   * Retrieve stored access token for a user
   * Automatically refreshes if expired
   */
  async getAccessToken(userId: string): Promise<string | null> {
    const result = await this.db.query(
      `SELECT * FROM patreon_tokens WHERE user_id = $1`,
      [userId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];

    // Check if token is expired
    if (this.isTokenExpired(row.expires_at.getTime())) {
      // Try to refresh
      const refreshed = await this.refreshAccessToken(userId);
      if (!refreshed) return null;
      return refreshed.accessToken;
    }

    return this.decryptToken(
      row.access_token_encrypted,
      row.encryption_iv,
      row.encryption_tag
    );
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(userId: string): Promise<PatreonTokenData | null> {
    const result = await this.db.query(
      `SELECT * FROM patreon_tokens WHERE user_id = $1`,
      [userId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];

    if (!row.refresh_token_encrypted) {
      console.warn('No refresh token available for user:', userId);
      return null;
    }

    const refreshToken = this.decryptToken(
      row.refresh_token_encrypted,
      row.encryption_iv,
      row.encryption_tag
    );

    try {
      const response = await axios.post(
        'https://www.patreon.com/api/oauth2/token',
        {
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: process.env.PATREON_CLIENT_ID,
          client_secret: process.env.PATREON_CLIENT_SECRET,
        },
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }
      );

      const { access_token, refresh_token, expires_in, scope } = response.data;

      // Store new tokens
      await this.storeTokens(userId, access_token, refresh_token, expires_in, scope, {
        creatorDid: row.creator_did,
        patreonUserId: row.patreon_user_id,
      });

      // Update last_refreshed_at
      await this.db.query(
        `UPDATE patreon_tokens SET last_refreshed_at = NOW() WHERE user_id = $1`,
        [userId]
      );

      return {
        userId,
        creatorDid: row.creator_did,
        accessToken: access_token,
        refreshToken: refresh_token,
        expiresAt: Date.now() + expires_in * 1000,
        scope,
        patreonUserId: row.patreon_user_id,
        createdAt: row.created_at.getTime(),
        updatedAt: Date.now(),
        lastRefreshedAt: Date.now(),
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error('Failed to refresh Patreon token:', {
          status: error.response?.status,
          data: error.response?.data,
        });
      } else {
        console.error('Unexpected error refreshing Patreon token:', error);
      }
      return null;
    }
  }

  /**
   * Check if token is expired or will expire soon
   */
  isTokenExpired(expiresAt: number, bufferSeconds: number = 300): boolean {
    return Date.now() >= expiresAt - bufferSeconds * 1000;
  }

  /**
   * Link creator DID to Patreon tokens
   */
  async linkCreatorDID(userId: string, creatorDid: string): Promise<void> {
    await this.db.query(
      `UPDATE patreon_tokens SET creator_did = $1, updated_at = NOW() WHERE user_id = $2`,
      [creatorDid, userId]
    );
  }

  /**
   * Delete tokens (logout)
   */
  async deleteTokens(userId: string): Promise<void> {
    await this.db.query(
      `DELETE FROM patreon_tokens WHERE user_id = $1`,
      [userId]
    );
  }
}
```

#### Environment Variables

Add to `.env.example`:

```bash
# Patreon OAuth
PATREON_CLIENT_ID=your_client_id
PATREON_CLIENT_SECRET=your_client_secret
PATREON_REDIRECT_URI=http://localhost:3000/api/patreon/callback
PATREON_TOKEN_ENCRYPTION_KEY=generate_with_openssl_rand_hex_32
PATREON_WEBHOOK_SECRET=your_webhook_secret
```

#### Testing

```typescript
// apps/server-cloud/src/services/patreon/__tests__/oauth.test.ts

import { PatreonOAuthService } from '../oauth';
import { DataSource } from 'typeorm';

describe('PatreonOAuthService', () => {
  let service: PatreonOAuthService;
  let db: DataSource;

  beforeEach(async () => {
    // Setup test database
  });

  it('should store and retrieve tokens', async () => {
    await service.storeTokens('user-123', 'access-token', 'refresh-token', 3600, 'identity campaigns');
    
    const token = await service.getAccessToken('user-123');
    expect(token).toBe('access-token');
  });

  it('should refresh expired tokens', async () => {
    // Mock expired token
    await service.storeTokens('user-123', 'old-token', 'refresh-token', -3600, 'identity campaigns');
    
    // Should trigger refresh
    const token = await service.getAccessToken('user-123');
    expect(token).not.toBe('old-token');
  });

  it('should encrypt tokens', async () => {
    await service.storeTokens('user-123', 'secret-token', 'secret-refresh', 3600, 'identity');
    
    const result = await db.query('SELECT * FROM patreon_tokens WHERE user_id = $1', ['user-123']);
    const row = result.rows[0];
    
    // Should be encrypted
    expect(row.access_token_encrypted.toString()).not.toContain('secret-token');
  });
});
```

#### Acceptance Criteria

- ✅ Tokens stored encrypted in database
- ✅ Token refresh working automatically
- ✅ Expired tokens automatically refreshed
- ✅ Integration test passing
- ✅ Encryption using AES-256-GCM
- ✅ Creator DID linkage working
- ✅ Environment variables documented

---

### **Ticket 2.2.1: Patreon Webhook Event Handlers**

**Story:** Process Patreon pledge events  
**Epic:** EPIC 2  
**Sprint:** 2  
**Priority:** P0  
**Estimate:** 4 days

#### Tasks

- [ ] Create `PatreonPledgeService`
- [ ] Database schema: `patreon_pledges` table
- [ ] Migration: `009-patreon-pledges.sql`
- [ ] Complete `handlePledgeCreate()` (currently stub)
- [ ] Complete `handlePledgeUpdate()` (currently stub)
- [ ] Complete `handlePledgeDelete()` (currently stub)
- [ ] Link pledges to creator DIDs
- [ ] Add comprehensive logging
- [ ] Add error handling and retry logic

#### Database Schema

```sql
-- Migration: 009-patreon-pledges.sql

CREATE TABLE IF NOT EXISTS patreon_pledges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pledge_id TEXT NOT NULL UNIQUE, -- Patreon pledge ID
  patron_user_id TEXT, -- Patreon user ID of patron
  patron_did TEXT, -- DID if patron has verified identity
  creator_user_id TEXT NOT NULL, -- Patreon user ID of creator
  creator_did TEXT, -- Creator DID
  campaign_id TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  tier_title TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT DEFAULT 'USD',
  status TEXT NOT NULL, -- active, declined, pending, cancelled
  pledge_cap_cents INTEGER,
  lifetime_support_cents INTEGER DEFAULT 0,
  currently_entitled_amount_cents INTEGER,
  patron_pays_fees BOOLEAN DEFAULT FALSE,
  will_pay_amount_cents INTEGER,
  pledge_created_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deleted_at TIMESTAMP WITH TIME ZONE,
  
  CONSTRAINT patreon_pledges_status_check CHECK (
    status IN ('active', 'declined', 'pending', 'cancelled')
  )
);

CREATE INDEX idx_patreon_pledges_pledge_id ON patreon_pledges(pledge_id);
CREATE INDEX idx_patreon_pledges_patron_user_id ON patreon_pledges(patron_user_id);
CREATE INDEX idx_patreon_pledges_patron_did ON patreon_pledges(patron_did);
CREATE INDEX idx_patreon_pledges_creator_user_id ON patreon_pledges(creator_user_id);
CREATE INDEX idx_patreon_pledges_creator_did ON patreon_pledges(creator_did);
CREATE INDEX idx_patreon_pledges_campaign_id ON patreon_pledges(campaign_id);
CREATE INDEX idx_patreon_pledges_tier_id ON patreon_pledges(tier_id);
CREATE INDEX idx_patreon_pledges_status ON patreon_pledges(status);

-- Pledge history for audit trail
CREATE TABLE IF NOT EXISTS patreon_pledge_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pledge_id TEXT NOT NULL,
  event_type TEXT NOT NULL, -- create, update, delete
  previous_state JSONB,
  new_state JSONB,
  changed_fields TEXT[],
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  webhook_event_id TEXT
);

CREATE INDEX idx_patreon_pledge_history_pledge_id ON patreon_pledge_history(pledge_id);
CREATE INDEX idx_patreon_pledge_history_timestamp ON patreon_pledge_history(timestamp);
```

#### Code Implementation

```typescript
// apps/server-cloud/src/services/patreon/pledge-service.ts

import type { DataSource } from 'typeorm';

export interface PatreonPledge {
  id: string;
  pledgeId: string;
  patronUserId?: string;
  patronDid?: string;
  creatorUserId: string;
  creatorDid?: string;
  campaignId: string;
  tierId: string;
  tierTitle?: string;
  amountCents: number;
  currency: string;
  status: 'active' | 'declined' | 'pending' | 'cancelled';
  lifetimeSupportCents: number;
  pledgeCreatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export class PatreonPledgeService {
  constructor(private db: DataSource) {}

  /**
   * Create or update pledge from webhook event
   */
  async upsertPledge(pledgeData: Partial<PatreonPledge>): Promise<PatreonPledge> {
    const result = await this.db.query(
      `INSERT INTO patreon_pledges (
        pledge_id, patron_user_id, patron_did, creator_user_id, creator_did,
        campaign_id, tier_id, tier_title, amount_cents, currency, status,
        lifetime_support_cents, pledge_created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      ON CONFLICT (pledge_id) DO UPDATE SET
        patron_user_id = $2,
        patron_did = $3,
        tier_id = $7,
        tier_title = $8,
        amount_cents = $9,
        status = $11,
        lifetime_support_cents = $12,
        updated_at = NOW()
      RETURNING *`,
      [
        pledgeData.pledgeId,
        pledgeData.patronUserId,
        pledgeData.patronDid,
        pledgeData.creatorUserId,
        pledgeData.creatorDid,
        pledgeData.campaignId,
        pledgeData.tierId,
        pledgeData.tierTitle,
        pledgeData.amountCents,
        pledgeData.currency || 'USD',
        pledgeData.status,
        pledgeData.lifetimeSupportCents || 0,
        pledgeData.pledgeCreatedAt,
      ]
    );

    return this.mapRowToPledge(result.rows[0]);
  }

  /**
   * Get pledge by ID
   */
  async getPledgeById(pledgeId: string): Promise<PatreonPledge | null> {
    const result = await this.db.query(
      `SELECT * FROM patreon_pledges WHERE pledge_id = $1 AND deleted_at IS NULL`,
      [pledgeId]
    );

    if (result.rows.length === 0) return null;
    return this.mapRowToPledge(result.rows[0]);
  }

  /**
   * Get active pledges for a creator
   */
  async getCreatorPledges(creatorDid: string): Promise<PatreonPledge[]> {
    const result = await this.db.query(
      `SELECT * FROM patreon_pledges 
       WHERE creator_did = $1 AND status = 'active' AND deleted_at IS NULL
       ORDER BY amount_cents DESC`,
      [creatorDid]
    );

    return result.rows.map(row => this.mapRowToPledge(row));
  }

  /**
   * Get patron's pledge to a creator
   */
  async getPatronPledge(
    patronDid: string,
    creatorDid: string
  ): Promise<PatreonPledge | null> {
    const result = await this.db.query(
      `SELECT * FROM patreon_pledges 
       WHERE patron_did = $1 AND creator_did = $2 
         AND status = 'active' AND deleted_at IS NULL
       LIMIT 1`,
      [patronDid, creatorDid]
    );

    if (result.rows.length === 0) return null;
    return this.mapRowToPledge(result.rows[0]);
  }

  /**
   * Mark pledge as deleted (soft delete)
   */
  async deletePledge(pledgeId: string): Promise<void> {
    await this.db.query(
      `UPDATE patreon_pledges 
       SET status = 'cancelled', deleted_at = NOW(), updated_at = NOW()
       WHERE pledge_id = $1`,
      [pledgeId]
    );
  }

  /**
   * Log pledge history
   */
  async logPledgeHistory(
    pledgeId: string,
    eventType: 'create' | 'update' | 'delete',
    previousState: Record<string, unknown> | null,
    newState: Record<string, unknown>,
    changedFields: string[] = [],
    webhookEventId?: string
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO patreon_pledge_history (
        pledge_id, event_type, previous_state, new_state, changed_fields, webhook_event_id
      ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        pledgeId,
        eventType,
        previousState ? JSON.stringify(previousState) : null,
        JSON.stringify(newState),
        changedFields,
        webhookEventId,
      ]
    );
  }

  private mapRowToPledge(row: any): PatreonPledge {
    return {
      id: row.id,
      pledgeId: row.pledge_id,
      patronUserId: row.patron_user_id,
      patronDid: row.patron_did,
      creatorUserId: row.creator_user_id,
      creatorDid: row.creator_did,
      campaignId: row.campaign_id,
      tierId: row.tier_id,
      tierTitle: row.tier_title,
      amountCents: row.amount_cents,
      currency: row.currency,
      status: row.status,
      lifetimeSupportCents: row.lifetime_support_cents || 0,
      pledgeCreatedAt: row.pledge_created_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    };
  }
}
```

#### Update Webhook Handlers

```typescript
// apps/server-cloud/src/routes/patreon-webhook.ts (complete stubs)

import { PatreonPledgeService } from '../services/patreon/pledge-service';
import { VaultAccessControlService } from '../services/vault/access-control';

async function handlePledgeCreate(
  event: PatreonWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  const pledgeService = new PatreonPledgeService(fastify.db);
  const accessControl = new VaultAccessControlService(fastify.db);

  const pledge = event.data;
  const attributes = pledge.attributes;

  // Extract pledge data
  const pledgeData = {
    pledgeId: pledge.id,
    patronUserId: attributes.patron_user_id as string,
    creatorUserId: attributes.creator_user_id as string,
    campaignId: attributes.campaign_id as string,
    tierId: attributes.tier_id as string,
    amountCents: attributes.amount_cents as number,
    status: attributes.status as any,
    lifetimeSupportCents: attributes.lifetime_support_cents as number,
    pledgeCreatedAt: new Date(attributes.created_at as string),
  };

  // Store pledge
  const createdPledge = await pledgeService.upsertPledge(pledgeData);

  // Grant vault access if creator DID is linked
  if (createdPledge.creatorDid && createdPledge.patronDid) {
    // Get creator's vaults
    const vaults = await fastify.vaultDIDService.getVaultsByCreator(createdPledge.creatorDid);
    
    // Grant access to Patreon vault
    const patreonVault = vaults.find(v => v.vaultType === 'patreon-vault');
    if (patreonVault) {
      await accessControl.grantPermission(
        patreonVault.vaultId,
        'did',
        createdPledge.patronDid,
        'read-content',
        {
          resourceType: 'content',
          grantedBy: 'patreon-webhook',
        }
      );
    }
  }

  // Log history
  await pledgeService.logPledgeHistory(
    pledge.id,
    'create',
    null,
    attributes,
    [],
    event.data.id
  );

  fastify.log.info('Pledge created successfully', { pledgeId: pledge.id });
}

async function handlePledgeUpdate(
  event: PatreonWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  const pledgeService = new PatreonPledgeService(fastify.db);
  
  const pledge = event.data;
  const attributes = pledge.attributes;

  // Get previous state
  const previousPledge = await pledgeService.getPledgeById(pledge.id);

  // Update pledge
  const updatedPledge = await pledgeService.upsertPledge({
    pledgeId: pledge.id,
    tierId: attributes.tier_id as string,
    amountCents: attributes.amount_cents as number,
    status: attributes.status as any,
  });

  // Determine changed fields
  const changedFields: string[] = [];
  if (previousPledge) {
    if (previousPledge.tierId !== updatedPledge.tierId) changedFields.push('tier_id');
    if (previousPledge.amountCents !== updatedPledge.amountCents) changedFields.push('amount_cents');
    if (previousPledge.status !== updatedPledge.status) changedFields.push('status');
  }

  // Log history
  await pledgeService.logPledgeHistory(
    pledge.id,
    'update',
    previousPledge ? previousPledge as any : null,
    attributes,
    changedFields,
    event.data.id
  );

  fastify.log.info('Pledge updated successfully', { 
    pledgeId: pledge.id,
    changedFields 
  });
}

async function handlePledgeDelete(
  event: PatreonWebhookEvent,
  fastify: FastifyInstance
): Promise<void> {
  const pledgeService = new PatreonPledgeService(fastify.db);
  const accessControl = new VaultAccessControlService(fastify.db);

  const pledge = event.data;

  // Get pledge before deletion
  const existingPledge = await pledgeService.getPledgeById(pledge.id);

  if (existingPledge) {
    // Revoke vault access
    if (existingPledge.creatorDid && existingPledge.patronDid) {
      // Get permissions and revoke
      const vaults = await fastify.vaultDIDService.getVaultsByCreator(existingPledge.creatorDid);
      const patreonVault = vaults.find(v => v.vaultType === 'patreon-vault');
      
      if (patreonVault) {
        // Find and revoke permissions
        const permissions = await accessControl.getPermissions(patreonVault.vaultId, existingPledge.patronDid);
        for (const permission of permissions) {
          await accessControl.revokePermission(permission.id);
        }
      }
    }

    // Soft delete pledge
    await pledgeService.deletePledge(pledge.id);

    // Log history
    await pledgeService.logPledgeHistory(
      pledge.id,
      'delete',
      existingPledge as any,
      {},
      [],
      event.data.id
    );
  }

  fastify.log.info('Pledge deleted successfully', { pledgeId: pledge.id });
}
```

#### Acceptance Criteria

- ✅ Pledge events processed correctly
- ✅ Pledge state stored in database
- ✅ Patron-creator relationships tracked
- ✅ Access permissions granted/revoked automatically
- ✅ Webhook integration test passing
- ✅ Error handling comprehensive
- ✅ Audit trail complete
- ✅ Real-time access updates working

---

### **Ticket 2.3.1: Vault-Patreon Integration Service**

**Story:** Automatically create vaults when creators connect Patreon  
**Epic:** EPIC 2  
**Sprint:** 2  
**Priority:** P1  
**Estimate:** 2 days

#### Tasks

- [ ] Create `PatreonVaultService`
- [ ] Auto-create vault DID on first Patreon connection
- [ ] Link vault to creator DID and Patreon campaign
- [ ] Store vault-campaign mapping
- [ ] Add vault creation event logging
- [ ] Add API endpoint for Patreon connection status

#### Code Implementation

```typescript
// apps/server-cloud/src/services/vault/patreon-vault.ts

import { VaultDIDService } from '@ove/vault-manager';
import { PatreonCampaignService } from '../patreon/campaign';
import type { DataSource } from 'typeorm';
import type { Pool } from 'pg';

export interface VaultCampaignMapping {
  vaultId: string;
  vaultDid: string;
  campaignId: string;
  creatorDid: string;
  createdAt: Date;
}

export class PatreonVaultService {
  constructor(
    private db: DataSource | Pool,
    private vaultDIDService: VaultDIDService,
    private patreonService: PatreonCampaignService
  ) {}

  /**
   * Create Patreon vault on first connection
   * Returns existing vault if already created
   */
  async createOrGetPatreonVault(
    creatorDid: string,
    campaignId: string
  ): Promise<VaultCampaignMapping> {
    // Check if vault already exists for this campaign
    const existing = await this.getVaultByCampaign(campaignId);
    if (existing) return existing;

    // Get campaign info
    const campaign = await this.patreonService.getCampaign();
    if (!campaign) {
      throw new Error('Failed to fetch Patreon campaign');
    }

    // Create vault DID
    const vault = await this.vaultDIDService.createVaultDID(creatorDid, {
      vaultType: 'patreon-vault',
      displayName: `${campaign.attributes.name} - Patreon Vault`,
      description: campaign.attributes.one_liner || 'Patreon supporter content',
      metadata: {
        patreonCampaignId: campaignId,
        patreonCampaignName: campaign.attributes.name,
        patreonUrl: campaign.attributes.url,
      },
    });

    // Store mapping
    const result = await this.db.query(
      `INSERT INTO vault_campaign_mappings (vault_id, vault_did, campaign_id, creator_did)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [vault.vaultId, vault.vaultDid, campaignId, creatorDid]
    );

    return {
      vaultId: vault.vaultId,
      vaultDid: vault.vaultDid,
      campaignId,
      creatorDid,
      createdAt: result.rows[0].created_at,
    };
  }

  /**
   * Get vault by campaign ID
   */
  async getVaultByCampaign(campaignId: string): Promise<VaultCampaignMapping | null> {
    const result = await this.db.query(
      `SELECT * FROM vault_campaign_mappings WHERE campaign_id = $1`,
      [campaignId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      vaultId: row.vault_id,
      vaultDid: row.vault_did,
      campaignId: row.campaign_id,
      creatorDid: row.creator_did,
      createdAt: row.created_at,
    };
  }

  /**
   * Check if creator has Patreon connected
   */
  async hasPatreonConnected(creatorDid: string): Promise<boolean> {
    const result = await this.db.query(
      `SELECT COUNT(*) FROM vault_campaign_mappings WHERE creator_did = $1`,
      [creatorDid]
    );

    return parseInt(result.rows[0].count) > 0;
  }
}
```

#### Database Schema Addition

```sql
-- Add to migration 009-patreon-pledges.sql

CREATE TABLE IF NOT EXISTS vault_campaign_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  vault_did TEXT NOT NULL,
  campaign_id TEXT NOT NULL UNIQUE,
  creator_did TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT vault_campaign_mappings_unique UNIQUE (vault_id, campaign_id)
);

CREATE INDEX idx_vault_campaign_mappings_vault_id ON vault_campaign_mappings(vault_id);
CREATE INDEX idx_vault_campaign_mappings_campaign_id ON vault_campaign_mappings(campaign_id);
CREATE INDEX idx_vault_campaign_mappings_creator_did ON vault_campaign_mappings(creator_did);
```

#### API Endpoint

```typescript
// apps/server-cloud/src/routes/patreon.ts (new file)

import type { FastifyInstance } from 'fastify';
import { PatreonVaultService } from '../services/vault/patreon-vault';

export async function registerPatreonRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * Get Patreon connection status
   */
  fastify.get('/api/v1/patreon/status', async (request, reply) => {
    const userId = request.user?.id; // From auth middleware
    if (!userId) {
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    const patreonVaultService = new PatreonVaultService(
      fastify.db,
      fastify.vaultDIDService,
      fastify.patreonService
    );

    // Get creator DID (would come from user profile)
    const creatorDid = request.user.did;

    const connected = await patreonVaultService.hasPatreonConnected(creatorDid);

    return reply.send({
      connected,
      creatorDid,
    });
  });

  /**
   * Connect Patreon (callback handler)
   */
  fastify.post('/api/v1/patreon/connect', async (request, reply) => {
    const userId = request.user?.id;
    const creatorDid = request.user?.did;

    if (!userId || !creatorDid) {
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    const { campaignId } = request.body as { campaignId: string };

    const patreonVaultService = new PatreonVaultService(
      fastify.db,
      fastify.vaultDIDService,
      fastify.patreonService
    );

    try {
      const vault = await patreonVaultService.createOrGetPatreonVault(
        creatorDid,
        campaignId
      );

      return reply.send({
        success: true,
        vault: {
          vaultId: vault.vaultId,
          vaultDid: vault.vaultDid,
          campaignId: vault.campaignId,
        },
      });
    } catch (error) {
      fastify.log.error('Failed to create Patreon vault:', error);
      return reply.status(500).send({ error: 'Failed to create vault' });
    }
  });
}
```

#### Acceptance Criteria

- ✅ Vault created automatically on Patreon OAuth completion
- ✅ Vault linked to Patreon campaign
- ✅ Creator can see vault in dashboard
- ✅ API endpoint working
- ✅ Vault reused if already exists
- ✅ Error handling comprehensive
- ✅ Event logging complete

---

## 📊 Phase Success Criteria

### Completion Checklist

- [ ] All 3 tickets completed
- [ ] Database migrations 008-009 applied
- [ ] OAuth flow end-to-end working
- [ ] Webhook processing functional
- [ ] Integration tests passing
- [ ] Documentation updated

### Performance Targets

- ✅ Token storage/retrieval: <100ms
- ✅ Webhook processing: <1 second
- ✅ Vault creation: <3 seconds

### Quality Metrics

- ✅ Code coverage: >85%
- ✅ All tests passing
- ✅ No critical security issues
- ✅ Encryption properly implemented

---

## 🔗 Dependencies & Next Steps

**Blocks:**
- Phase 3 (Access Control & Tiers)

**Unblocks:**
- Patreon tier-based access control
- Evidence disclosure policies

---

## ✅ Definition of Done

- [ ] All code merged to main
- [ ] Migrations tested on staging
- [ ] Patreon integration documented
- [ ] Demo prepared
- [ ] Ready for Phase 3


