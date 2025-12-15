# EPIC 2 - Phase 1: Vault Foundation (EPIC 13 Completion)

**Epic:** EPIC 2 - Patreon-Gated Vaults  
**Phase:** 1 of 6  
**Duration:** 8-10 days (1.5-2 weeks)  
**Status:** ⚠️ **CRITICAL BLOCKER** - Must complete before any EPIC 2 work  
**Dependencies:** None (uses existing DID infrastructure)

---

## 📋 Phase Overview

This phase completes the vault infrastructure from EPIC 13 that is **required** for EPIC 2 to function. Without this foundation, there is no way to:
- Create vaults for creators
- Organize vault storage
- Implement access control
- Map assets to vaults

**Strategic Importance:** This is the foundational layer that enables both human access (Patreon) and machine access (X.402) to vault content and evidence.

---

## 🎯 Phase Goals

1. ✅ Complete vault DID creation and management
2. ✅ Implement hierarchical vault storage layout
3. ✅ Build access control infrastructure primitives
4. ✅ Enable vault-based asset organization
5. ✅ Prepare database schema for vault operations

---

## 🎫 Tickets

### **Ticket 13.1: Vault DID Creation Service**

**Story:** As a system, I want to create DIDs for vaults  
**Epic:** EPIC 13 (Blocker for EPIC 2)  
**Priority:** P0 - Critical Path  
**Estimate:** 3 days

#### Tasks

- [ ] Create `packages/ove-vault-manager/` package
- [ ] Set up package.json with dependencies
- [ ] Implement `VaultDIDService` class
- [ ] Method: `createVaultDID(creatorDid: string): Promise<VaultDID>`
- [ ] Generate `did:cheqd` or `did:web` for vault
- [ ] Link vault DID to creator persona DID
- [ ] Store vault DID mapping in database
- [ ] Create migration: `006-vault-dids.sql`
- [ ] Add vault DID resolution support
- [ ] Implement vault DID verification

#### Database Schema

```sql
-- Migration: 006-vault-dids.sql

-- Vaults table
CREATE TABLE IF NOT EXISTS vaults (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_did TEXT NOT NULL UNIQUE,
  creator_did TEXT NOT NULL,
  vault_type TEXT NOT NULL DEFAULT 'creator-vault', -- creator-vault, patreon-vault, public-vault
  display_name TEXT,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT DEFAULT 'active', -- active, archived, suspended
  metadata JSONB DEFAULT '{}',
  
  CONSTRAINT vaults_status_check CHECK (status IN ('active', 'archived', 'suspended'))
);

-- Index for fast creator lookups
CREATE INDEX idx_vaults_creator_did ON vaults(creator_did);
CREATE INDEX idx_vaults_status ON vaults(status);
CREATE INDEX idx_vaults_vault_type ON vaults(vault_type);

-- Vault control keys (for DID management)
CREATE TABLE IF NOT EXISTS vault_control_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  key_id TEXT NOT NULL,
  key_type TEXT NOT NULL, -- ed25519, secp256k1
  public_key_multibase TEXT NOT NULL,
  controller_did TEXT NOT NULL, -- Usually creator DID
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  revoked_at TIMESTAMP WITH TIME ZONE,
  
  CONSTRAINT vault_control_keys_unique UNIQUE (vault_id, key_id)
);

CREATE INDEX idx_vault_control_keys_vault_id ON vault_control_keys(vault_id);
CREATE INDEX idx_vault_control_keys_controller_did ON vault_control_keys(controller_did);
```

#### Code Structure

