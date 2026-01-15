// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerSchemaRoutes } from '../schemas.js';
import { SchemaRegistry } from '@ove/schemas';

describe('Schema Routes', () => {
  let app: FastifyInstance;
  let mockSchemaRegistry: Partial<SchemaRegistry>;

  beforeEach(async () => {
    app = Fastify();
    
    await app.register((await import('@fastify/swagger')).default, {
      openapi: {
        info: {
          title: 'Test API',
          version: '1.0.0',
        },
      },
    });

    mockSchemaRegistry = {
      listSchemas: vi.fn(),
      getSchema: vi.fn(),
      getSchemasForFramework: vi.fn(),
      validateCredential: vi.fn(),
      getOCABundle: vi.fn(),
    };
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('GET /schemas', () => {
    it('should list all schemas', async () => {
      const mockSchemas = [
        { id: 'schema-1', name: 'Test Schema' },
        { id: 'schema-2', name: 'Another Schema' },
      ];
      vi.mocked(mockSchemaRegistry.listSchemas).mockResolvedValueOnce(mockSchemas as never);

      await registerSchemaRoutes(app, mockSchemaRegistry as SchemaRegistry);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/schemas',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('schemas');
      expect(body.schemas).toHaveLength(2);
    });
  });

  describe('GET /schemas/:id', () => {
    it('should return 404 when schema not found', async () => {
      vi.mocked(mockSchemaRegistry.getSchema).mockResolvedValueOnce(null);

      await registerSchemaRoutes(app, mockSchemaRegistry as SchemaRegistry);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/schemas/non-existent',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Schema not found');
    });

    it('should return schema when found', async () => {
      const mockSchema = { id: 'schema-1', name: 'Test Schema' };
      vi.mocked(mockSchemaRegistry.getSchema).mockResolvedValueOnce(mockSchema as never);

      await registerSchemaRoutes(app, mockSchemaRegistry as SchemaRegistry);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/schemas/schema-1',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('id', 'schema-1');
    });
  });

  describe('GET /schemas/framework/:fwId', () => {
    it('should return schemas for framework', async () => {
      const mockSchemas = [{ id: 'schema-1' }];
      vi.mocked(mockSchemaRegistry.getSchemasForFramework).mockResolvedValueOnce(mockSchemas as never);

      await registerSchemaRoutes(app, mockSchemaRegistry as SchemaRegistry);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/schemas/framework/fw-1',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('schemas');
    });
  });

  describe('POST /schemas/validate', () => {
    it('should validate credential', async () => {
      const mockResult = { valid: true, errors: [] };
      vi.mocked(mockSchemaRegistry.validateCredential).mockResolvedValueOnce(mockResult as never);

      await registerSchemaRoutes(app, mockSchemaRegistry as SchemaRegistry);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/schemas/validate',
        payload: {
          credential: { type: ['VerifiableCredential'] },
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('valid', true);
    });
  });
});





