import type { FastifyInstance } from 'fastify';
import { RegistryService, type RegistryType, type RegistryStatus, type EntryStatus } from '@ove/storage';

/**
 * Registry Management Routes (Epic 9: Platform Verification API)
 * 
 * GET /api/v1/registries - List registries (filtered by owner/type)
 * GET /api/v1/registries/:id - Get specific registry
 * POST /api/v1/registries - Create new registry
 * PUT /api/v1/registries/:id - Update registry
 * DELETE /api/v1/registries/:id - Delete registry
 * GET /api/v1/registries/:id/entries - List entries in registry
 * GET /api/v1/registries/:id/entries/:subjectDid - Get specific entry
 * POST /api/v1/registries/:id/entries - Add entry to registry
 * DELETE /api/v1/registries/:id/entries/:subjectDid - Revoke entry
 * GET /api/v1/registries/by-owner/:did - Get registries owned by a DID
 */
export async function registerRegistryRoutes(
  fastify: FastifyInstance,
  registryService: RegistryService
) {
  /**
   * List registries (filtered by owner/type)
   */
  fastify.get('/api/v1/registries', {
    schema: {
      tags: ['registries'],
      description: 'List registries (filtered by owner DID or type)',
      querystring: {
        type: 'object',
        properties: {
          ownerDid: { type: 'string' },
          type: { type: 'string', enum: ['issuer', 'key', 'schema', 'content', 'plugin', 'app', 'engine', 'api', 'rights'] },
          status: { type: 'string', enum: ['active', 'revoked', 'archived'] }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            registries: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  ownerDid: { type: 'string' },
                  type: { type: 'string' },
                  name: { type: 'string' },
                  governanceFrameworkId: { type: 'string' },
                  metadata: { type: 'object' },
                  status: { type: 'string' },
                  createdAt: { type: 'string' },
                  updatedAt: { type: 'string' }
                }
              }
            }
          }
        }
      }
    }
  }, async (req) => {
    const { ownerDid, type, status } = req.query as { 
      ownerDid?: string; 
      type?: RegistryType; 
      status?: RegistryStatus;
    };

    let registries;

    if (ownerDid) {
      registries = await registryService.getRegistriesByOwner(ownerDid, type);
    } else if (type) {
      registries = await registryService.getRegistriesByType(type);
    } else {
      return { error: 'Must provide ownerDid or type query parameter' };
    }

    // Filter by status if provided
    if (status) {
      registries = registries.filter(r => r.status === status);
    }

    return { registries };
  });

  /**
   * Get specific registry
   */
  fastify.get('/api/v1/registries/:id', {
    schema: {
      tags: ['registries'],
      description: 'Get specific registry by ID (requires ownerDid query param)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        required: ['ownerDid'],
        properties: {
          ownerDid: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { ownerDid } = req.query as { ownerDid: string };

    const registry = await registryService.getRegistryByOwnerAndId(ownerDid, id);

    if (!registry) {
      return reply.code(404).send({ error: 'Registry not found' });
    }

    return registry;
  });

  /**
   * Create new registry
   */
  fastify.post('/api/v1/registries', {
    schema: {
      tags: ['registries'],
      description: 'Create a new registry',
      body: {
        type: 'object',
        required: ['ownerDid', 'type', 'name'],
        properties: {
          ownerDid: { type: 'string' },
          type: { type: 'string', enum: ['issuer', 'key', 'schema', 'content', 'plugin', 'app', 'engine', 'api', 'rights'] },
          name: { type: 'string' },
          governanceFrameworkId: { type: 'string' },
          metadata: { type: 'object' }
        }
      }
    }
  }, async (req) => {
    const body = req.body as {
      ownerDid: string;
      type: RegistryType;
      name: string;
      governanceFrameworkId?: string;
      metadata?: Record<string, unknown>;
    };

    const registry = await registryService.createRegistry(body);
    return registry;
  });

  /**
   * Update registry
   */
  fastify.put('/api/v1/registries/:id', {
    schema: {
      tags: ['registries'],
      description: 'Update a registry (requires ownerDid query param)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        required: ['ownerDid'],
        properties: {
          ownerDid: { type: 'string' }
        }
      },
      body: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          governanceFrameworkId: { type: 'string' },
          metadata: { type: 'object' },
          status: { type: 'string', enum: ['active', 'revoked', 'archived'] }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { ownerDid } = req.query as { ownerDid: string };
    const updates = req.body as Partial<{
      name: string;
      governanceFrameworkId: string;
      metadata: Record<string, unknown>;
      status: RegistryStatus;
    }>;

    const registry = await registryService.updateRegistry(ownerDid, id, updates);

    if (!registry) {
      return reply.code(404).send({ error: 'Registry not found' });
    }

    return registry;
  });

  /**
   * Delete registry
   */
  fastify.delete('/api/v1/registries/:id', {
    schema: {
      tags: ['registries'],
      description: 'Delete a registry (requires ownerDid query param)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        required: ['ownerDid'],
        properties: {
          ownerDid: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { ownerDid } = req.query as { ownerDid: string };
    const deleted = await registryService.deleteRegistry(ownerDid, id);

    if (!deleted) {
      return reply.code(404).send({ error: 'Registry not found' });
    }

    return { success: true };
  });

  /**
   * List entries in a registry
   */
  fastify.get('/api/v1/registries/:id/entries', {
    schema: {
      tags: ['registries'],
      description: 'List entries in a registry (requires ownerDid query param)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        required: ['ownerDid'],
        properties: {
          ownerDid: { type: 'string' },
          status: { type: 'string', enum: ['active', 'revoked', 'pending'] }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { ownerDid, status } = req.query as { ownerDid: string; status?: EntryStatus };

    const entries = await registryService.getEntries(ownerDid, id, status);
    return { entries };
  });

  /**
   * Get specific entry
   */
  fastify.get('/api/v1/registries/:id/entries/:subjectDid', {
    schema: {
      tags: ['registries'],
      description: 'Get specific entry by subject DID (requires ownerDid query param)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          subjectDid: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        required: ['ownerDid'],
        properties: {
          ownerDid: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id, subjectDid } = req.params as { id: string; subjectDid: string };
    const { ownerDid } = req.query as { ownerDid: string };
    const entry = await registryService.getEntry(ownerDid, id, subjectDid);

    if (!entry) {
      return reply.code(404).send({ error: 'Entry not found' });
    }

    return entry;
  });

  /**
   * Add entry to registry
   */
  fastify.post('/api/v1/registries/:id/entries', {
    schema: {
      tags: ['registries'],
      description: 'Add an entry to a registry (requires ownerDid query param)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        required: ['ownerDid'],
        properties: {
          ownerDid: { type: 'string' }
        }
      },
      body: {
        type: 'object',
        required: ['subjectDid'],
        properties: {
          subjectDid: { type: 'string' },
          metadata: { type: 'object' },
          addedByDid: { type: 'string' },
          status: { type: 'string', enum: ['active', 'revoked', 'pending'] }
        }
      }
    }
  }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { ownerDid } = req.query as { ownerDid: string };
    const body = req.body as {
      subjectDid: string;
      metadata?: Record<string, unknown>;
      addedByDid?: string;
      status?: EntryStatus;
    };

    const entry = await registryService.addEntryToRegistry(ownerDid, id, body);

    return entry;
  });

  /**
   * Revoke entry
   */
  fastify.delete('/api/v1/registries/:id/entries/:subjectDid', {
    schema: {
      tags: ['registries'],
      description: 'Revoke an entry in a registry (requires ownerDid query param)',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          subjectDid: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        required: ['ownerDid'],
        properties: {
          ownerDid: { type: 'string' }
        }
      }
    }
  }, async (req, reply) => {
    const { id, subjectDid } = req.params as { id: string; subjectDid: string };
    const { ownerDid } = req.query as { ownerDid: string };
    const revoked = await registryService.revokeEntry(ownerDid, id, subjectDid);

    if (!revoked) {
      return reply.code(404).send({ error: 'Entry not found' });
    }

    return { success: true };
  });

  /**
   * Get registries owned by a DID
   */
  fastify.get('/api/v1/registries/by-owner/:did', {
    schema: {
      tags: ['registries'],
      description: 'Get all registries owned by a specific DID',
      params: {
        type: 'object',
        properties: {
          did: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['issuer', 'key', 'schema', 'content', 'plugin', 'app', 'engine', 'api', 'rights'] }
        }
      }
    }
  }, async (req) => {
    const { did } = req.params as { did: string };
    const { type } = req.query as { type?: RegistryType };

    const registries = await registryService.getRegistriesByOwner(did, type);
    return { registries };
  });
}