```typescript
// packages/ove-vault-manager/src/vault-did-service.ts

import { CheqdStudioClient } from '@ove/studio-client';
import type { Pool } from 'pg';

export interface VaultDID {
  vaultId: string;
  vaultDid: string;
  creatorDid: string;
  vaultType: 'creator-vault' | 'patreon-vault' | 'public-vault';
  displayName?: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

export interface VaultControlKey {
  keyId: string;
  keyType: 'ed25519' | 'secp256k1';
  publicKeyMultibase: string;
  controllerDid: string;
}

export class VaultDIDService {
  constructor(
    private db: Pool,
    private studioClient: CheqdStudioClient
  ) {}

  /**
   * Create a new vault with DID
   */
  async createVaultDID(
    creatorDid: string,
    options: {
      vaultType?: 'creator-vault' | 'patreon-vault' | 'public-vault';
      displayName?: string;
      description?: string;
      metadata?: Record<string, unknown>;
    } = {}
  ): Promise<VaultDID> {
    const { vaultType = 'creator-vault', displayName, description, metadata } = options;

    // 1. Generate vault DID using cheqd-studio
    const didResult = await this.studioClient.createDID({
      network: 'testnet',
      methodSpecificIdAlgo: 'uuid',
      assertionMethod: true,
      verificationMethodType: 'Ed25519VerificationKey2020',
    });

    const vaultDid = didResult.did;

    // 2. Store vault in database
    const result = await this.db.query(
      `INSERT INTO vaults (vault_did, creator_did, vault_type, display_name, description, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [vaultDid, creatorDid, vaultType, displayName, description, JSON.stringify(metadata || {})]
    );

    const vault = result.rows[0];

    // 3. Store control key
    await this.storeControlKey(vault.id, {
      keyId: didResult.keys[0].kid,
      keyType: 'ed25519',
      publicKeyMultibase: didResult.keys[0].publicKeyMultibase,
      controllerDid: creatorDid,
    });

    return {
      vaultId: vault.id,
      vaultDid: vault.vault_did,
      creatorDid: vault.creator_did,
      vaultType: vault.vault_type,
      displayName: vault.display_name,
      description: vault.description,
      metadata: vault.metadata,
    };
  }

  /**
   * Store vault control key
   */
  private async storeControlKey(
    vaultId: string,
    key: VaultControlKey
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO vault_control_keys (vault_id, key_id, key_type, public_key_multibase, controller_did)
       VALUES ($1, $2, $3, $4, $5)`,
      [vaultId, key.keyId, key.keyType, key.publicKeyMultibase, key.controllerDid]
    );
  }

  /**
   * Get vault by DID
   */
  async getVaultByDID(vaultDid: string): Promise<VaultDID | null> {
    const result = await this.db.query(
      `SELECT * FROM vaults WHERE vault_did = $1 AND status = 'active'`,
      [vaultDid]
    );

    if (result.rows.length === 0) return null;

    const vault = result.rows[0];
    return {
      vaultId: vault.id,
      vaultDid: vault.vault_did,
      creatorDid: vault.creator_did,
      vaultType: vault.vault_type,
      displayName: vault.display_name,
      description: vault.description,
      metadata: vault.metadata,
    };
  }

  /**
   * Get vaults by creator DID
   */
  async getVaultsByCreator(creatorDid: string): Promise<VaultDID[]> {
    const result = await this.db.query(
      `SELECT * FROM vaults WHERE creator_did = $1 AND status = 'active' ORDER BY created_at DESC`,
      [creatorDid]
    );

    return result.rows.map(vault => ({
      vaultId: vault.id,
      vaultDid: vault.vault_did,
      creatorDid: vault.creator_did,
      vaultType: vault.vault_type,
      displayName: vault.display_name,
      description: vault.description,
      metadata: vault.metadata,
    }));
  }

  /**
   * Resolve vault DID (verify it exists on-chain)
   */
  async resolveVaultDID(vaultDid: string): Promise<boolean> {
    try {
      const didDoc = await this.studioClient.resolveDID(vaultDid);
      return didDoc !== null;
    } catch (error) {
      console.error('Failed to resolve vault DID:', error);
      return false;
    }
  }
}
```

#### Acceptance Criteria

- ✅ Vault DID created on cheqd testnet
- ✅ Control key held by creator
- ✅ Vault DID resolvable via DID resolution
- ✅ Mapping stored in database
- ✅ Multiple vaults per creator supported
- ✅ Vault types distinguished (creator, Patreon, public)
- ✅ Unit tests passing (>90% coverage)
- ✅ Integration test with cheqd-studio

#### Testing

```typescript
// packages/ove-vault-manager/src/__tests__/vault-did-service.test.ts

import { VaultDIDService } from '../vault-did-service';
import { CheqdStudioClient } from '@ove/studio-client';
import { Pool } from 'pg';

describe('VaultDIDService', () => {
  let service: VaultDIDService;
  let db: Pool;
  let studioClient: CheqdStudioClient;

  beforeEach(() => {
    // Setup test database and studio client
  });

  it('should create vault DID', async () => {
    const creatorDid = 'did:cheqd:testnet:creator-123';
    const vault = await service.createVaultDID(creatorDid, {
      vaultType: 'creator-vault',
      displayName: 'My Creator Vault',
    });

    expect(vault.vaultDid).toMatch(/^did:cheqd:testnet:/);
    expect(vault.creatorDid).toBe(creatorDid);
    expect(vault.vaultType).toBe('creator-vault');
  });

  it('should resolve vault DID', async () => {
    const vault = await service.createVaultDID('did:cheqd:testnet:creator-123');
    const resolved = await service.resolveVaultDID(vault.vaultDid);
    expect(resolved).toBe(true);
  });

  it('should get vaults by creator', async () => {
    const creatorDid = 'did:cheqd:testnet:creator-123';
    await service.createVaultDID(creatorDid);
    await service.createVaultDID(creatorDid);

    const vaults = await service.getVaultsByCreator(creatorDid);
    expect(vaults).toHaveLength(2);
  });
});
```

---

### **Ticket 13.2: Hierarchical Vault Storage Layout**

**Story:** As a system, I want organized vault storage paths  
**Epic:** EPIC 13  
**Priority:** P0  
**Estimate:** 2 days

#### Tasks

- [ ] Define vault storage hierarchy
- [ ] Implement path generation functions
- [ ] Create `VaultStorageService` class
- [ ] Paths: `vault/{vaultId}/content/`, `/evidence/`, `/credentials/`
- [ ] Update `ObjectStorageService` to support vault paths
- [ ] Add vault path resolver
- [ ] Create vault storage index
- [ ] Implement path validation

#### Storage Structure

```
s3://ove-envelopes/
  vaults/
    {vault-did-hash}/
      content/
        {asset-hash}.{ext}           # Original content files
      evidence/
        public/
          {asset-hash}.json          # Public evidence bundle
        patreon-tier-1/
          {asset-hash}.json          # Supporter-lite bundle
        patreon-tier-2/
          {asset-hash}.json          # Supporter-pro bundle
        patreon-tier-3/
          {asset-hash}.json          # Supporter-master bundle
        premium/
          {asset-hash}.json          # Premium bundle (future)
        x402/
          {asset-hash}.json          # Forensic bundle (X.402 only)
      credentials/
        pou/
          {asset-hash}.json          # Proof-of-Upload VCs
        vpc/
          {creator-did-hash}.json    # Verified Person Credentials
      metadata/
        vault-manifest.json          # Vault metadata
        disclosure-policy.json       # Evidence disclosure policy
```

#### Code Structure

```typescript
// packages/ove-vault-manager/src/vault-storage.ts

import crypto from 'crypto';
import path from 'path';

export type VaultPathType = 'content' | 'evidence' | 'credentials' | 'metadata';
export type EvidenceTier = 'public' | 'patreon-tier-1' | 'patreon-tier-2' | 'patreon-tier-3' | 'premium' | 'x402';
export type CredentialType = 'pou' | 'vpc' | 'vec' | 'vrc';

export class VaultStorageService {
  private readonly BASE_PATH = 'vaults';

  /**
   * Generate storage path for vault content
   */
  getVaultPath(
    vaultDid: string,
    pathType: VaultPathType,
    options: {
      assetHash?: string;
      evidenceTier?: EvidenceTier;
      credentialType?: CredentialType;
      filename?: string;
    } = {}
  ): string {
    const vaultHash = this.hashDID(vaultDid);
    const basePath = `${this.BASE_PATH}/${vaultHash}`;

    switch (pathType) {
      case 'content':
        if (!options.assetHash) throw new Error('assetHash required for content path');
        const ext = options.filename ? path.extname(options.filename) : '';
        return `${basePath}/content/${options.assetHash}${ext}`;

      case 'evidence':
        if (!options.assetHash) throw new Error('assetHash required for evidence path');
        if (!options.evidenceTier) throw new Error('evidenceTier required for evidence path');
        return `${basePath}/evidence/${options.evidenceTier}/${options.assetHash}.json`;

      case 'credentials':
        if (!options.credentialType) throw new Error('credentialType required for credentials path');
        if (!options.assetHash) throw new Error('assetHash required for credentials path');
        return `${basePath}/credentials/${options.credentialType}/${options.assetHash}.json`;

      case 'metadata':
        if (!options.filename) throw new Error('filename required for metadata path');
        return `${basePath}/metadata/${options.filename}`;

      default:
        throw new Error(`Unknown path type: ${pathType}`);
    }
  }

  /**
   * Parse storage path to extract components
   */
  parsePath(storagePath: string): {
    vaultHash: string;
    pathType: VaultPathType;
    assetHash?: string;
    evidenceTier?: EvidenceTier;
    credentialType?: CredentialType;
    filename?: string;
  } | null {
    const regex = /^vaults\/([^/]+)\/(content|evidence|credentials|metadata)\/(.+)$/;
    const match = storagePath.match(regex);

    if (!match) return null;

    const [, vaultHash, pathType, remainder] = match;

    const result: any = { vaultHash, pathType };

    if (pathType === 'content') {
      const contentMatch = remainder.match(/^([^.]+)(\..+)?$/);
      if (contentMatch) {
        result.assetHash = contentMatch[1];
        result.filename = remainder;
      }
    } else if (pathType === 'evidence') {
      const evidenceMatch = remainder.match(/^([^/]+)\/([^.]+)\.json$/);
      if (evidenceMatch) {
        result.evidenceTier = evidenceMatch[1];
        result.assetHash = evidenceMatch[2];
      }
    } else if (pathType === 'credentials') {
      const credMatch = remainder.match(/^([^/]+)\/([^.]+)\.json$/);
      if (credMatch) {
        result.credentialType = credMatch[1];
        result.assetHash = credMatch[2];
      }
    } else if (pathType === 'metadata') {
      result.filename = remainder;
    }

    return result;
  }

  /**
   * Hash DID for use in storage paths
   * Uses first 16 chars of SHA-256 hash for readability
   */
  private hashDID(did: string): string {
    return crypto
      .createHash('sha256')
      .update(did)
      .digest('hex')
      .substring(0, 16);
  }

  /**
   * Validate storage path
   */
  validatePath(storagePath: string): boolean {
    return this.parsePath(storagePath) !== null;
  }

  /**
   * Get all evidence tiers for an asset
   */
  getAllEvidencePaths(vaultDid: string, assetHash: string): Record<EvidenceTier, string> {
    const tiers: EvidenceTier[] = ['public', 'patreon-tier-1', 'patreon-tier-2', 'patreon-tier-3', 'premium', 'x402'];
    
    return tiers.reduce((acc, tier) => {
      acc[tier] = this.getVaultPath(vaultDid, 'evidence', { assetHash, evidenceTier: tier });
      return acc;
    }, {} as Record<EvidenceTier, string>);
  }
}
```

#### Integration with ObjectStorageService

```typescript
// packages/ove-storage/src/services/object-storage-service.ts (extend)

import { VaultStorageService } from '@ove/vault-manager';

export class ObjectStorageService implements IObjectStorageService {
  private vaultStorage: VaultStorageService;

  constructor(adapter: S3Adapter, bucket: string = 'ove-envelopes') {
    this.adapter = adapter;
    this.bucket = bucket;
    this.vaultStorage = new VaultStorageService();
  }

  /**
   * Store content in vault
   */
  async storeVaultContent(
    vaultDid: string,
    assetHash: string,
    content: Buffer | Readable,
    filename?: string
  ): Promise<string> {
    const storagePath = this.vaultStorage.getVaultPath(vaultDid, 'content', {
      assetHash,
      filename,
    });

    await this.adapter.put(`${this.bucket}/${storagePath}`, content);
    return `s3://${this.bucket}/${storagePath}`;
  }

  /**
   * Store evidence bundle in vault
   */
  async storeVaultEvidence(
    vaultDid: string,
    assetHash: string,
    evidenceTier: EvidenceTier,
    evidence: Record<string, unknown>
  ): Promise<string> {
    const storagePath = this.vaultStorage.getVaultPath(vaultDid, 'evidence', {
      assetHash,
      evidenceTier,
    });

    const evidenceBuffer = Buffer.from(JSON.stringify(evidence, null, 2));
    await this.adapter.put(`${this.bucket}/${storagePath}`, evidenceBuffer);
    return `s3://${this.bucket}/${storagePath}`;
  }

  /**
   * Get vault evidence bundle
   */
  async getVaultEvidence(
    vaultDid: string,
    assetHash: string,
    evidenceTier: EvidenceTier
  ): Promise<Record<string, unknown> | null> {
    const storagePath = this.vaultStorage.getVaultPath(vaultDid, 'evidence', {
      assetHash,
      evidenceTier,
    });

    try {
      const data = await this.adapter.get(`${this.bucket}/${storagePath}`);
      const buffer = Buffer.isBuffer(data) ? data : await this.streamToBuffer(data as Readable);
      return JSON.parse(buffer.toString('utf-8'));
    } catch (error) {
      if ((error as any).code === 'NoSuchKey') return null;
      throw error;
    }
  }

  private async streamToBuffer(stream: Readable): Promise<Buffer> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
}
```

#### Acceptance Criteria

- ✅ Vault storage hierarchy defined and documented
- ✅ Path generation functions working for all types
- ✅ Path parsing and validation implemented
- ✅ Integration with existing ObjectStorageService complete
- ✅ All evidence tiers have dedicated paths
- ✅ DID hashing consistent and reproducible
- ✅ Unit tests passing (>90% coverage)
- ✅ Storage operations tested end-to-end

---

### **Ticket 13.3: Basic Access Control Infrastructure**

**Story:** As a system, I want access control primitives for vaults  
**Epic:** EPIC 13  
**Priority:** P0  
**Estimate:** 3 days

#### Tasks

- [ ] Create `AccessControlService` base class
- [ ] Define access rule interface
- [ ] Implement rule evaluation engine
- [ ] Add database schema for access rules
- [ ] Create migration: `007-vault-access-rules.sql`
- [ ] Implement permission checking
- [ ] Add role-based access control (RBAC) support
- [ ] Create access audit logging

#### Database Schema

```sql
-- Migration: 007-vault-access-rules.sql

