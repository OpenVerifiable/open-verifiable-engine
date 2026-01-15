// @ts-nocheck
import type { FastifyInstance } from 'fastify';
import type { PostgresAdapter } from '@ove/storage';
import { unifiedAuth } from '../middleware/unified-auth.js';

/**
 * Trust Framework Routes
 * 
 * POST /trust-frameworks - Register a trust framework
 * GET /trust-frameworks/:id - Get trust framework
 * GET /trust-frameworks - List all frameworks
 * GET /trust-frameworks/tenant/:tenantId - Get framework for tenant
 * POST /trust-frameworks/validate - Validate credentials against framework
 */
export async function registerTrustFrameworkRoutes(
  fastify: FastifyInstance,
  dbAdapter: PostgresAdapter
) {
  // Use EXTERNAL_DB_ENCRYPTION_KEY or fall back to ENCRYPTION_KEY, or use dev default
  const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                       process.env.ENCRYPTION_KEY || 
                       '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'; // Dev default
  const apiKeyService = dbAdapter.getAPIKeyService(encryptionKey);

  /**
   * Register a trust framework
   */
  fastify.post('/trust-frameworks', {
    preHandler: [async (req, reply) => {
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined,
        process.env.LOGTO_ISSUER
      );
      
      if (!auth) {
        return; // Error already sent
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['trust-frameworks'],
      description: 'Register a new trust framework',
      body: {
        type: 'object',
        required: ['id', 'name', 'issuerDid', 'credentialTypes'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          description: { type: 'string' },
          issuerDid: { type: 'string' },
          credentialTypes: {
            type: 'array',
            items: { type: 'string' }
          },
          policyRules: { type: 'object' },
          metadata: { type: 'object' }
        }
      }
    }
  }, async (req, reply) => {
    const framework = req.body as {
      id: string;
      name: string;
      description?: string;
      issuerDid: string;
      credentialTypes: string[];
      policyRules?: Record<string, unknown>;
      metadata?: Record<string, unknown>;
    };

    const registry = dbAdapter.getTrustFrameworkRegistry();

    try {
      const frameworkWithDefaults = {
        ...framework,
        policyRules: framework.policyRules || {}
      };
      const result = await registry.registerFramework(frameworkWithDefaults);
      return reply.code(201).send(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to register framework';
      
      if (message.includes('unique') || message.includes('duplicate')) {
        return reply.code(409).send({
          error: 'Trust framework with this ID already exists',
          code: 'FRAMEWORK_EXISTS'
        });
      }

      return reply.code(500).send({
        error: message,
        code: 'FRAMEWORK_REGISTER_ERROR'
      });
    }
  });

  /**
   * Get trust framework by ID
   */
  fastify.get('/trust-frameworks/:id', {
    schema: {
      tags: ['trust-frameworks'],
      description: 'Get trust framework by ID',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const registry = dbAdapter.getTrustFrameworkRegistry();
    const framework = await registry.getFramework(id);

    if (!framework) {
      return reply.code(404).send({ error: 'Trust framework not found' });
    }

    return framework;
  });

  /**
   * List all trust frameworks
   */
  fastify.get('/trust-frameworks', {
    schema: {
      tags: ['trust-frameworks'],
      description: 'List all trust frameworks'
    }
  }, async () => {
    const registry = dbAdapter.getTrustFrameworkRegistry();
    const frameworks = await registry.listFrameworks();
    return { frameworks };
  });

  /**
   * Get framework for tenant
   */
  fastify.get('/trust-frameworks/tenant/:tenantId', {
    schema: {
      tags: ['trust-frameworks'],
      description: 'Get trust framework for a tenant',
      params: {
        type: 'object',
        properties: {
          tenantId: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { tenantId } = req.params as { tenantId: string };
    const registry = dbAdapter.getTrustFrameworkRegistry();
    const framework = await registry.getFrameworkForTenant(tenantId);

    if (!framework) {
      return reply.code(404).send({ error: 'Trust framework not found for tenant' });
    }

    return framework;
  });

  /**
   * Validate credentials against framework
   */
  fastify.post('/trust-frameworks/validate', {
    schema: {
      tags: ['trust-frameworks'],
      description: 'Validate credentials against a tenant\'s trust framework',
      body: {
        type: 'object',
        required: ['tenantId', 'credentials'],
        properties: {
          tenantId: { type: 'string' },
          credentials: {
            type: 'array',
            items: { type: 'object' }
          }
        }
      }
    }
  }, async (req) => {
    const { tenantId, credentials } = req.body as {
      tenantId: string;
      credentials: Array<Record<string, unknown>>;
    };

    const registry = dbAdapter.getTrustFrameworkRegistry();
    const result = await registry.validateAgainstFramework(tenantId, credentials as Array<Record<string, unknown>>);

    return result;
  });
}

