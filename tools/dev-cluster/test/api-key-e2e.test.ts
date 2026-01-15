import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { DockerUtils } from '../src/lib/docker-utils.js';
import { VaultClient } from '../src/lib/vault-client.js';
import { ApiKeyTestHelpers } from './test-utils.js';
import {
  verifyServicesRunning,
  getTestIssuerDid,
  getApiKeyFromVault,
  getCustomerIdFromVault,
  waitForStudioNodeReady,
  waitForStudioReady,
  verifyStudioDatabaseTables,
  restartStudioNode,
} from './utils/service-helpers.js';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd());

/**
 * Real E2E API Key Tests
 * Tests that use actual dev-cluster services to verify API key authentication
 * 
 * Prerequisites:
 * - Dev-cluster services must be running (docker compose up -d)
 * - ove init should have completed successfully
 * - Services: studio, studio-node, postgres, vault
 */
const describeE2E = process.env.RUN_DEV_CLUSTER_E2E === 'true' ? describe : describe.skip;

describeE2E('API Key Runtime E2E Tests (Real Services)', () => {
  let docker: DockerUtils;
  let vault: VaultClient;
  let servicesHealthy: boolean = false;
  let dbName: string | null = null;

  beforeAll(async () => {
    docker = new DockerUtils(COMPOSE_DIR);
    vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
    });

    // Verify all services are running
    console.log('\n🔍 Checking service health...');
    const health = await verifyServicesRunning(docker, vault);
    servicesHealthy = health.allHealthy;

    if (!servicesHealthy) {
      console.log('⚠️  Services not all healthy:');
      console.log(`   Studio: ${health.studio ? '✅' : '❌'}`);
      console.log(`   Studio-Node: ${health.studioNode ? '✅' : '❌'}`);
      console.log(`   PostgreSQL: ${health.postgres ? '✅' : '❌'}`);
      console.log(`   Vault: ${health.vault ? '✅' : '❌'}`);
      console.log('\n💡 Start services with: docker compose up -d');
      console.log('💡 Run ove init to provision: npm run reset-and-provision\n');
    } else {
      console.log('✅ All services healthy\n');
    }

    // Detect database name
    const apiKeyManager = new (await import('../src/lib/create-api-key.js')).ApiKeyManager(docker, vault);
    dbName = await (apiKeyManager as any).detectDatabaseName();
  });

  // Note: Tests will check servicesHealthy and throw descriptive errors if services aren't ready

  it('should verify service health and prerequisites', async () => {
    // Verify Studio database tables exist
    if (!dbName) {
      throw new Error('Studio database not detected');
    }
    const hasTables = await verifyStudioDatabaseTables(docker, dbName);
    expect(hasTables).toBe(true);

    // Verify test issuer DID exists
    const testDid = await getTestIssuerDid(vault);
    if (!testDid) {
      console.log('⚠️  TEST_ISSUER_DID not found in Vault - some tests may be skipped');
    }

    // Verify API key exists in Vault
    const apiKey = await getApiKeyFromVault(vault);
    expect(apiKey).toBeTruthy();
    expect(apiKey!.length).toBeGreaterThan(0);
  }, 30000);

  it('should successfully issue credential via real DIDComm flow', async () => {
    if (!servicesHealthy) {
      throw new Error('Services not healthy - see beforeAll logs for details');
    }
    if (!dbName) {
      throw new Error('Studio database not detected');
    }

    // Get API key from Vault (what server-cloud does)
    const apiKey = await getApiKeyFromVault(vault);
    if (!apiKey) {
      throw new Error('SYSTEM_ADMIN_API_KEY not found in Vault');
    }

    // Get test issuer DID from Vault
    const issuerDid = await getTestIssuerDid(vault);
    if (!issuerDid) {
      throw new Error('TEST_ISSUER_DID not found in Vault - required for credential issuance');
    }

    // Get customer ID from Vault
    const customerId = await getCustomerIdFromVault(vault);

    // Create real CheqdStudioClient pointing to real studio-node
    const studioClientPath = join(process.cwd(), '../../packages/ove-studio-client/dist/index.js');
    const { CheqdStudioClient } = await import(studioClientPath);
    const client = new CheqdStudioClient({
      baseUrl: 'http://localhost:3004', // Real studio-node
      apiKey,
      customerId: customerId || undefined,
    });

    // Issue credential via real DIDComm flow
    // This is the exact flow that's failing in production
    const result = await client.issueCredential({
      issuerDid,
      subjectDid: 'did:test:subject',
      attributes: {
        id: 'did:test:subject',
        test: true,
        timestamp: Date.now(),
      },
      context: ['https://www.w3.org/2018/credentials/v1'],
      types: ['VerifiableCredential', 'TestCredential'],
      customerId: customerId || undefined,
    });

    // Verify credential was issued successfully
    expect(result).toBeTruthy();
    expect((result as any).credential || (result as any)).toBeDefined();
  }, 60000);

  it('should verify API key consistency after ove init', async () => {
    if (!servicesHealthy) {
      throw new Error('Services not healthy - see beforeAll logs for details');
    }
    if (!dbName) {
      throw new Error('Studio database not detected');
    }

    // Get current API key from Vault
    const vaultKey = await getApiKeyFromVault(vault);
    if (!vaultKey) {
      throw new Error('SYSTEM_ADMIN_API_KEY not found in Vault');
    }

    // Compute fingerprint
    const fingerprint = ApiKeyTestHelpers.computeFingerprint(vaultKey);

    // Verify fingerprint exists in database
    const dbKeys = await ApiKeyTestHelpers.getApiKeysFromDatabase(docker, dbName);
    const matchingKey = dbKeys.find(key => key.fingerprint === fingerprint);
    expect(matchingKey).toBeDefined();
    expect(matchingKey!.fingerprint).toBe(fingerprint);

    // Verify only one API key exists (cleanup worked)
    const keyCount = await ApiKeyTestHelpers.countApiKeys(docker, dbName);
    expect(keyCount).toBe(1);

    // Test that this key works with real Studio
    const studioClientPath = join(process.cwd(), '../../packages/ove-studio-client/dist/index.js');
    const { CheqdStudioClient } = await import(studioClientPath);
    const customerId = await getCustomerIdFromVault(vault);
    const client = new CheqdStudioClient({
      baseUrl: 'http://localhost:3004',
      apiKey: vaultKey,
      customerId: customerId || undefined,
    });

    const issuerDid = await getTestIssuerDid(vault);
    if (issuerDid) {
      const result = await client.issueCredential({
        issuerDid,
        subjectDid: 'did:test:subject',
        attributes: { id: 'did:test:subject', test: true },
        context: ['https://www.w3.org/2018/credentials/v1'],
        types: ['VerifiableCredential'],
        customerId: customerId || undefined,
      });
      expect(result).toBeTruthy();
    }
  }, 60000);

  it('should reject wrong API key with 401 error', async () => {
    if (!servicesHealthy) {
      throw new Error('Services not healthy - see beforeAll logs for details');
    }
    // Use a wrong/fake API key
    const wrongKey = 'wrong_api_key_that_does_not_exist_12345';

    // Create client with wrong key
    const studioClientPath = join(process.cwd(), '../../packages/ove-studio-client/dist/index.js');
    const { CheqdStudioClient } = await import(studioClientPath);
    const customerId = await getCustomerIdFromVault(vault);
    const client = new CheqdStudioClient({
      baseUrl: 'http://localhost:3004', // Real studio-node
      apiKey: wrongKey,
      customerId: customerId || undefined,
    });

    const issuerDid = await getTestIssuerDid(vault);
    if (!issuerDid) {
      throw new Error('TEST_ISSUER_DID not found in Vault');
    }

    // Attempt credential issuance - should fail with 401
    await expect(
      client.issueCredential({
        issuerDid,
        subjectDid: 'did:test:subject',
        attributes: { id: 'did:test:subject', test: true },
        context: ['https://www.w3.org/2018/credentials/v1'],
        types: ['VerifiableCredential'],
        customerId: customerId || undefined,
      })
    ).rejects.toThrow(/401|Invalid API key|Unauthorized/);
  }, 60000);

  it('should maintain API key consistency after service restart', async () => {
    if (!servicesHealthy) {
      throw new Error('Services not healthy - see beforeAll logs for details');
    }
    if (!dbName) {
      throw new Error('Studio database not detected');
    }

    // Get current API key from Vault
    const apiKeyBefore = await getApiKeyFromVault(vault);
    if (!apiKeyBefore) {
      throw new Error('SYSTEM_ADMIN_API_KEY not found in Vault');
    }

    // Verify key works before restart
    const studioClientPath = join(process.cwd(), '../../packages/ove-studio-client/dist/index.js');
    const { CheqdStudioClient } = await import(studioClientPath);
    const customerId = await getCustomerIdFromVault(vault);
    const client = new CheqdStudioClient({
      baseUrl: 'http://localhost:3004',
      apiKey: apiKeyBefore,
      customerId: customerId || undefined,
    });

    const issuerDid = await getTestIssuerDid(vault);
    if (!issuerDid) {
      console.log('⚠️  TEST_ISSUER_DID not found - skipping credential issuance test');
      return;
    }

    // Test credential issuance before restart
    const resultBefore = await client.issueCredential({
      issuerDid,
      subjectDid: 'did:test:subject',
      attributes: { id: 'did:test:subject', test: true },
      context: ['https://www.w3.org/2018/credentials/v1'],
      types: ['VerifiableCredential'],
      customerId: customerId || undefined,
    });
    expect(resultBefore).toBeTruthy();

    // Restart studio-node
    console.log('\n🔄 Restarting studio-node...');
    await restartStudioNode(docker, COMPOSE_DIR);
    console.log('✅ studio-node restarted\n');

    // Verify same key still works after restart
    const apiKeyAfter = await getApiKeyFromVault(vault);
    expect(apiKeyAfter).toBe(apiKeyBefore); // Key should be the same

    const clientAfter = new CheqdStudioClient({
      baseUrl: 'http://localhost:3004',
      apiKey: apiKeyAfter!,
      customerId: customerId || undefined,
    });

    // Test credential issuance after restart
    const resultAfter = await clientAfter.issueCredential({
      issuerDid,
      subjectDid: 'did:test:subject',
      attributes: { id: 'did:test:subject', test: true },
      context: ['https://www.w3.org/2018/credentials/v1'],
      types: ['VerifiableCredential'],
      customerId: customerId || undefined,
    });
    expect(resultAfter).toBeTruthy();
  }, 120000);
});