-- Access control rules for vaults
CREATE TABLE IF NOT EXISTS vault_access_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  rule_type TEXT NOT NULL, -- patreon-tier, did-list, public, x402-payment
  rule_config JSONB NOT NULL,
  priority INTEGER NOT NULL DEFAULT 100,
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT vault_access_rules_type_check CHECK (
    rule_type IN ('patreon-tier', 'did-list', 'public', 'x402-payment', 'custom')
  )
);

CREATE INDEX idx_vault_access_rules_vault_id ON vault_access_rules(vault_id);
CREATE INDEX idx_vault_access_rules_rule_type ON vault_access_rules(rule_type);
CREATE INDEX idx_vault_access_rules_enabled ON vault_access_rules(enabled);

-- Access control permissions (who can access what)
CREATE TABLE IF NOT EXISTS vault_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL, -- did, patreon-pledge, api-key
  subject_id TEXT NOT NULL,
  permission_type TEXT NOT NULL, -- read-content, read-evidence, write-content, manage-vault
  resource_type TEXT, -- content, evidence-public, evidence-tier-1, etc.
  resource_id TEXT, -- Specific asset hash, or NULL for all
  granted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  granted_by TEXT,
  
  CONSTRAINT vault_permissions_subject_type_check CHECK (
    subject_type IN ('did', 'patreon-pledge', 'api-key', 'public')
  ),
  CONSTRAINT vault_permissions_permission_type_check CHECK (
    permission_type IN ('read-content', 'read-evidence', 'write-content', 'manage-vault', 'delete-content')
  )
);

