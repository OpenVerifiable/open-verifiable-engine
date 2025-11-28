import type { FastifyInstance } from 'fastify';
import { OCAOverlayEngine } from '@ove/engine-core';
import type { PostgresAdapter } from '@ove/storage';

/**
 * Tenant Branding Routes
 * 
 * GET /tenants/:id/branding - Get tenant's OCA branding
 * GET /tenants/:id/oca/:schemaId - Get tenant-specific OCA bundle
 */
export async function registerBrandingRoutes(
  fastify: FastifyInstance,
  dbAdapter: PostgresAdapter
) {
  // Get pool from adapter for tenant metadata lookup
  const pool = dbAdapter.getPool();
  const overlayEngine = new OCAOverlayEngine(pool);

  /**
   * Get tenant's branding configuration
   */
  fastify.get('/tenants/:id/branding', {
    schema: {
      tags: ['branding'],
      description: 'Get tenant OCA branding configuration',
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

    return {
      tenantId: tenant.id,
      branding: tenant.metadata?.branding || null,
      ocaBundleId: tenant.metadata?.ocaBundleId || null,
    };
  });

  /**
   * Get tenant-specific OCA bundle for a schema
   */
  fastify.get('/tenants/:id/oca/:schemaId', {
    schema: {
      tags: ['branding'],
      description: 'Get tenant-specific OCA overlay bundle for schema',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          schemaId: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id, schemaId } = req.params as { id: string; schemaId: string };
    
    const bundle = await overlayEngine.loadOverlayForTenant(id, schemaId);

    if (!bundle) {
      return reply.code(404).send({ 
        error: 'OCA bundle not found',
        hint: 'No tenant-specific or default bundle available'
      });
    }

    return bundle;
  });

  /**
   * Apply OCA overlays to schema with user context
   */
  fastify.post('/tenants/:id/oca/:schemaId/apply', {
    schema: {
      tags: ['branding'],
      description: 'Apply OCA overlays to schema based on user context',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          schemaId: { type: 'string' }
        }
      },
      body: {
        type: 'object',
        required: ['baseSchema', 'context'],
        properties: {
          baseSchema: { type: 'object' },
          context: {
            type: 'object',
            properties: {
              role: { type: 'string' },
              locale: { type: 'string' },
              experience_level: { type: 'string' },
              use_case: { type: 'string' }
            }
          }
        }
      }
    }
  }, async (req, reply) => {
    const { id, schemaId } = req.params as { id: string; schemaId: string };
    const { baseSchema, context } = req.body as { 
      baseSchema: Record<string, unknown>; 
      context: { role: string; locale: string; experience_level?: string; use_case?: string } 
    };

    const bundle = await overlayEngine.loadOverlayForTenant(id, schemaId);

    if (!bundle) {
      return reply.code(404).send({ 
        error: 'OCA bundle not found'
      });
    }

    const result = overlayEngine.applyOverlays(baseSchema, bundle, {
      role: context.role as 'creator' | 'institution' | 'regulator' | 'consumer',
      locale: context.locale,
      experience_level: (context.experience_level || 'intermediate') as 'novice' | 'intermediate' | 'expert',
      use_case: (context.use_case || 'display') as 'display' | 'verification' | 'compliance' | 'trading',
    });

    return result;
  });
}

