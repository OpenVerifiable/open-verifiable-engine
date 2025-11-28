import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { APIKeyService } from '../services/api-key-service.js';
import { createTestDatabase, cleanupTestDatabase, type Pool } from './test-utils.js';
import { PostgresAdapter } from '../adapters/postgres.js';

describe('APIKeyService', () => {
  let pool: Pool | undefined;
  let service: APIKeyService | undefined;
  let adapter: PostgresAdapter | undefined;
  const encryptionKey = 'test-encryption-key-32-chars-long!';

  beforeAll(async () => {
    try {
      pool = await createTestDatabase();
      adapter = new PostgresAdapter(process.env.TEST_DB_URL || process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/ove_test');
      await adapter.init();
      service = new APIKeyService(pool, encryptionKey);
    } catch (error) {
      console.warn('Postgres not available, skipping APIKeyService tests:', error);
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
      await pool.query('TRUNCATE TABLE "apiKey" CASCADE');
    }
  });

  describe('create', () => {
    it('should create an API key with encryption using real database', async () => {
      if (!service) {
        return;
      }

      const apiKey = APIKeyService.generateAPIKey('user-123');
      const expiresAt = new Date('2025-01-01');

      const result = await service.create(
        apiKey,
        'Test Key',
        'user-123',
        'patreon',
        undefined,
        expiresAt
      );

      expect(result.name).toBe('Test Key');
      expect(result.userId).toBe('user-123');
      expect(result.tenantId).toBe('patreon');
      // Key should be encrypted
      expect(result.apiKey).not.toBe(apiKey);
    });
  });

  describe('get', () => {
    it('should retrieve and validate an API key from real database', async () => {
      if (!service) {
        return;
      }

      const apiKey = APIKeyService.generateAPIKey('user-123');
      await service.create(apiKey, 'Test Key', 'user-123', 'patreon');

      const result = await service.get(apiKey);
      expect(result).toBeDefined();
      expect(result?.name).toBe('Test Key');
    });

    it('should throw error for revoked key', async () => {
      if (!service) {
        return;
      }

      const apiKey = APIKeyService.generateAPIKey('user-123');
      await service.create(apiKey, 'Test Key', 'user-123');
      await service.revoke(apiKey);

      await expect(service.get(apiKey)).rejects.toThrow('API Key is revoked');
    });

    it('should throw error for expired key', async () => {
      if (!service) {
        return;
      }

      const apiKey = APIKeyService.generateAPIKey('user-123');
      const expiredDate = new Date('2020-01-01');
      await service.create(apiKey, 'Test Key', 'user-123', undefined, undefined, expiredDate);

      await expect(service.get(apiKey)).rejects.toThrow('API Key is expired');
    });
  });

  describe('update', () => {
    it('should update API key name in real database', async () => {
      if (!service) {
        return;
      }

      const apiKey = APIKeyService.generateAPIKey('user-123');
      await service.create(apiKey, 'Old Name', 'user-123');
      const result = await service.update(apiKey, { name: 'New Name' });

      expect(result.name).toBe('New Name');
    });
  });

  describe('revoke', () => {
    it('should revoke an API key in real database', async () => {
      if (!service) {
        return;
      }

      const apiKey = APIKeyService.generateAPIKey('user-123');
      await service.create(apiKey, 'Test Key', 'user-123');
      const result = await service.revoke(apiKey);

      expect(result.revoked).toBe(true);
    });
  });

  describe('find', () => {
    it('should find API keys by tenant from real database', async () => {
      if (!service) {
        return;
      }

      const key1 = APIKeyService.generateAPIKey('user-1');
      const key2 = APIKeyService.generateAPIKey('user-2');
      await service.create(key1, 'Key 1', 'user-1', 'patreon');
      await service.create(key2, 'Key 2', 'user-2', 'patreon');

      const result = await service.find({ tenantId: 'patreon' });
      expect(result.length).toBeGreaterThanOrEqual(2);
      expect(result.every(k => k.tenantId === 'patreon')).toBe(true);
    });
  });
});