CREATE INDEX idx_vault_permissions_vault_id ON vault_permissions(vault_id);
CREATE INDEX idx_vault_permissions_subject ON vault_permissions(subject_type, subject_id);
CREATE INDEX idx_vault_permissions_resource ON vault_permissions(resource_type, resource_id);
CREATE INDEX idx_vault_permissions_expires_at ON vault_permissions(expires_at);

-- Access audit log
CREATE TABLE IF NOT EXISTS vault_access_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  action TEXT NOT NULL, -- read, write, delete, manage
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  granted BOOLEAN NOT NULL,
  denial_reason TEXT,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_vault_access_log_vault_id ON vault_access_log(vault_id);
CREATE INDEX idx_vault_access_log_timestamp ON vault_access_log(timestamp);
CREATE INDEX idx_vault_access_log_subject ON vault_access_log(subject_type, subject_id);
```

#### Code Structure

```typescript
// packages/ove-vault-manager/src/access-control-service.ts

import type { Pool } from 'pg';

export type SubjectType = 'did' | 'patreon-pledge' | 'api-key' | 'public';
export type PermissionType = 'read-content' | 'read-evidence' | 'write-content' | 'manage-vault' | 'delete-content';
export type ResourceType = 'content' | 'evidence-public' | 'evidence-tier-1' | 'evidence-tier-2' | 'evidence-tier-3' | 'evidence-x402' | 'credentials';

