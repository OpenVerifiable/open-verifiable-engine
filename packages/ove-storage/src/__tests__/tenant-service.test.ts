import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { TenantService, type Tenant } from '../services/tenant-service.js';
import { createTestDatabase, cleanupTestDatabase, type Pool } from './test-utils.js';
import { PostgresAdapter } from '../adapters/postgres.js';

describe('TenantService', () => {
  let pool: Pool | undefined;
  let service: TenantService | undefined;
  let adapter: PostgresAdapter | undefined;

  beforeAll(async () => {
    try {
      pool = await createTestDatabase();
      adapter = new PostgresAdapter(process.env.TEST_DB_URL || process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/ove_test');
      await adapter.init();
      service = new TenantService(pool);
    } catch (error) {
      console.warn('Postgres not available, skipping TenantService tests:', error);
    }
  });

  afterAll(async () => {
    if (pool) {
      await cleanupTestDatabase(pool);
      await adapter?.close();
      await pool.end();
    }
  });

  beforeEach(async () => {
    if (pool) {
      await pool.query('TRUNCATE TABLE tenants CASCADE');
    }
  });

  describe('createTenant', () => {
    it('should create a tenant with all fields using real database', async () => {
      if (!service) {
        return;
      }

      const result = await service.createTenant(
        'patreon',
        'Patreon',
        'did:web:patreon.com',
        'patreon-creator-trust',
        {
          ocaBundleId: 'bundle-123',
          branding: {
            logo: 'https://patreon.com/logo.png',
            primaryColor: '#FF0000',
            secondaryColor: '#00FF00',
          },
        }
      );

      expect(result.id).toBe('patreon');
      expect(result.name).toBe('Patreon');
      expect(result.namespaceDid).toBe('did:web:patreon.com');
      expect(result.trustFrameworkId).toBe('patreon-creator-trust');
      expect(result.metadata?.ocaBundleId).toBe('bundle-123');
    });

    it('should create a tenant without optional fields', async () => {
      if (!service) {
        return;
      }

      const result = await service.createTenant(
        'linkedin',
        'LinkedIn',
        'did:web:linkedin.com'
      );

      expect(result.id).toBe('linkedin');
      expect(result.trustFrameworkId).toBeUndefined();
      expect(result.metadata).toBeUndefined();
    });
  });

  describe('getTenant', () => {
    it('should retrieve a tenant by ID from real database', async () => {
      if (!service) {
        return;
      }

      await service.createTenant('patreon', 'Patreon', 'did:web:patreon.com');
      const result = await service.getTenant('patreon');

      expect(result).toBeDefined();
      expect(result?.id).toBe('patreon');
      expect(result?.name).toBe('Patreon');
    });

    it('should return null for non-existent tenant', async () => {
      if (!service) {
        return;
      }

      const result = await service.getTenant('nonexistent');
      expect(result).toBeNull();
    });
  });

  describe('getTenantByNamespace', () => {
    it('should retrieve a tenant by namespace DID', async () => {
      if (!service) {
        return;
      }

      await service.createTenant('patreon', 'Patreon', 'did:web:patreon.com');
      const result = await service.getTenantByNamespace('did:web:patreon.com');

      expect(result?.id).toBe('patreon');
    });
  });

  describe('updateTenant', () => {
    it('should update tenant name in real database', async () => {
      if (!service) {
        return;
      }

      await service.createTenant('patreon', 'Patreon', 'did:web:patreon.com');
      const result = await service.updateTenant('patreon', { name: 'Patreon Updated' });

      expect(result?.name).toBe('Patreon Updated');
    });

    it('should update tenant metadata with OCA bundle', async () => {
      if (!service) {
        return;
      }

      await service.createTenant('patreon', 'Patreon', 'did:web:patreon.com');
      const metadata = {
        ocaBundleId: 'bundle-456',
        branding: {
          logo: 'https://patreon.com/new-logo.png',
          primaryColor: '#0000FF',
        },
      };

      const result = await service.updateTenant('patreon', { metadata });
      expect(result?.metadata).toEqual(metadata);
    });
  });

  describe('listTenants', () => {
    it('should list all tenants from real database', async () => {
      if (!service) {
        return;
      }

      await service.createTenant('patreon', 'Patreon', 'did:web:patreon.com');
      await service.createTenant('linkedin', 'LinkedIn', 'did:web:linkedin.com');

      const result = await service.listTenants();
      expect(result.length).toBeGreaterThanOrEqual(2);
      expect(result.map(t => t.id)).toContain('patreon');
      expect(result.map(t => t.id)).toContain('linkedin');
    });
  });
});
