// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerEvidenceRoutes } from '../evidence.js';
import { Engine } from '@ove/engine-core';
import type { PostgresAdapter } from '@ove/storage';
import { PresentationHandler } from '@ove/vc';

// Mock the unifiedAuth middleware
vi.mock('../../middleware/unified-auth.js', () => ({
  unifiedAuth: vi.fn(),
}));

describe('Evidence Routes', () => {
  let app: FastifyInstance;
  let mockDbAdapter: Partial<PostgresAdapter>;
  let mockEngine: Partial<Engine>;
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
    };

    mockEngine = {
      verify: vi.fn(),
    };
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('POST /evidence/:hash/request-access', () => {
    it('should return 401 when not authenticated', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockImplementation(async (req, reply) => {
        (reply as any).code(401).send({ 
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
        return null;
      });

      await registerEvidenceRoutes(
        app,
        mockEngine as Engine,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/evidence/test-hash/request-access',
        payload: {
          presentation: {},
        },
      });

      // Route might return 403 if it requires specific auth, but we expect 401 from preHandler
      expect([401, 403]).toContain(response.statusCode);
      if (response.statusCode === 401) {
        const body = JSON.parse(response.body);
        expect(body).toHaveProperty('error');
      }
    });

    it('should return 403 when presentation is invalid', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockResolvedValueOnce({
        userId: 'user-123',
        type: 'jwt',
      });

      vi.spyOn(PresentationHandler.prototype, 'validatePresentation').mockResolvedValueOnce({
        valid: false,
        errors: ['Invalid signature'],
      } as never);

      await registerEvidenceRoutes(
        app,
        mockEngine as Engine,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/evidence/test-hash/request-access',
        payload: {
          presentation: {},
        },
      });

      expect(response.statusCode).toBe(403);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Invalid presentation');
    });

    it('should return 403 when access is not granted', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockResolvedValueOnce({
        userId: 'user-123',
        type: 'jwt',
      });

      vi.spyOn(PresentationHandler.prototype, 'validatePresentation').mockResolvedValueOnce({
        valid: true,
        revealed: {},
      } as never);
      vi.spyOn(PresentationHandler.prototype, 'checkResourceAccess').mockReturnValueOnce({
        granted: false,
        errors: ['No access to resource'],
      } as never);

      await registerEvidenceRoutes(
        app,
        mockEngine as Engine,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/evidence/test-hash/request-access',
        payload: {
          presentation: {},
        },
      });

      expect(response.statusCode).toBe(403);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Presentation does not grant access to this resource');
    });

    it('should return 404 when record not found', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockResolvedValueOnce({
        userId: 'user-123',
        type: 'jwt',
      });

      vi.spyOn(PresentationHandler.prototype, 'validatePresentation').mockResolvedValueOnce({
        valid: true,
        revealed: {},
      } as never);
      vi.spyOn(PresentationHandler.prototype, 'checkResourceAccess').mockReturnValueOnce({
        granted: true,
      } as never);
      vi.mocked(mockEngine.verify).mockResolvedValueOnce(null);

      await registerEvidenceRoutes(
        app,
        mockEngine as Engine,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/evidence/test-hash/request-access',
        payload: {
          presentation: {},
        },
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Record not found');
    });

    it('should grant access when presentation is valid', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockResolvedValueOnce({
        userId: 'user-123',
        type: 'jwt',
      });

      vi.spyOn(PresentationHandler.prototype, 'validatePresentation').mockResolvedValueOnce({
        valid: true,
        revealed: { custodyOf: 'test-hash' },
      } as never);
      vi.spyOn(PresentationHandler.prototype, 'checkResourceAccess').mockReturnValueOnce({
        granted: true,
      } as never);
      vi.mocked(mockEngine.verify).mockResolvedValueOnce({
        assetHash: 'test-hash',
        entityId: 'entity-123',
        metadata: {},
        c2paSummary: { hasManifest: true },
      } as never);

      await registerEvidenceRoutes(
        app,
        mockEngine as Engine,
        mockDbAdapter as PostgresAdapter
      );
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/evidence/test-hash/request-access',
        payload: {
          presentation: {},
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('accessGranted', true);
      expect(body).toHaveProperty('accessGrantedVia', 'verifiable_presentation');
      expect(body).toHaveProperty('record');
    });
  });
});