export interface AccessRule {
  id: string;
  vaultId: string;
  ruleType: 'patreon-tier' | 'did-list' | 'public' | 'x402-payment' | 'custom';
  ruleConfig: Record<string, unknown>;
  priority: number;
  enabled: boolean;
}

export interface Permission {
  id: string;
  vaultId: string;
  subjectType: SubjectType;
  subjectId: string;
  permissionType: PermissionType;
  resourceType?: ResourceType;
  resourceId?: string;
  expiresAt?: Date;
}

export interface AccessCheckContext {
  vaultId: string;
  subjectType: SubjectType;
  subjectId: string;
  action: PermissionType;
  resourceType?: ResourceType;
  resourceId?: string;
}

export interface AccessCheckResult {
  granted: boolean;
  reason?: string;
  matchedRule?: AccessRule;
  matchedPermission?: Permission;
}

export class AccessControlService {
  constructor(private db: Pool) {}

  /**
   * Check if access is granted
   */
  async checkAccess(context: AccessCheckContext): Promise<AccessCheckResult> {
    // 1. Check for direct permissions (fastest path)
    const permission = await this.findMatchingPermission(context);
    if (permission) {
      // Check if expired
      if (permission.expiresAt && permission.expiresAt < new Date()) {
        await this.logAccess(context, false, 'Permission expired');
        return { granted: false, reason: 'Permission expired' };
      }

      await this.logAccess(context, true);
      return { granted: true, matchedPermission: permission };
    }

    // 2. Evaluate access rules (more complex logic)
    const rules = await this.getActiveRules(context.vaultId);
    for (const rule of rules) {
      const result = await this.evaluateRule(rule, context);
      if (result.granted) {
        await this.logAccess(context, true, undefined, rule);
        return { granted: true, matchedRule: rule };
      }
    }

    // 3. Default deny
    await this.logAccess(context, false, 'No matching permissions or rules');
    return { granted: false, reason: 'No matching permissions or rules' };
  }

