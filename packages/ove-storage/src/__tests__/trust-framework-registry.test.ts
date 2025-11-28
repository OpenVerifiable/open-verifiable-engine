import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { TrustFrameworkRegistry, type TrustFramework } from '../services/trust-framework-registry.js';
import type { VerifiableCredential } from '@veramo/core';
import { createTestDatabase, cleanupTestDatabase, type Pool } from './test-utils.js';
import { PostgresAdapter } from '../adapters/postgres.js';
import { TenantService } from '../services/tenant-service.js';

describe('TrustFrameworkRegistry', () => {
  let pool: Pool | undefined;
  let registry: TrustFrameworkRegistry | undefined;
  let adapter: PostgresAdapter | undefined;
  let tenantService: TenantService | undefined;

  beforeAll(async () => {
    try {
      pool = await createTestDatabase();
      adapter = new PostgresAdapter(process.env.TEST_DB_URL || process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/ove_test');
      await adapter.init();
      registry = new TrustFrameworkRegistry(pool);
      tenantService = new TenantService(pool);
    } catch (error) {
      console.warn('Postgres not available, skipping TrustFrameworkRegistry tests:', error);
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
      await pool.query('TRUNCATE TABLE trust_frameworks CASCADE');
      await pool.query('TRUNCATE TABLE tenants CASCADE');
    }
  });

  describe('registerFramework', () => {
    it('should register a new trust framework in real database', async () => {
      if (!registry) {
        return;
      }

      const framework = await registry.registerFramework({
        id: 'patreon-creator-trust',
        name: 'Patreon Creator Trust',
        description: 'Trust framework for Patreon creators',
        issuerDid: 'did:web:patreon.com',
        credentialTypes: ['PoUCredential', 'CustodyCredential'],
        policyRules: {
          requiredCredentials: ['PoUCredential'],
          trustScoreThreshold: 50,
          allowedIssuers: ['did:web:patreon.com'],
        },
        metadata: { version: '1.0' },
      });

      expect(framework.id).toBe('patreon-creator-trust');
      expect(framework.credentialTypes).toEqual(['PoUCredential', 'CustodyCredential']);
    });
  });

  describe('getFramework', () => {
    it('should retrieve a framework by ID from real database', async () => {
      if (!registry) {
        return;
      }

      await registry.registerFramework({
        id: 'patreon-creator-trust',
        name: 'Patreon Creator Trust',
        issuerDid: 'did:web:patreon.com',
        credentialTypes: ['PoUCredential'],
        policyRules: {},
      });

      const result = await registry.getFramework('patreon-creator-trust');
      expect(result?.id).toBe('patreon-creator-trust');
    });
  });

  describe('getFrameworkForTenant', () => {
    it('should get framework for tenant from real database', async () => {
      if (!registry || !tenantService) {
        return;
      }

      await registry.registerFramework({
        id: 'patreon-creator-trust',
        name: 'Patreon Creator Trust',
        issuerDid: 'did:web:patreon.com',
        credentialTypes: ['PoUCredential'],
        policyRules: {},
      });

      await tenantService.createTenant('patreon', 'Patreon', 'did:web:patreon.com', 'patreon-creator-trust');
      const result = await registry.getFrameworkForTenant('patreon');

      expect(result?.id).toBe('patreon-creator-trust');
    });
  });

  describe('validateAgainstFramework', () => {
    it('should validate credentials against framework with real database', async () => {
      if (!registry || !tenantService) {
        return;
      }

      await registry.registerFramework({
        id: 'patreon-creator-trust',
        name: 'Patreon Creator Trust',
        issuerDid: 'did:web:patreon.com',
        credentialTypes: ['PoUCredential'],
        policyRules: {
          requiredCredentials: ['PoUCredential'],
          allowedIssuers: ['did:web:patreon.com'],
        },
      });

      await tenantService.createTenant('patreon', 'Patreon', 'did:web:patreon.com', 'patreon-creator-trust');

      const credentials: VerifiableCredential[] = [
        {
          '@context': ['https://www.w3.org/2018/credentials/v1'],
          type: ['VerifiableCredential', 'PoUCredential'],
          issuer: 'did:web:patreon.com',
          credentialSubject: { id: 'did:example:user' },
        } as VerifiableCredential,
      ];

      const result = await registry.validateAgainstFramework('patreon', credentials);
      expect(result.valid).toBe(true);
    });

    it('should fail validation when required credentials are missing', async () => {
      if (!registry || !tenantService) {
        return;
      }

      await registry.registerFramework({
        id: 'patreon-creator-trust',
        name: 'Patreon Creator Trust',
        issuerDid: 'did:web:patreon.com',
        credentialTypes: [],
        policyRules: {
          requiredCredentials: ['PoUCredential', 'CustodyCredential'],
        },
      });

      await tenantService.createTenant('patreon', 'Patreon', 'did:web:patreon.com', 'patreon-creator-trust');

      const credentials: VerifiableCredential[] = [
        {
          '@context': ['https://www.w3.org/2018/credentials/v1'],
          type: ['VerifiableCredential', 'PoUCredential'],
          issuer: 'did:web:patreon.com',
          credentialSubject: { id: 'did:example:user' },
        } as VerifiableCredential,
      ];

      const result = await registry.validateAgainstFramework('patreon', credentials);
      expect(result.valid).toBe(false);
      expect(result.missingCredentials).toContain('CustodyCredential');
    });
  });
});
