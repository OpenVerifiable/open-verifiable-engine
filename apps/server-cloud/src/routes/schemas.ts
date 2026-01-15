// @ts-nocheck
import type { FastifyInstance } from 'fastify';
import { SchemaRegistry } from '@ove/schemas';
import type { VerifiableCredential } from '@openverifiable/open-verifiable-id-sdk';

/**
 * Schema Registry Routes
 * 
 * GET /schemas - List all schemas
 * GET /schemas/:id - Get specific schema
 * GET /schemas/framework/:fwId - Schemas for trust framework
 * POST /schemas/validate - Validate credential against schema
 * GET /schemas/:id/oca - Get OCA bundle for schema
 */
export async function registerSchemaRoutes(
  fastify: FastifyInstance,
  schemaRegistry: SchemaRegistry
) {
  /**
   * List all schemas
   */
  fastify.get('/schemas', {
    schema: {
      tags: ['schemas'],
      description: 'List all available credential schemas',
    }
  }, async () => {
    const schemas = await schemaRegistry.listSchemas();
    return { schemas };
  });

  /**
   * Get specific schema
   */
  fastify.get('/schemas/:id', {
    schema: {
      tags: ['schemas'],
      description: 'Get specific schema by ID',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const schema = await schemaRegistry.getSchema(id);

    if (!schema) {
      return reply.code(404).send({ error: 'Schema not found' });
    }

    return schema;
  });

  /**
   * Get schemas for trust framework
   */
  fastify.get('/schemas/framework/:fwId', {
    schema: {
      tags: ['schemas'],
      description: 'Get schemas recognized by a trust framework',
      params: {
        type: 'object',
        properties: {
          fwId: { type: 'string' }
        }
      }
    }
  }, async (req) => {
    const { fwId } = req.params as { fwId: string };
    const schemas = await schemaRegistry.getSchemasForFramework(fwId);
    return { schemas };
  });

  /**
   * Validate credential against schema
   */
  fastify.post('/schemas/validate', {
    schema: {
      tags: ['schemas'],
      description: 'Validate a credential against its schema',
      body: {
        type: 'object',
        required: ['credential'],
        properties: {
          credential: { type: 'object' },
          schemaId: { type: 'string' }
        }
      }
    }
  }, async (req) => {
    const { credential, schemaId } = req.body as { 
      credential: VerifiableCredential; 
      schemaId?: string 
    };

    const result = await schemaRegistry.validateCredential(credential as Record<string, unknown>, schemaId);

    return result;
  });

  /**
   * Get OCA bundle for schema
   */
  fastify.get('/schemas/:id/oca', {
    schema: {
      tags: ['schemas'],
      description: 'Get OCA overlay bundle for schema',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const schema = await schemaRegistry.getSchema(id);

    if (!schema) {
      return reply.code(404).send({ error: 'Schema not found' });
    }

    if (!schema.ocaBundleId) {
      return reply.code(404).send({ error: 'OCA bundle not available for this schema' });
    }

    // In production, would load OCA bundle from Cheqd DLR or GitHub
    // For now, return the bundle ID
    return {
      schemaId: id,
      ocaBundleId: schema.ocaBundleId,
      message: 'OCA bundle should be loaded from Cheqd DLR or GitHub',
    };
  });
}