  /**
   * Find matching permission
   */
  private async findMatchingPermission(
    context: AccessCheckContext
  ): Promise<Permission | null> {
    const result = await this.db.query(
      `SELECT * FROM vault_permissions
       WHERE vault_id = $1
         AND subject_type = $2
         AND subject_id = $3
         AND permission_type = $4
         AND (resource_type IS NULL OR resource_type = $5)
         AND (resource_id IS NULL OR resource_id = $6)
         AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY 
         CASE WHEN resource_id IS NOT NULL THEN 1 ELSE 2 END,
         CASE WHEN resource_type IS NOT NULL THEN 1 ELSE 2 END
       LIMIT 1`,
      [
        context.vaultId,
        context.subjectType,
        context.subjectId,
        context.action,
        context.resourceType,
        context.resourceId,
      ]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      vaultId: row.vault_id,
      subjectType: row.subject_type,
      subjectId: row.subject_id,
      permissionType: row.permission_type,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      expiresAt: row.expires_at,
    };
  }

  /**
   * Get active rules for vault
   */
  private async getActiveRules(vaultId: string): Promise<AccessRule[]> {
    const result = await this.db.query(
      `SELECT * FROM vault_access_rules
       WHERE vault_id = $1 AND enabled = TRUE
       ORDER BY priority ASC`,
      [vaultId]
    );

    return result.rows.map(row => ({
      id: row.id,
      vaultId: row.vault_id,
      ruleType: row.rule_type,
      ruleConfig: row.rule_config,
      priority: row.priority,
      enabled: row.enabled,
    }));
  }

