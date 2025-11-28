import type { FastifyInstance } from 'fastify';
import type { PostgresAdapter } from '@ove/storage';
import { unifiedAuth } from '../middleware/unified-auth.js';
import { tenantContext } from '../middleware/tenant-context.js';

/**
 * Tenant Management Routes
 * 
 * POST /tenants - Create a new tenant
 * GET /tenants/:id - Get tenant details
 * GET /tenants - List all tenants
 * PUT /tenants/:id - Update tenant
 */
export async function registerTenantRoutes(
  fastify: FastifyInstance,
  dbAdapter: PostgresAdapter
) {
  // Use EXTERNAL_DB_ENCRYPTION_KEY or fall back to ENCRYPTION_KEY, or use dev default
  const encryptionKey = process.env.EXTERNAL_DB_ENCRYPTION_KEY || 
                       process.env.ENCRYPTION_KEY || 
                       '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'; // Dev default
  const apiKeyService = dbAdapter.getAPIKeyService(encryptionKey);

  /**
   * Create a new tenant
   */
  fastify.post('/tenants', {
    preHandler: [async (req, reply) => {
      const auth = await unifiedAuth(
        req,
        reply,
        apiKeyService,
        undefined,
        process.env.LOGTO_ISSUER
      );
      
      if (!auth || auth.type !== 'jwt') {
        return reply.code(403).send({ 
          error: 'Only authenticated users can create tenants',
          code: 'AUTH_REQUIRED'
        });
      }
      
      req.auth = auth;
    }],
    schema: {
      tags: ['tenants'],
      description: 'Create a new tenant/namespace',
      body: {
        type: 'object',
        required: ['id', 'name', 'namespaceDid'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          namespaceDid: { type: 'string' },
          trustFrameworkId: { type: 'string' },
          metadata: { type: 'object' }
        }
      }
    }
  }, async (req, reply) => {
    const { id, name, namespaceDid, trustFrameworkId, metadata } = req.body as {
      id: string;
      name: string;
      namespaceDid: string;
      trustFrameworkId?: string;
      metadata?: Record<string, unknown>;
    };

    const tenantService = dbAdapter.getTenantService();

    try {
      const tenant = await tenantService.createTenant(
        id,
        name,
        namespaceDid,
        trustFrameworkId,
        metadata
      );

      return reply.code(201).send(tenant);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create tenant';
      
      // Check for unique constraint violation
      if (message.includes('unique') || message.includes('duplicate')) {
        return reply.code(409).send({
          error: 'Tenant with this ID or namespace DID already exists',
          code: 'TENANT_EXISTS'
        });
      }

      return reply.code(500).send({
        error: message,
        code: 'TENANT_CREATE_ERROR'
      });
    }
  });

  /**
   * Get tenant by ID
   */
  fastify.get('/tenants/:id', {
    schema: {
      tags: ['tenants'],
      description: 'Get tenant details',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const tenantService = dbAdapter.getTenantService();
    const tenant = await tenantService.getTenant(id);

    if (!tenant) {
      return reply.code(404).send({ error: 'Tenant not found' });
    }

    return tenant;
  });

  /**
   * List all tenants
   */
  fastify.get('/tenants', {
    schema: {
      tags: ['tenants'],
      description: 'List all tenants'
    }
  }, async () => {
    const tenantService = dbAdapter.getTenantService();
    const tenants = await tenantService.listTenants();
    return { tenants };
  });

  /**
   * Update tenant
   */
  fastify.put('/tenants/:id', {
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
      tags: ['tenants'],
      description: 'Update tenant',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      },
      body: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          trustFrameworkId: { type: 'string' },
          metadata: { type: 'object' }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const updates = req.body as {
      name?: string;
      trustFrameworkId?: string;
      metadata?: Record<string, unknown>;
    };

    const tenantService = dbAdapter.getTenantService();
    const tenant = await tenantService.updateTenant(id, updates);

    if (!tenant) {
      return reply.code(404).send({ error: 'Tenant not found' });
    }

    return tenant;
  });
}

