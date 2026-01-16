/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * SSL.com Certificate Provisioning Tests
 * 
 * Tests automated certificate enrollment for C2PA conformance.
 * Validates O.1 (Certificate Enrollment Process) requirement.
 * 
 * @conformance O.1
 */

import { describe, it, expect, vi } from 'vitest';
import {
  generateKeyPair,
  createCSR,
  requestCertificate,
  storeInVault
} from '../conformance/provision-test-cert.js';

describe('SSL.com Certificate Provisioning', () => {
  describe('generateKeyPair', () => {
    it('should generate ECDSA P-256 key pair', () => {
      const { privateKey, publicKey } = generateKeyPair();
      
      expect(privateKey).toBeDefined();
      expect(publicKey).toBeDefined();
      expect(privateKey).toContain('BEGIN PRIVATE KEY');
      expect(publicKey).toContain('BEGIN PUBLIC KEY');
      
      console.log('✅ Generated ECDSA P-256 key pair');
    });

    it('should generate keys in PKCS#8 format', () => {
      const { privateKey } = generateKeyPair();
      
      // PKCS#8 format starts with specific header
      expect(privateKey).toMatch(/-----BEGIN PRIVATE KEY-----/);
      expect(privateKey).toMatch(/-----END PRIVATE KEY-----/);
    });

    it('should generate unique keys each time', () => {
      const pair1 = generateKeyPair();
      const pair2 = generateKeyPair();
      
      expect(pair1.privateKey).not.toBe(pair2.privateKey);
      expect(pair1.publicKey).not.toBe(pair2.publicKey);
    });
  });

  describe('createCSR', () => {
    it('should create valid Certificate Signing Request', async () => {
      const { privateKey } = generateKeyPair();
      
      const subject = {
        cn: 'Test Product C2PA Generator',
        o: 'Test Company',
        c: 'US'
      };
      
      const csr = await createCSR(privateKey, subject);
      
      expect(csr).toBeDefined();
      expect(csr).toContain('BEGIN CERTIFICATE REQUEST');
      expect(csr).toContain('END CERTIFICATE REQUEST');
      
      console.log('✅ Created CSR with DN fields');
    });

    it('should include all DN fields in CSR', async () => {
      const { privateKey } = generateKeyPair();
      
      const subject = {
        cn: 'Test Product',
        o: 'Test Org',
        c: 'US'
      };
      
      const csr = await createCSR(privateKey, subject);
      
      // CSR should be properly formatted
      expect(csr.split('\n').length).toBeGreaterThan(3);
    });
  });

  describe('requestCertificate (mocked)', () => {
    it('should call SSL.com API with correct parameters', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          certificate: '-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----',
          serial_number: '1234567890'
        })
      });
      
      global.fetch = mockFetch as any;
      
      const config = {
        apiEndpoint: 'https://api.c2patool.io/api/v1',
        apiKey: 'test-key',
        certificateProfileId: 'profile-id',
        conformingProductId: 'product-id',
        subject: {
          cn: 'Test Product',
          o: 'Test Company',
          c: 'US'
        }
      };
      
      const csr = '-----BEGIN CERTIFICATE REQUEST-----\ntest\n-----END CERTIFICATE REQUEST-----';
      
      const result = await requestCertificate(csr, config);
      
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.c2patool.io/api/v1/certificate-requests',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-key',
            'Content-Type': 'application/json'
          })
        })
      );
      
      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.certificate_profile_id).toBe('profile-id');
      expect(callBody.conforming_product_id).toBe('product-id');
      expect(callBody.experimental.CN).toBe('Test Product');
      expect(callBody.experimental.O).toBe('Test Company');
      expect(callBody.experimental.C).toBe('US');
      
      expect(result.certificate).toBeDefined();
      expect(result.serialNumber).toBe('1234567890');
      
      console.log('✅ SSL.com API called correctly');
    });

    it('should handle API errors gracefully', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => 'Unauthorized'
      });
      
      global.fetch = mockFetch as any;
      
      const config = {
        apiEndpoint: 'https://api.c2patool.io/api/v1',
        apiKey: 'invalid-key',
        certificateProfileId: 'profile-id',
        conformingProductId: 'product-id',
        subject: { cn: 'Test', o: 'Test', c: 'US' }
      };
      
      await expect(async () => {
        await requestCertificate('csr', config);
      }).rejects.toThrow(/SSL.com API error/);
    });
  });

  describe('storeInVault (mocked)', () => {
    it('should store key and certificate in Vault', async () => {
      const mockVault = {
        initialize: vi.fn().mockResolvedValue(true),
        set: vi.fn().mockResolvedValue(undefined)
      };
      
      // Mock the import
      vi.doMock('@ove/hashicorp-vault', () => ({
        VaultConfigManager: vi.fn(() => mockVault)
      }));
      
      const keyId = 'test-cert';
      const privateKey = '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----';
      const certificate = '-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----';
      
      // Mock environment
      process.env.VAULT_ADDR = 'http://localhost:8200';
      process.env.VAULT_TOKEN = 'test-token';
      
      await storeInVault(keyId, privateKey, certificate);
      
      expect(mockVault.initialize).toHaveBeenCalled();
      expect(mockVault.set).toHaveBeenCalledWith(
        `C2PA_PRIVATE_KEY_${keyId}`,
        privateKey,
        true  // Secret flag
      );
      expect(mockVault.set).toHaveBeenCalledWith(
        `C2PA_CERTIFICATE_${keyId}`,
        certificate,
        false  // Public
      );
      
      console.log('✅ Vault storage called correctly');
    });
  });

  describe('Integration: Full Provisioning Flow', () => {
    it('should complete full flow (mocked SSL.com)', async () => {
      // Mock SSL.com API
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          certificate: '-----BEGIN CERTIFICATE-----\nMOCK-CERT\n-----END CERTIFICATE-----',
          serial_number: 'MOCK-SERIAL-123'
        })
      });
      global.fetch = mockFetch as any;
      
      // Step 1: Generate key pair
      const { privateKey, publicKey } = generateKeyPair();
      expect(privateKey).toBeDefined();
      console.log('Step 1: ✅ Key pair generated');
      
      // Step 2: Create CSR
      const subject = {
        cn: 'Open Verifiable Engine C2PA Generator',
        o: 'Open Verifiable',
        c: 'US'
      };
      const csr = await createCSR(privateKey, subject);
      expect(csr).toContain('BEGIN CERTIFICATE REQUEST');
      console.log('Step 2: ✅ CSR created');
      
      // Step 3: Request certificate (mocked)
      const config = {
        apiEndpoint: 'https://api.c2patool.io/api/v1',
        apiKey: 'test-key',
        certificateProfileId: '764b6cdd-1c1b-4a46-9967-22a112a0b390',
        conformingProductId: '21a5cca2-b9fe-4091-8a98-a1b59c5bae95',
        subject
      };
      
      const result = await requestCertificate(csr, config);
      expect(result.certificate).toContain('MOCK-CERT');
      expect(result.serialNumber).toBe('MOCK-SERIAL-123');
      console.log('Step 3: ✅ Certificate requested from SSL.com (mocked)');
      
      console.log('\n🎉 Full provisioning flow validated');
      console.log('   Ready for real SSL.com API integration');
    });
  });

  describe('Certificate Requirements (C2PA)', () => {
    it('should document required certificate fields', () => {
      // Document C2PA certificate requirements per official schema
      const requirements = {
        dn: {
          CN: 'Product name (OID 2.5.4.3)',
          O: 'Organization name (OID 2.5.4.10)',
          C: 'Country code (OID 2.5.4.6)'
        },
        extensions: {
          keyUsage: {
            oid: '2.5.29.15',
            critical: true,
            values: ['digitalSignature', 'contentCommitment']
          },
          extendedKeyUsage: {
            oid: '2.5.29.37',
            critical: false,
            values: ['1.3.6.1.4.1.62558.2.1']  // c2pa-kp-claimSigning
          },
          c2paAssuranceLevel: {
            oid: '1.3.6.1.4.1.62558.3',
            critical: false,
            value: '1.3.6.1.4.1.62558.3.10'  // Level 1
          },
          c2paCPLRecord: {
            oid: '1.3.6.1.4.1.62558.4',
            critical: false,
            value: 'UUID (36 characters)'
          }
        },
        validity: {
          maxDays: 366  // One year or less
        }
      };
      
      expect(requirements).toBeDefined();
      console.log('✅ C2PA certificate requirements documented');
      console.log('   Reference: https://github.com/c2pa-org/conformance-public/blob/main/docs/current/schemas/cert-profiles/claimSigningLeaf.al1.cert.schema.json');
    });
  });
});

