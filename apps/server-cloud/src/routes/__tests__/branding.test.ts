// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerBrandingRoutes } from '../branding.js';
import type { PostgresAdapter } from '@ove/storage';
import { OCAOverlayEngine } from '@ove/engine-core';

describe('Branding Routes', () => {
  let app: FastifyInstance;
  let mockDbAdapter: Partial<PostgresAdapter>;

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
      getTenantService: vi.fn().mockReturnValue({
        getTenant: vi.fn(),
      }),
      getPool: vi.fn().mockReturnValue({
        query: vi.fn(),
      }),
    };
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('GET /tenants/:id/branding', () => {
    it('should return 404 when tenant not found', async () => {
      const tenantService = mockDbAdapter.getTenantService!();
      vi.mocked(tenantService.getTenant).mockResolvedValueOnce(null);

      await registerBrandingRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/tenants/test-tenant/branding',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'Tenant not found');
    });

    it('should return tenant branding configuration', async () => {
      const tenantService = mockDbAdapter.getTenantService!();
      vi.mocked(tenantService.getTenant).mockResolvedValueOnce({
        id: 'test-tenant',
        name: 'Test Tenant',
        namespaceDid: 'did:test:tenant',
        metadata: {
          branding: { logo: 'logo.png' },
          ocaBundleId: 'bundle-123',
        },
      } as never);

      await registerBrandingRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/tenants/test-tenant/branding',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('tenantId', 'test-tenant');
      expect(body).toHaveProperty('branding');
      expect(body).toHaveProperty('ocaBundleId', 'bundle-123');
    });
  });

  describe('GET /tenants/:id/oca/:schemaId', () => {
    it('should return 404 when OCA bundle not found', async () => {
      vi.spyOn(OCAOverlayEngine.prototype, 'loadOverlayForTenant').mockResolvedValueOnce(null);

      await registerBrandingRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/tenants/test-tenant/oca/test-schema',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error', 'OCA bundle not found');
    });

    it('should return OCA bundle when found', async () => {
      const mockBundle = { overlays: [] };
      vi.spyOn(OCAOverlayEngine.prototype, 'loadOverlayForTenant').mockResolvedValueOnce(mockBundle as never);

      await registerBrandingRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'GET',
        url: '/tenants/test-tenant/oca/test-schema',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toEqual(mockBundle);
    });
  });

  describe('POST /tenants/:id/oca/:schemaId/apply', () => {
    it('should return 404 when OCA bundle not found', async () => {
      vi.spyOn(OCAOverlayEngine.prototype, 'loadOverlayForTenant').mockResolvedValueOnce(null);

      await registerBrandingRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/tenants/test-tenant/oca/test-schema/apply',
        payload: {
          baseSchema: {},
          context: { role: 'creator', locale: 'en' },
        },
      });

      expect(response.statusCode).toBe(404);
    });

    it('should apply overlays successfully', async () => {
      const mockBundle = { overlays: [] };
      const mockResult = { schema: {} };
      vi.spyOn(OCAOverlayEngine.prototype, 'loadOverlayForTenant').mockResolvedValueOnce(mockBundle as never);
      vi.spyOn(OCAOverlayEngine.prototype, 'applyOverlays').mockReturnValueOnce(mockResult as never);

      await registerBrandingRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/tenants/test-tenant/oca/test-schema/apply',
        payload: {
          baseSchema: {},
          context: { role: 'creator', locale: 'en' },
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toEqual(mockResult);
    });
  });
});





