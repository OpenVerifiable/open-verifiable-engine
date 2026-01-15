// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerTrustFrameworkRoutes } from '../trust-frameworks.js';
import type { PostgresAdapter } from '@ove/storage';

// Mock the unifiedAuth middleware
vi.mock('../../middleware/unified-auth.js', () => ({
  unifiedAuth: vi.fn(),
}));

describe('Trust Framework Routes', () => {
  let app: FastifyInstance;
  let mockDbAdapter: Partial<PostgresAdapter>;
  const encryptionKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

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

    mockDbAdapter = {
      getAPIKeyService: vi.fn().mockReturnValue({}),
      getTrustFrameworkRegistry: vi.fn().mockReturnValue({
        registerFramework: vi.fn(),
        getFramework: vi.fn(),
        listFrameworks: vi.fn(),
        getFrameworkForTenant: vi.fn(),
        validateCredentials: vi.fn(),
      }),
    };

    process.env.LOGTO_ISSUER = 'http://localhost:3001';

    // Reset auth mock
    const { unifiedAuth } = await import('../../middleware/unified-auth.js');
    vi.mocked(unifiedAuth).mockReset();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    delete process.env.LOGTO_ISSUER;
  });

  describe('POST /trust-frameworks', () => {
    it('should return 401 when not authenticated', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      // Mock unifiedAuth to send 401 and return null (not authenticated)
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (reply as any).code(401).send({ 
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
        return null;
      });
      await registerTrustFrameworkRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/trust-frameworks',
        payload: {
          id: 'fw-1',
          name: 'Test Framework',
          issuerDid: 'did:test:issuer',
          credentialTypes: ['TestCredential'],
        },
      });

      expect(response.statusCode).toBe(401);
    });

    it('should register framework successfully', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async () => ({
        userId: 'user-123',
        type: 'jwt',
      }));

      const registry = mockDbAdapter.getTrustFrameworkRegistry!();
      const mockFramework = {
        id: 'fw-1',
        name: 'Test Framework',
        issuerDid: 'did:test:issuer',
      };
      vi.mocked(registry.registerFramework).mockResolvedValueOnce(mockFramework as never);
      await registerTrustFrameworkRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/trust-frameworks',
        payload: {
          id: 'fw-1',
          name: 'Test Framework',
          issuerDid: 'did:test:issuer',
          credentialTypes: ['TestCredential'],
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('id', 'fw-1');
    });

    it('should return 409 when framework already exists', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async () => ({
        userId: 'user-123',
        type: 'jwt',
      }));

      const registry = mockDbAdapter.getTrustFrameworkRegistry!();
      vi.mocked(registry.registerFramework).mockRejectedValueOnce(new Error('unique constraint violation'));
      await registerTrustFrameworkRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/trust-frameworks',
        payload: {
          id: 'fw-1',
          name: 'Test Framework',
          issuerDid: 'did:test:issuer',
          credentialTypes: ['TestCredential'],
        },
      });

      expect(response.statusCode).toBe(409);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('code', 'FRAMEWORK_EXISTS');
    });
  });

  describe('GET /trust-frameworks/:id', () => {
    it('should return framework when found', async () => {
      const registry = mockDbAdapter.getTrustFrameworkRegistry!();
      const mockFramework = {
        id: 'fw-1',
        name: 'Test Framework',
      };
      vi.mocked(registry.getFramework).mockResolvedValueOnce(mockFramework as never);

      await registerTrustFrameworkRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/trust-frameworks/fw-1',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('id', 'fw-1');
    });
  });
});





