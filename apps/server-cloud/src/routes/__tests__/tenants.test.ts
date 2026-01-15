// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerTenantRoutes } from '../tenants.js';
import type { PostgresAdapter } from '@ove/storage';

// Mock the unifiedAuth middleware
vi.mock('../../middleware/unified-auth.js', () => ({
  unifiedAuth: vi.fn(),
}));

describe('Tenant Routes', () => {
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
      getTenantService: vi.fn().mockReturnValue({
        createTenant: vi.fn(),
        getTenant: vi.fn(),
        listTenants: vi.fn(),
        updateTenant: vi.fn(),
      }),
    };

    process.env.LOGTO_ISSUER = 'http://localhost:3001';
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    delete process.env.LOGTO_ISSUER;
  });

  describe('POST /tenants', () => {
    it('should return 403 when not authenticated', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockResolvedValueOnce(null);

      await registerTenantRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/tenants',
        payload: {
          id: 'test-tenant',
          name: 'Test Tenant',
          namespaceDid: 'did:test:tenant',
        },
      });

      expect(response.statusCode).toBe(403);
    });

    it('should create tenant successfully', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockResolvedValueOnce({
        userId: 'user-123',
        type: 'jwt',
      });

      const tenantService = mockDbAdapter.getTenantService!();
      const mockTenant = {
        id: 'test-tenant',
        name: 'Test Tenant',
        namespaceDid: 'did:test:tenant',
      };
      vi.mocked(tenantService.createTenant).mockResolvedValueOnce(mockTenant as never);

      await registerTenantRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/tenants',
        payload: {
          id: 'test-tenant',
          name: 'Test Tenant',
          namespaceDid: 'did:test:tenant',
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('id', 'test-tenant');
    });

    it('should return 409 when tenant already exists', async () => {
      const { unifiedAuth } = await import('../../middleware/unified-auth.js');
      vi.mocked(unifiedAuth).mockResolvedValueOnce({
        userId: 'user-123',
        type: 'jwt',
      });

      const tenantService = mockDbAdapter.getTenantService!();
      vi.mocked(tenantService.createTenant).mockRejectedValueOnce(new Error('unique constraint violation'));

      await registerTenantRoutes(app, mockDbAdapter as PostgresAdapter);
      await app.ready();

      const response = await app.inject({
        method: 'POST',
        url: '/tenants',
        payload: {
          id: 'test-tenant',
          name: 'Test Tenant',
          namespaceDid: 'did:test:tenant',
        },
      });

      expect(response.statusCode).toBe(409);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('code', 'TENANT_EXISTS');
    });
  });

  describe('GET /tenants/:id', () => {
    it('should return 404 when tenant not found', async () => {
      const tenantService = mockDbAdapter.getTenantService!();
      vi.mocked(tenantService.getTenant).mockResolvedValueOnce(null);

      await registerTenantRoutes(app, mockDbAdapter as PostgresAdapter);

      const response = await app.inject({
        method: 'GET',
        url: '/tenants/non-existent',
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return tenant when found', async () => {
      const tenantService = mockDbAdapter.getTenantService!();
      const mockTenant = {
        id: 'test-tenant',
        name: 'Test Tenant',
        namespaceDid: 'did:test:tenant',
      };
      vi.mocked(tenantService.getTenant).mockResolvedValueOnce(mockTenant as never);

      await registerTenantRoutes(app, mockDbAdapter as PostgresAdapter);

      const response = await app.inject({
        method: 'GET',
        url: '/tenants/test-tenant',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('id', 'test-tenant');
    });
  });
});





