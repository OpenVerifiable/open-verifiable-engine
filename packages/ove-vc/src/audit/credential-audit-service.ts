import type { TAgent } from '@veramo/core';
import type { W3CVerifiableCredential } from '@veramo/core';
import { createHash } from 'crypto';
import type { Pool } from 'pg';

/**
 * Privacy-Preserving Credential Audit Service
 * 
 * Stores minimal audit records on Cheqd DLR:
 * - credentialHash (immutable proof)
 * - issuedAt (timestamp)
 * - status (active/revoked)
 * 
 * NO PII stored on-chain (no userId, tenantId, etc.)
 * 
 * DB only stores pointers (resource IDs) for fast lookup, never duplicates data.
 */

export interface AuditRecord {
  credentialHash: string;
  issuedAt: string;
  status: 'active' | 'revoked';
  cheqdResourceId?: string; // Pointer to Cheqd DLR
}

export interface CredentialAuditOptions {
  // Privacy: Don't store PII on-chain
  includeMetadata?: boolean; // Default: false (privacy-preserving)
  metadata?: Record<string, unknown>; // Only if includeMetadata=true
}

export class CredentialAuditService {
  constructor(
    private agent: TAgent<Record<string, unknown>> & {
      cheqdCreateResource?: (args: {
        collectionId: string;
        resourceName: string;
        resourceType: string;
        data: string;
        kms: string;
        issuerDid: string;
      }) => Promise<{ resourceId: string }>;
      cheqdGetResource?: (args: {
        collectionId: string;
        resourceName: string;
        resourceId?: string;
      }) => Promise<{ data: string }>;
    },
    private pool?: Pool // Optional: for caching pointers only
  ) {}

  /**
   * Compute privacy-preserving hash of credential
   * 
   * Hash includes:
   * - Credential ID
   * - Issuer DID
   * - Issuance date
   * - Credential type
   * 
   * Does NOT include:
   * - Subject ID (userId)
   * - Tenant ID
   * - Any PII
   */
  private computeAuditHash(credential: W3CVerifiableCredential): string {
    // W3CVerifiableCredential can be a string or object
    const cred = typeof credential === 'string' ? JSON.parse(credential) : credential;
    
    const credObj = cred as Record<string, unknown>;
    const auditData = {
      id: credObj.id,
      issuer: typeof credObj.issuer === 'string' 
        ? credObj.issuer 
        : (credObj.issuer as Record<string, unknown>)?.id,
      issuanceDate: credObj.issuanceDate,
      type: credObj.type,
      // Explicitly exclude credentialSubject for privacy
    };
    
    return createHash('sha256')
      .update(JSON.stringify(auditData))
      .digest('hex');
  }

  /**
   * Store audit record on Cheqd DLR (privacy-preserving)
   * 
   * Only stores:
   * - credentialHash (immutable proof)
   * - issuedAt (timestamp)
   * - status (active/revoked)
   * 
   * Returns resource ID for DB pointer storage
   */
  async logCredentialIssuance(
    credential: W3CVerifiableCredential,
    issuerDid: string,
    options: CredentialAuditOptions = {}
  ): Promise<{ resourceId: string; auditHash: string }> {
    if (!this.agent.cheqdCreateResource) {
      throw new Error('Cheqd resource creation not available');
    }

    const auditHash = this.computeAuditHash(credential);
    const collectionId = this.getCollectionId(issuerDid);

    // W3CVerifiableCredential can be a string or object
    const cred = typeof credential === 'string' ? JSON.parse(credential) : credential;

    // Privacy-preserving audit record (minimal data)
    const credObj = cred as Record<string, unknown>;
    const auditRecord: AuditRecord = {
      credentialHash: auditHash,
      issuedAt: (typeof credObj.issuanceDate === 'string' ? credObj.issuanceDate : undefined) || new Date().toISOString(),
      status: 'active',
    };

    // Only include metadata if explicitly requested (for compliance)
    const resourceData = options.includeMetadata && options.metadata
      ? { ...auditRecord, metadata: options.metadata }
      : auditRecord;

    // Store on Cheqd DLR
    const [kms] = await (this.agent.keyManagerGetKeyManagementSystems?.() || Promise.resolve(['local']));
    
    const resourceName = `audit-${auditHash.substring(0, 16)}`;
    const result = await this.agent.cheqdCreateResource({
      collectionId,
      resourceName,
      resourceType: 'application/json',
      data: JSON.stringify(resourceData),
      kms,
      issuerDid,
    }) as { resourceId: string };

    // Store ONLY pointer in DB (not duplicate data)
    if (this.pool) {
      await this.cachePointer(auditHash, result.resourceId, issuerDid);
    }

    return {
      resourceId: result.resourceId,
      auditHash,
    };
  }

