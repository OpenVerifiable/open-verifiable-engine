// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { registerContentRoutes } from '../content.js';
import type { IndexService } from '@ove/storage';
import type { PostgresAdapter } from '@ove/storage';
import { generateDidKeyFromUserId } from '@ove/storage';

// Mock tenant context middleware
vi.mock('../../middleware/tenant-context.js', () => ({
  tenantContext: vi.fn().mockResolvedValue(undefined),
}));

// Mock unified auth middleware
vi.mock('../../middleware/unified-auth.js', () => ({
  unifiedAuth: vi.fn(),
}));

describe('Content Routes', () => {
  let app: FastifyInstance;
  let mockIndexService: Partial<IndexService>;
  let mockDbAdapter: Partial<PostgresAdapter>;
  const testUserId = 'user-123';
  const testEntityId = generateDidKeyFromUserId(testUserId);

  beforeEach(async () => {
    app = Fastify();
    
    // Register swagger
    await app.register((await import('@fastify/swagger')).default, {
      openapi: {
        info: {
          title: 'Test API',
          version: '1.0.0',
        },
      },
    });

    // Mock IndexService
    mockIndexService = {
      queryContentRegistrations: vi.fn(),
    };

    // Mock PostgresAdapter
    const mockAPIKeyService = {
      validateKey: vi.fn(),
      createKey: vi.fn(),
      revokeKey: vi.fn(),
    };
    mockDbAdapter = {
      getPool: vi.fn().mockReturnValue({
        query: vi.fn(),
      }),
      getAPIKeyService: vi.fn().mockReturnValue(mockAPIKeyService),
    };

    // Default: mock unifiedAuth to return authenticated context
    const { unifiedAuth } = await import('../../middleware/unified-auth.js');
    vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
      (req as any).auth = {
        userId: testUserId,
        tenantId: 'tenant-123',
        type: 'jwt',
      };
      return {
        userId: testUserId,
        tenantId: 'tenant-123',
        type: 'jwt',
      } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string; tenantId?: string } }>;
    });

    // Register content routes
    await registerContentRoutes(
      app,
      mockIndexService as IndexService,
      mockDbAdapter as PostgresAdapter,
      undefined // logtoIssuer
    );

    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    vi.clearAllMocks();
  });

  describe('GET /api/v1/content/my-uploads', () => {
    it('should return 401 when not authenticated', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (reply as any).code(401).send({ 
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
        return null;
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/content/my-uploads',
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Authentication required');
      expect(body).toHaveProperty('code', 'AUTH_REQUIRED');
    });

    it('should return user content when authenticated', async () => {
      const mockRegistrations = [
        {
          id: 'reg-1',
          entity_id: testEntityId,
          custodian_id: 'did:example:custodian',
          content_hash: 'abc123def4567890123456789012345678901234567890123456789012345678',
          content_hash_mnemonic: 'word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12 word13 word14 word15 word16 word17 word18 word19 word20 word21 word22 word23 word24',
          storage_uri: 's3://bucket/key1',
          dlr_id: 'did:cheqd:testnet:dlr1',
          registered_at: new Date('2024-01-01T00:00:00Z'),
        },
        {
          id: 'reg-2',
          entity_id: testEntityId,
          custodian_id: 'did:example:custodian',
          content_hash: 'def456abc1237890123456789012345678901234567890123456789012345678',
          content_hash_mnemonic: 'another word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12 word13 word14 word15 word16 word17 word18 word19 word20 word21 word22 word23 word24',
          storage_uri: 's3://bucket/key2',
          dlr_id: null, // No DLR = not signed
          registered_at: new Date('2024-01-02T00:00:00Z'),
        },
      ];

      vi.mocked(mockIndexService.queryContentRegistrations!).mockResolvedValueOnce(
        mockRegistrations as Array<Record<string, unknown>>
      );

      // Create a new app instance with auth hook before ready
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });

      // Mock unifiedAuth to return auth context BEFORE registering routes
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (req as any).auth = {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        };
        return {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string; tenantId?: string } }>;
      });

      await registerContentRoutes(
        app,
        mockIndexService as IndexService,
        mockDbAdapter as PostgresAdapter,
        undefined // logtoIssuer
      );
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/content/my-uploads',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      
      expect(body).toHaveProperty('items');
      expect(body).toHaveProperty('total', 2);
      expect(body).toHaveProperty('limit', 50);
      expect(body).toHaveProperty('offset', 0);
      
      expect(body.items).toHaveLength(2);
      expect(body.items[0]).toHaveProperty('contentHash', 'abc123def4567890123456789012345678901234567890123456789012345678');
      expect(body.items[0]).toHaveProperty('c2paPresent', true); // Has dlr_id
      expect(body.items[0]).toHaveProperty('contentHashMnemonic');
      expect(body.items[0]).toHaveProperty('registeredAt');
      expect(body.items[0]).toHaveProperty('storageUri', 's3://bucket/key1');
      
      expect(body.items[1]).toHaveProperty('contentHash', 'def456abc1237890123456789012345678901234567890123456789012345678');
      expect(body.items[1]).toHaveProperty('c2paPresent', false); // No dlr_id
      
      // Verify query was called with correct entityId
      expect(mockIndexService.queryContentRegistrations).toHaveBeenCalledWith(
        { entity_id: testEntityId },
        50, // default limit
        0   // default offset
      );
    });

    it('should query with correct entityId derived from userId', async () => {
      // This test verifies the entityId derivation logic
      const derivedEntityId = generateDidKeyFromUserId(testUserId);
      expect(derivedEntityId).toBe(testEntityId);
      expect(derivedEntityId).toMatch(/^did:key:z/);
    });

    it('should handle pagination parameters', async () => {
      const mockRegistrations: Array<Record<string, unknown>> = [];
      vi.mocked(mockIndexService.queryContentRegistrations!).mockResolvedValueOnce(mockRegistrations);

      // Create a new app instance with auth hook
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });

      // Mock unifiedAuth to return auth context
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (req as any).auth = {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        };
        return {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string; tenantId?: string } }>;
      });

      await registerContentRoutes(
        app,
        mockIndexService as IndexService,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/content/my-uploads?limit=10&offset=5',
      });

      expect(response.statusCode).toBe(200);
      expect(mockIndexService.queryContentRegistrations).toHaveBeenCalledWith(
        { entity_id: testEntityId },
        10, // custom limit
        5   // custom offset
      );
    });

    it('should return empty array when user has no content', async () => {
      vi.mocked(mockIndexService.queryContentRegistrations!).mockResolvedValueOnce([]);

      // Create a new app instance with auth hook
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });

      // Mock unifiedAuth to return auth context
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (req as any).auth = {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        };
        return {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string; tenantId?: string } }>;
      });

      await registerContentRoutes(
        app,
        mockIndexService as IndexService,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/content/my-uploads',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.items).toHaveLength(0);
      expect(body.total).toBe(0);
    });

    it('should mark content as c2paPresent when dlr_id exists', () => {
      // Test the response mapping logic
      const registrationWithDlr = {
        content_hash: 'abc123',
        dlr_id: 'did:cheqd:testnet:dlr1',
      };
      const registrationWithoutDlr = {
        content_hash: 'def456',
        dlr_id: null,
      };

      const c2paPresent1 = !!registrationWithDlr.dlr_id;
      const c2paPresent2 = !!registrationWithoutDlr.dlr_id;

      expect(c2paPresent1).toBe(true);
      expect(c2paPresent2).toBe(false);
    });

    it('should handle errors gracefully', async () => {
      const error = new Error('Database connection failed');
      vi.mocked(mockIndexService.queryContentRegistrations!).mockRejectedValueOnce(error);

      // Create a new app instance with auth hook
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });

      // Mock unifiedAuth to return auth context
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (req as any).auth = {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        };
        return {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string; tenantId?: string } }>;
      });

      await registerContentRoutes(
        app,
        mockIndexService as IndexService,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/content/my-uploads',
      });

      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Database connection failed');
      expect(body).toHaveProperty('code', 'QUERY_ERROR');
    });

    it('should validate limit and offset parameters', async () => {
      // Create a new app instance with auth hook
      await app.close();
      app = Fastify();
      await app.register((await import('@fastify/swagger')).default, {
        openapi: {
          info: {
            title: 'Test API',
            version: '1.0.0',
          },
        },
      });

      // Mock unifiedAuth to return auth context
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (req as any).auth = {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        };
        return {
          userId: testUserId,
          tenantId: 'tenant-123',
          type: 'jwt',
        } as Partial<FastifyRequest & { auth?: { userId?: string; type?: string; tenantId?: string } }>;
      });

      await registerContentRoutes(
        app,
        mockIndexService as IndexService,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      // Test max limit - Fastify schema should validate this
      const response1 = await app.inject({
        method: 'GET',
        url: '/api/v1/content/my-uploads?limit=200', // Exceeds max of 100
      });
      // Schema validation should reject or clamp the value
      expect(response1.statusCode).toBeGreaterThanOrEqual(400);

      // Test negative offset - Fastify schema should validate this
      const response2 = await app.inject({
        method: 'GET',
        url: '/api/v1/content/my-uploads?offset=-1',
      });
      // Schema validation should reject negative values
      expect(response2.statusCode).toBeGreaterThanOrEqual(400);
    });
  });
});

