import type { Pool } from 'pg';
import { AccessCredentialBuilder, type AccessCredential } from '@ove/vc';
import { generateDidKeyFromUserId } from '../utils/did-key-generator.js';

export interface Tenant {
  id: string;
  name: string;
  namespaceDid: string;
  trustFrameworkId?: string;
  metadata?: {
    ocaBundleId?: string;
    branding?: {
      logo: string;
      primaryColor: string;
      secondaryColor?: string;
    };
    defaultPolicies?: Record<string, unknown>;
  };
  createdAt: Date;
}

export class TenantService {
  constructor(private pool: Pool) {}

  async createTenant(
    id: string,
    name: string,
    namespaceDid: string,
    trustFrameworkId?: string,
    metadata?: Tenant['metadata']
  ): Promise<Tenant> {
    const query = `
      INSERT INTO tenants (id, name, namespace_did, trust_framework_id, metadata)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, name, namespace_did, trust_framework_id, metadata, created_at
    `;
    
    const result = await this.pool.query(query, [
      id,
      name,
      namespaceDid,
      trustFrameworkId || null,
      metadata ? JSON.stringify(metadata) : null,
    ]);

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      namespaceDid: row.namespace_did,
      trustFrameworkId: row.trust_framework_id || undefined,
      metadata: row.metadata || undefined,
      createdAt: row.created_at,
    };
  }

  async getTenant(id: string): Promise<Tenant | null> {
    const query = `
      SELECT id, name, namespace_did, trust_framework_id, metadata, created_at
      FROM tenants
      WHERE id = $1
    `;
    
    const result = await this.pool.query(query, [id]);
    
    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      namespaceDid: row.namespace_did,
      trustFrameworkId: row.trust_framework_id || undefined,
      metadata: row.metadata || undefined,
      createdAt: row.created_at,
    };
  }

  async getTenantByNamespace(namespaceDid: string): Promise<Tenant | null> {
    const query = `
      SELECT id, name, namespace_did, trust_framework_id, metadata, created_at
      FROM tenants
      WHERE namespace_did = $1
    `;
    
    const result = await this.pool.query(query, [namespaceDid]);
    
    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      namespaceDid: row.namespace_did,
      trustFrameworkId: row.trust_framework_id || undefined,
      metadata: row.metadata || undefined,
      createdAt: row.created_at,
    };
  }

  async updateTenant(
    id: string,
    updates: {
      name?: string;
      trustFrameworkId?: string;
      metadata?: Tenant['metadata'];
    }
  ): Promise<Tenant | null> {
    const updatesList: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (updates.name !== undefined) {
      updatesList.push(`name = $${paramIndex++}`);
      values.push(updates.name);
    }

    if (updates.trustFrameworkId !== undefined) {
      updatesList.push(`trust_framework_id = $${paramIndex++}`);
      values.push(updates.trustFrameworkId || null);
    }

    if (updates.metadata !== undefined) {
      updatesList.push(`metadata = $${paramIndex++}`);
      values.push(JSON.stringify(updates.metadata));
    }

    if (updatesList.length === 0) {
      return this.getTenant(id);
    }

    values.push(id);
    const query = `
      UPDATE tenants
      SET ${updatesList.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING id, name, namespace_did, trust_framework_id, metadata, created_at
    `;

    const result = await this.pool.query(query, values);

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      namespaceDid: row.namespace_did,
      trustFrameworkId: row.trust_framework_id || undefined,
      metadata: row.metadata || undefined,
      createdAt: row.created_at,
    };
  }

  async listTenants(): Promise<Tenant[]> {
    const query = `
      SELECT id, name, namespace_did, trust_framework_id, metadata, created_at
      FROM tenants
      ORDER BY created_at DESC
    `;
    
    const result = await this.pool.query(query);
    
    return result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      namespaceDid: row.namespace_did,
      trustFrameworkId: row.trust_framework_id || undefined,
      metadata: row.metadata || undefined,
      createdAt: row.created_at,
    }));
  }

  /**
   * Issue Access Credential for a user in a tenant
   * 
   * Creates an AccessCredential VC that grants access rights to a specific tenant.
   * The credential is returned with a PendingSignature proof and must be signed by the caller.
   * 
   * @param userId - Logto user ID (will be converted to DID format)
   * @param tenantId - Identifier of the tenant
   * @param issuerDid - DID of the issuer (the Engine)
   * @param roles - Optional roles (defaults to ['viewer'])
   * @param capabilities - Optional capabilities (defaults to ['read'])
   * @param expiresAt - Optional expiration date
   * @returns AccessCredential with PendingSignature proof (to be signed by caller)
   */
  issueAccessCredential(
    userId: string,
    tenantId: string,
    issuerDid: string,
    roles: Array<'admin' | 'editor' | 'viewer' | 'uploader'> = ['viewer'],
    capabilities: Array<'upload' | 'verify' | 'delete' | 'sign' | 'manage' | 'read'> = ['read'],
    expiresAt?: string
  ): AccessCredential {
    // Convert userId to DID format
    // In production, this should resolve the actual DID from the user's identity
    // For now, generate a deterministic did:key from the user ID
    const userDid = userId.startsWith('did:') ? userId : generateDidKeyFromUserId(userId);
    
    const builder = new AccessCredentialBuilder();
    return builder.createAccessCredential(
      userDid,
      tenantId,
      roles,
      capabilities,
      issuerDid,
      expiresAt
    );
  }
}