  /**
   * Verify credential was issued (check audit log on Cheqd)
   * 
   * Privacy-preserving: Only checks hash, doesn't reveal subject
   */
  async verifyCredentialIssuance(
    credential: W3CVerifiableCredential,
    issuerDid: string
  ): Promise<{ verified: boolean; auditRecord?: AuditRecord; error?: string }> {
    const auditHash = this.computeAuditHash(credential);
    const collectionId = this.getCollectionId(issuerDid);

    try {
      // First check cache (DB pointer) for fast lookup
      let resourceId: string | null = null;
      if (this.pool) {
        resourceId = await this.getCachedPointer(auditHash, issuerDid);
      }

      // If not cached, construct resource name from hash
      const resourceName = resourceId 
        ? undefined // Will use resourceId if available
        : `audit-${auditHash.substring(0, 16)}`;

      if (!this.agent.cheqdGetResource) {
        throw new Error('Cheqd resource retrieval not available');
      }

      // Fetch from Cheqd (source of truth)
      const resource = await this.agent.cheqdGetResource({
        collectionId,
        resourceName: resourceName || '',
        resourceId: resourceId || undefined,
      });

      const auditRecord = JSON.parse(resource.data) as AuditRecord;

      // Verify hash matches
      if (auditRecord.credentialHash !== auditHash) {
        return {
          verified: false,
          error: 'Audit hash mismatch',
        };
      }

      return {
        verified: true,
        auditRecord,
      };
    } catch (error) {
      return {
        verified: false,
        error: error instanceof Error ? error.message : 'Audit verification failed',
      };
    }
  }

  /**
   * Revoke credential in audit log
   * 
   * Updates status on Cheqd DLR (immutable, so creates new version)
   */
  async revokeCredential(
    credential: W3CVerifiableCredential,
    issuerDid: string
  ): Promise<void> {
    const auditHash = this.computeAuditHash(credential);
    const collectionId = this.getCollectionId(issuerDid);

    // Get existing audit record
    const verification = await this.verifyCredentialIssuance(credential, issuerDid);
    
    if (!verification.verified || !verification.auditRecord) {
      throw new Error('Credential not found in audit log');
    }

    // Create new version with revoked status
    const revokedRecord: AuditRecord = {
      ...verification.auditRecord,
      status: 'revoked',
    };

    if (!this.agent.cheqdCreateResource) {
      throw new Error('Cheqd resource creation not available');
    }

    const [kms] = await (this.agent.keyManagerGetKeyManagementSystems?.() || Promise.resolve(['local']));
    
    // Create new version (Cheqd DLR versions are immutable)
    await this.agent.cheqdCreateResource({
      collectionId,
      resourceName: `audit-${auditHash.substring(0, 16)}-revoked`,
      resourceType: 'application/json',
      data: JSON.stringify(revokedRecord),
      kms,
      issuerDid,
    });

    // Update cache pointer (point to new revoked version)
    if (this.pool) {
      await this.updateCachedPointer(auditHash, issuerDid, 'revoked');
    }
  }

  /**
   * Get collection ID from issuer DID
   * 
   * Privacy: Collection ID doesn't reveal tenant/user info
   */
  private getCollectionId(issuerDid: string): string {
    // Extract namespace from DID (e.g., did:cheqd:patreon -> patreon)
    const match = issuerDid.match(/did:cheqd:[^:]+:(.+)/);
    if (match) {
      return `${match[1]}-audit-log`;
    }
    // Fallback: hash DID for privacy
    return `audit-${createHash('sha256').update(issuerDid).digest('hex').substring(0, 16)}`;
  }

  /**
   * Cache pointer in DB (NOT duplicate data, just pointer)
   * 
   * DB stores:
   * - auditHash (for lookup)
   * - cheqdResourceId (pointer to Cheqd)
   * - issuerDid (for scoping)
   * - status (cache only, verify against Cheqd)
   * - lastVerified (cache invalidation)
   * 
   * Does NOT store:
   * - Credential data
   * - Subject ID
   * - Tenant ID
   * - Any PII
   */
  private async cachePointer(
    auditHash: string,
    cheqdResourceId: string,
    issuerDid: string
  ): Promise<void> {
    if (!this.pool) return;

    await this.pool.query(`
      INSERT INTO credential_audit_cache (
        audit_hash, cheqd_resource_id, issuer_did, status, cached_at
      ) VALUES ($1, $2, $3, 'active', NOW())
      ON CONFLICT (audit_hash, issuer_did) 
      DO UPDATE SET 
        cheqd_resource_id = $2,
        status = 'active',
        cached_at = NOW()
    `, [auditHash, cheqdResourceId, issuerDid]);
  }

  /**
   * Get cached pointer (fast lookup)
   * 
   * Returns resource ID for fast Cheqd lookup, but always verify against Cheqd
   */
  private async getCachedPointer(
    auditHash: string,
    issuerDid: string
  ): Promise<string | null> {
    if (!this.pool) return null;

    const result = await this.pool.query(`
      SELECT cheqd_resource_id, cached_at
      FROM credential_audit_cache
      WHERE audit_hash = $1 AND issuer_did = $2
      LIMIT 1
    `, [auditHash, issuerDid]);

    if (result.rows.length === 0) {
      return null;
    }

    // Cache is valid for 24 hours, then re-verify
    const cachedAt = new Date(result.rows[0].cached_at);
    const ageHours = (Date.now() - cachedAt.getTime()) / (1000 * 60 * 60);
    
    if (ageHours > 24) {
      // Cache expired, will fetch fresh from Cheqd
      return null;
    }

    return result.rows[0].cheqd_resource_id;
  }

  /**
   * Update cached pointer status
   */
  private async updateCachedPointer(
    auditHash: string,
    issuerDid: string,
    status: 'active' | 'revoked'
  ): Promise<void> {
    if (!this.pool) return;

    await this.pool.query(`
      UPDATE credential_audit_cache
      SET status = $1, cached_at = NOW()
      WHERE audit_hash = $2 AND issuer_did = $3
    `, [status, auditHash, issuerDid]);
  }
}