  /**
   * Evaluate a rule (to be extended by subclasses)
   */
  protected async evaluateRule(
    rule: AccessRule,
    context: AccessCheckContext
  ): Promise<AccessCheckResult> {
    switch (rule.ruleType) {
      case 'public':
        return { granted: true, matchedRule: rule };
      
      case 'did-list':
        const allowedDids = (rule.ruleConfig.allowedDids as string[]) || [];
        const granted = allowedDids.includes(context.subjectId);
        return { granted, matchedRule: granted ? rule : undefined };
      
      default:
        // Other rule types handled by subclasses
        return { granted: false };
    }
  }

  /**
   * Grant permission
   */
  async grantPermission(
    vaultId: string,
    subjectType: SubjectType,
    subjectId: string,
    permissionType: PermissionType,
    options: {
      resourceType?: ResourceType;
      resourceId?: string;
      expiresAt?: Date;
      grantedBy?: string;
    } = {}
  ): Promise<Permission> {
    const result = await this.db.query(
      `INSERT INTO vault_permissions 
       (vault_id, subject_type, subject_id, permission_type, resource_type, resource_id, expires_at, granted_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        vaultId,
        subjectType,
        subjectId,
        permissionType,
        options.resourceType,
        options.resourceId,
        options.expiresAt,
        options.grantedBy,
      ]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      vaultId: row.vault_id,
      subjectType: row.subject_type,
      subjectId: row.subject_id,
      permissionType: row.permission_type,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      expiresAt: row.expires_at,
    };
  }

  /**
   * Revoke permission
   */
  async revokePermission(permissionId: string): Promise<void> {
    await this.db.query(
      `DELETE FROM vault_permissions WHERE id = $1`,
      [permissionId]
    );
  }

  /**
   * Log access attempt
   */
  private async logAccess(
    context: AccessCheckContext,
    granted: boolean,
    denialReason?: string,
    matchedRule?: AccessRule
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO vault_access_log 
       (vault_id, subject_type, subject_id, action, resource_type, resource_id, granted, denial_reason, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        context.vaultId,
        context.subjectType,
        context.subjectId,
        context.action,
        context.resourceType,
        context.resourceId,
        granted,
        denialReason,
        JSON.stringify({ matchedRuleId: matchedRule?.id }),
      ]
    );
  }

  /**
   * Create access rule
   */
  async createRule(
    vaultId: string,
    ruleType: AccessRule['ruleType'],
    ruleConfig: Record<string, unknown>,
    priority: number = 100
  ): Promise<AccessRule> {
    const result = await this.db.query(
      `INSERT INTO vault_access_rules (vault_id, rule_type, rule_config, priority)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [vaultId, ruleType, JSON.stringify(ruleConfig), priority]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      vaultId: row.vault_id,
      ruleType: row.rule_type,
      ruleConfig: row.rule_config,
      priority: row.priority,
      enabled: row.enabled,
    };
  }
}
```

#### Acceptance Criteria

- ✅ Access rules stored in database
- ✅ Rule evaluation engine working
- ✅ Permission system functional
- ✅ Access audit logging implemented
- ✅ Extensible for different rule types (Patreon, X.402, etc.)
- ✅ Direct permissions override rules (faster path)
- ✅ Expired permissions automatically denied
- ✅ Unit tests passing (>90% coverage)
- ✅ Performance: <50ms for access checks

---

## 📊 Phase Success Criteria

### Completion Checklist

- [ ] All 3 tickets completed
- [ ] Database migrations applied successfully
- [ ] `packages/ove-vault-manager/` package created and working
- [ ] Integration tests passing
- [ ] Documentation updated
- [ ] Code review completed
- [ ] Deployed to development environment

### Performance Targets

- ✅ Vault DID creation: <2 seconds
- ✅ Storage path generation: <10ms
- ✅ Access check (cached): <50ms
- ✅ Access check (uncached): <200ms

### Quality Metrics

- ✅ Code coverage: >90%
- ✅ No critical bugs
- ✅ All tests passing
- ✅ TypeScript strict mode compliant
- ✅ ESLint warnings resolved

---

## 🔗 Dependencies & Blockers

### External Dependencies

- ✅ `@ove/studio-client` - Cheqd DID operations
- ✅ `pg` - PostgreSQL database
- ✅ Existing `open-verifiable-id-sdk` - DID infrastructure
- ✅ Existing `ObjectStorageService` - S3 operations

### Blockers

- ⚠️ **None** - This phase can start immediately

### Unblocks

- ✅ Phase 2 (Patreon Integration)
- ✅ Phase 3 (Access Control)
- ✅ Phase 4 (Evidence Bundles)
- ✅ Phase 5 (Frontend)

---

## 📝 Notes

### Architecture Decisions

1. **DID Hashing:** Using first 16 chars of SHA-256 for storage paths balances readability with collision resistance
2. **Evidence Tiers:** Pre-defined tier structure allows for future expansion while maintaining consistency
3. **Access Control:** Two-layer system (direct permissions + rules) provides both performance and flexibility
4. **Audit Logging:** All access attempts logged for compliance and debugging

### Future Enhancements

- Vault versioning and snapshots
- Vault templates for quick setup
- Bulk permission management
- Advanced rule types (time-based, location-based)
- Vault migration tools
- Cross-vault asset sharing

### Testing Strategy

- Unit tests for all services
- Integration tests for DID creation
- E2E tests for full vault lifecycle
- Performance benchmarks for access checks
- Security audit for access control logic

---

## 👥 Team Assignment

**Recommended Team:** 1-2 developers

- **Developer 1:** Tickets 13.1 + 13.3 (DID + Access Control)
- **Developer 2:** Ticket 13.2 (Storage Layout)

**Collaboration Points:**
- Day 2: Integration planning meeting
- Day 5: Code review session
- Day 8: E2E testing and documentation

---

## ✅ Definition of Done

- [ ] All code merged to main branch
- [ ] Database migrations tested on staging
- [ ] Integration tests passing in CI
- [ ] Documentation published
- [ ] Demo prepared for stakeholder review
- [ ] Ready for Phase 2 kickoff


