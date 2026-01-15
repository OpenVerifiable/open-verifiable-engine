// @ts-nocheck
import type { FastifyInstance } from 'fastify';
import type { PostgresAdapter } from '@ove/storage';
import { unifiedAuth } from '../middleware/unified-auth.js';
import { TenantMembershipBuilder } from '@ove/vc';
import { CredentialAuditService } from '@ove/vc';
import type { OpenVerifiableAgent } from '@openverifiable/open-verifiable-id-sdk';
import type { DataSource } from 'typeorm';

/**
 * Tenant Membership Routes
 * 
 * POST /tenants/:id/members - Issue TenantMembershipCredential
 * GET /tenants/:id/members/:userDid - Verify membership
 * DELETE /tenants/:id/members/:userDid - Revoke membership
 */
export async function registerTenantMembershipRoutes(
  fastify: FastifyInstance,
  dbAdapter: PostgresAdapter,
  veramoAgent: OpenVerifiableAgent,
  dbConnection: DataSource
) {
  // Use EXTERNAL_DB_ENCRYPTION_KEY or fall back to ENCRYPTION_KEY, or use dev default
  const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                       process.env.ENCRYPTION_KEY || 
                       '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'; // Dev default
  const apiKeyService = dbAdapter.getAPIKeyService(encryptionKey);

  const membershipBuilder = new TenantMembershipBuilder();
  const auditService = new CredentialAuditService(veramoAgent as Record<string, unknown>, dbAdapter.getPool());

  /**
   * Issue Tenant Membership Credential
   * 
   * Privacy-preserving:
   * - Issues credential with minimal PII
   * - Stores audit hash on Cheqd DLR (no PII on-chain)
   * - Caches only pointer in DB
   */
  fastify.post('/tenants/:id/members', {
    preHandler: [async (req, reply) => {
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined,
        process.env.LOGTO_ISSUER
      );
      
      if (!auth || auth.type !== 'jwt') {
        return (reply as any).code(403).send({ 
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['tenant-membership'],
      description: 'Issue TenantMembershipCredential (privacy-preserving)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      },
      body: {
        type: 'object',
        required: ['userDid', 'role'],
        properties: {
          userDid: { type: 'string' },
          role: { 
            type: 'string',
            enum: ['creator', 'admin', 'viewer']
          }
        }
      }
    }
  }, async (req, reply) => {
    const { id: tenantId } = req.params as { id: string };
    const { userDid, role } = req.body as {
      userDid: string;
      role: 'creator' | 'admin' | 'viewer';
    };

    // Get tenant to find issuer DID
    const tenantService = dbAdapter.getTenantService();
    const tenant = await tenantService.getTenant(tenantId);

    if (!tenant) {
      return (reply as any).code(404).send({ error: 'Tenant not found' });
    }

    // Use tenant's namespace DID as issuer
    const issuerDid = tenant.namespaceDid;

    try {
      // 1. Create credential
      const credential = membershipBuilder.createTenantMembership(
        userDid,
        tenantId,
        role,
        issuerDid
      );

      // 2. Sign credential (using Veramo agent)
      // TODO: Use proper signer from engine
      const signedCredential = await (veramoAgent as Record<string, unknown> & { createVerifiableCredential?: (args: Record<string, unknown>) => Promise<Record<string, unknown>> }).createVerifiableCredential?.({
        credential,
        proofFormat: 'jwt',
      });

      // 3. Store audit log on Cheqd (privacy-preserving)
      const auditResult = await auditService.logCredentialIssuance(
        signedCredential,
        issuerDid,
        {
          includeMetadata: false, // Privacy: no PII on-chain
        }
      );

      return {
        credential: signedCredential,
        auditHash: auditResult.auditHash,
        cheqdResourceId: auditResult.resourceId,
        message: 'Credential issued and audit log stored on Cheqd DLR',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to issue credential';
      fastify.log.error({ err: error }, 'Error issuing tenant membership credential:');
      return (reply as any).code(500).send({
        error: message,
        code: 'CREDENTIAL_ISSUE_ERROR'
      });
    }
  });

  /**
   * Verify Tenant Membership
   * 
   * Verifies credential + checks audit log on Cheqd
   */
  fastify.get('/tenants/:id/members/:userDid', {
    schema: {
      tags: ['tenant-membership'],
      description: 'Verify tenant membership credential',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          userDid: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          credential: { type: 'string' } // JWT or JSON credential
        }
      }
    }
  }, async (req, reply) => {
    const { id: tenantId, userDid } = req.params as { id: string; userDid: string };
    const { credential } = req.query as { credential?: string };

    if (!credential) {
      return (reply as any).code(400).send({
        error: 'Credential required for verification',
        code: 'CREDENTIAL_REQUIRED'
      });
    }

    // Get tenant to find issuer DID
    const tenantService = dbAdapter.getTenantService();
    const tenant = await tenantService.getTenant(tenantId);

    if (!tenant) {
      return (reply as any).code(404).send({ error: 'Tenant not found' });
    }

    try {
      // Parse credential (JWT or JSON)
      let parsedCredential: Record<string, unknown>;
      try {
        parsedCredential = JSON.parse(credential);
      } catch {
        // Assume JWT - would need to decode
        return (reply as any).code(400).send({
          error: 'JWT credential decoding not yet implemented',
          code: 'JWT_NOT_SUPPORTED'
        });
      }

      // Verify credential signature
      const verification = await (veramoAgent as Record<string, unknown> & { verifyCredential?: (args: Record<string, unknown>) => Promise<Record<string, unknown>> }).verifyCredential?.({
        credential: parsedCredential,
      });

      if (!verification.isValid) {
        return (reply as any).code(403).send({
          verified: false,
          error: 'Credential signature invalid',
          errors: verification.validationErrors || [],
        });
      }

      // Verify audit log on Cheqd
      const auditVerification = await auditService.verifyCredentialIssuance(
        parsedCredential,
        tenant.namespaceDid
      );

      if (!auditVerification.verified) {
        return (reply as any).code(403).send({
          verified: false,
          error: 'Credential not found in audit log',
          auditError: auditVerification.error,
        });
      }

      return {
        verified: true,
        credential: parsedCredential,
        auditRecord: auditVerification.auditRecord,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Verification failed';
      fastify.log.error({ err: error }, 'Error verifying tenant membership:');
      return (reply as any).code(500).send({
        error: message,
        code: 'VERIFICATION_ERROR'
      });
    }
  });

  /**
   * Revoke Tenant Membership
   * 
   * Updates audit log on Cheqd (creates new version with revoked status)
   */
  fastify.delete('/tenants/:id/members/:userDid', {
    preHandler: [async (req, reply) => {
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined,
        process.env.LOGTO_ISSUER
      );
      
      if (!auth || auth.type !== 'jwt') {
        return (reply as any).code(403).send({ 
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['tenant-membership'],
      description: 'Revoke tenant membership credential',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          userDid: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          credential: { type: 'string' } // Credential to revoke
        }
      }
    }
  }, async (req, reply) => {
    const { id: tenantId, userDid } = req.params as { id: string; userDid: string };
    const { credential } = req.query as { credential?: string };

    if (!credential) {
      return (reply as any).code(400).send({
        error: 'Credential required for revocation',
        code: 'CREDENTIAL_REQUIRED'
      });
    }

    // Get tenant to find issuer DID
    const tenantService = dbAdapter.getTenantService();
    const tenant = await tenantService.getTenant(tenantId);

    if (!tenant) {
      return (reply as any).code(404).send({ error: 'Tenant not found' });
    }

    try {
      // Parse credential
      const parsedCredential = JSON.parse(credential);

      // Revoke in audit log (updates Cheqd DLR)
      await auditService.revokeCredential(
        parsedCredential,
        tenant.namespaceDid
      );

      return {
        success: true,
        message: 'Membership credential revoked in audit log',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Revocation failed';
      fastify.log.error({ err: error }, 'Error revoking tenant membership:');
      return (reply as any).code(500).send({
        error: message,
        code: 'REVOCATION_ERROR'
      });
    }
  });
}

