import type { Pool } from 'pg';
import type { VerifiableCredential } from '@veramo/core';

export interface TrustFramework {
  id: string;  // 'ov-default', 'patreon-creator-trust', 'behance-pro'
  name: string;
  description?: string;
  issuerDid: string;  // Who defines this framework
  credentialTypes: string[];  // Which VCs are part of this framework
  policyRules: {
    requiredCredentials?: string[];
    trustScoreThreshold?: number;
    allowedIssuers?: string[];
    [key: string]: unknown;
  };
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export class TrustFrameworkRegistry {
  constructor(private pool: Pool) {}

  async registerFramework(framework: Omit<TrustFramework, 'createdAt'>): Promise<TrustFramework> {
    const query = `
      INSERT INTO trust_frameworks (
        id, name, description, issuer_did, credential_types, policy_rules, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, name, description, issuer_did, credential_types, policy_rules, metadata, created_at
    `;

    const result = await this.pool.query(query, [
      framework.id,
      framework.name,
      framework.description || null,
      framework.issuerDid,
      framework.credentialTypes,
      JSON.stringify(framework.policyRules),
      framework.metadata ? JSON.stringify(framework.metadata) : null,
    ]);

    return this.rowToFramework(result.rows[0]);
  }

  async getFramework(id: string): Promise<TrustFramework | null> {
    const query = `
      SELECT id, name, description, issuer_did, credential_types, policy_rules, metadata, created_at
      FROM trust_frameworks
      WHERE id = $1
    `;

    const result = await this.pool.query(query, [id]);

    if (result.rows.length === 0) {
      return null;
    }

    return this.rowToFramework(result.rows[0]);
  }

  async getFrameworkForTenant(tenantId: string): Promise<TrustFramework | null> {
    // First get tenant's trust_framework_id
    const tenantQuery = `
      SELECT trust_framework_id FROM tenants WHERE id = $1
    `;
    const tenantResult = await this.pool.query(tenantQuery, [tenantId]);

    if (tenantResult.rows.length === 0 || !tenantResult.rows[0].trust_framework_id) {
      // Return default framework if tenant doesn't have one
      return this.getFramework('ov-default');
    }

    const frameworkId = tenantResult.rows[0].trust_framework_id;
    return this.getFramework(frameworkId);
  }

  async validateAgainstFramework(
    tenantId: string,
    credentials: VerifiableCredential[]
  ): Promise<{ valid: boolean; missingCredentials?: string[]; errors?: string[] }> {
    const framework = await this.getFrameworkForTenant(tenantId);

    if (!framework) {
      return {
        valid: false,
        errors: ['Trust framework not found for tenant'],
      };
    }

    // Check required credentials
    if (framework.policyRules.requiredCredentials) {
      const presentedTypes = credentials.flatMap(vc => vc.type || []);
      const missing = framework.policyRules.requiredCredentials.filter(
        req => !presentedTypes.includes(req)
      );

      if (missing.length > 0) {
        return {
          valid: false,
          missingCredentials: missing,
        };
      }
    }

    // Check allowed issuers
    if (framework.policyRules.allowedIssuers) {
      const issuerIds = credentials.map(vc => {
        if (typeof vc.issuer === 'string') {
          return vc.issuer;
        }
        return vc.issuer?.id;
      }).filter(Boolean);

      const invalidIssuers = issuerIds.filter(
        issuer => !framework.policyRules.allowedIssuers!.includes(issuer as string)
      );

      if (invalidIssuers.length > 0) {
        return {
          valid: false,
          errors: [`Invalid issuers: ${invalidIssuers.join(', ')}`],
        };
      }
    }

    // Check trust score threshold (if applicable)
    // This would require calculating trust points from credentials
    // For now, we'll skip this check as it requires integration with trust policy engine

    return { valid: true };
  }

  async listFrameworks(): Promise<TrustFramework[]> {
    const query = `
      SELECT id, name, description, issuer_did, credential_types, policy_rules, metadata, created_at
      FROM trust_frameworks
      ORDER BY created_at DESC
    `;

    const result = await this.pool.query(query);

    return result.rows.map(row => this.rowToFramework(row));
  }

  async updateFramework(
    id: string,
    updates: Partial<Omit<TrustFramework, 'id' | 'createdAt'>>
  ): Promise<TrustFramework | null> {
    const updatesList: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (updates.name !== undefined) {
      updatesList.push(`name = $${paramIndex++}`);
      values.push(updates.name);
    }

    if (updates.description !== undefined) {
      updatesList.push(`description = $${paramIndex++}`);
      values.push(updates.description || null);
    }

    if (updates.credentialTypes !== undefined) {
      updatesList.push(`credential_types = $${paramIndex++}`);
      values.push(updates.credentialTypes);
    }

    if (updates.policyRules !== undefined) {
      updatesList.push(`policy_rules = $${paramIndex++}`);
      values.push(JSON.stringify(updates.policyRules));
    }

    if (updates.metadata !== undefined) {
      updatesList.push(`metadata = $${paramIndex++}`);
      values.push(JSON.stringify(updates.metadata));
    }

    if (updatesList.length === 0) {
      return this.getFramework(id);
    }

    values.push(id);
    const query = `
      UPDATE trust_frameworks
      SET ${updatesList.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING id, name, description, issuer_did, credential_types, policy_rules, metadata, created_at
    `;

    const result = await this.pool.query(query, values);

    if (result.rows.length === 0) {
      return null;
    }

    return this.rowToFramework(result.rows[0]);
  }

  private rowToFramework(row: Record<string, unknown>): TrustFramework {
    return {
      id: row.id as string,
      name: row.name as string,
      description: (row.description as string | undefined) || undefined,
      issuerDid: row.issuer_did as string,
      credentialTypes: (row.credential_types as string[]) || [],
      policyRules: (row.policy_rules as Record<string, unknown>) || {},
      metadata: (row.metadata as Record<string, unknown> | undefined) || undefined,
      createdAt: row.created_at as Date,
    };
  }
}

