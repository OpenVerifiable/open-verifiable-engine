/**
 * Tests for certificate provisioning service
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  provisionCertificate,
  getTestApiKey,
  shouldProvisionCertificate
} from '../provision-cert-service.js';
import { ensureVaultRunning, checkCertificateExists } from '../vault-utils.js';

// Mock vault-utils
vi.mock('../vault-utils.js', () => ({
  ensureVaultRunning: vi.fn().mockResolvedValue(undefined),
  checkCertificateExists: vi.fn().mockResolvedValue(false),
  getVaultToken: vi.fn().mockReturnValue('dev-token')
}));

// Mock provision-test-cert functions
vi.mock('../provision-test-cert.js', () => ({
  generateKeyPair: vi.fn().mockReturnValue({
    privateKey: 'test-private-key',
    publicKey: 'test-public-key'
  }),
  createCSR: vi.fn().mockResolvedValue('test-csr'),
  requestCertificate: vi.fn().mockResolvedValue({
    certificate: 'test-certificate',
    serialNumber: '12345'
  }),
  storeInVault: vi.fn().mockResolvedValue(undefined)
}));

// Mock fetch
global.fetch = vi.fn();

describe('provision-cert-service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.SSL_COM_API_KEY;
  });

  describe('getTestApiKey', () => {
    it('should return the test API key', () => {
      const apiKey = getTestApiKey();
      expect(apiKey).toBe('9b049052a999e98dd5c63b480c523c703a9df4d633910310f0b965bc278993ab');
    });
  });

  describe('shouldProvisionCertificate', () => {
    it('should return true when certificate does not exist', async () => {
      (checkCertificateExists as any).mockResolvedValue(false);
      
      const result = await shouldProvisionCertificate('test-cert');
      
      expect(result).toBe(true);
      expect(checkCertificateExists).toHaveBeenCalledWith('test-cert');
    });

    it('should return false when certificate already exists', async () => {
      (checkCertificateExists as any).mockResolvedValue(true);
      
      const result = await shouldProvisionCertificate('test-cert');
      
      expect(result).toBe(false);
    });
  });

  describe('provisionCertificate', () => {
    it('should use test API key when no custom key provided', async () => {
      const subject = { cn: 'Test Product', o: 'Test Org', c: 'US' };
      
      await provisionCertificate({
        vaultKeyId: 'test-cert',
        subject
      });
      
      const { requestCertificate } = await import('../provision-test-cert.js');
      expect(requestCertificate).toHaveBeenCalledWith(
        'test-csr',
        expect.objectContaining({
          apiKey: '9b049052a999e98dd5c63b480c523c703a9df4d633910310f0b965bc278993ab'
        })
      );
    });

    it('should use custom API key from environment', async () => {
      process.env.SSL_COM_API_KEY = 'custom-api-key';
      const subject = { cn: 'Test Product', o: 'Test Org', c: 'US' };
      
      await provisionCertificate({
        vaultKeyId: 'test-cert',
        subject
      });
      
      const { requestCertificate } = await import('../provision-test-cert.js');
      expect(requestCertificate).toHaveBeenCalledWith(
        'test-csr',
        expect.objectContaining({
          apiKey: 'custom-api-key'
        })
      );
    });

    it('should ensure Vault is running before provisioning', async () => {
      const subject = { cn: 'Test Product', o: 'Test Org', c: 'US' };
      
      await provisionCertificate({
        vaultKeyId: 'test-cert',
        subject
      });
      
      expect(ensureVaultRunning).toHaveBeenCalled();
    });

    it('should check if certificate exists and skip if present', async () => {
      (checkCertificateExists as any).mockResolvedValue(true);
      const subject = { cn: 'Test Product', o: 'Test Org', c: 'US' };
      
      await provisionCertificate({
        vaultKeyId: 'test-cert',
        subject
      });
      
      const { requestCertificate } = await import('../provision-test-cert.js');
      expect(requestCertificate).not.toHaveBeenCalled();
    });

    it('should generate key pair, create CSR, request certificate, and store in Vault', async () => {
      (checkCertificateExists as any).mockResolvedValue(false);
      const subject = { cn: 'Test Product', o: 'Test Org', c: 'US' };
      
      await provisionCertificate({
        vaultKeyId: 'test-cert',
        subject
      });
      
      const { generateKeyPair, createCSR, requestCertificate, storeInVault } = 
        await import('../provision-test-cert.js');
      
      expect(generateKeyPair).toHaveBeenCalled();
      expect(createCSR).toHaveBeenCalledWith('test-private-key', subject);
      expect(requestCertificate).toHaveBeenCalled();
      expect(storeInVault).toHaveBeenCalledWith('test-cert', 'test-private-key', 'test-certificate');
    });

    it('should handle API errors gracefully', async () => {
      (checkCertificateExists as any).mockResolvedValue(false);
      const { requestCertificate } = await import('../provision-test-cert.js');
      (requestCertificate as any).mockRejectedValue(new Error('API error'));
      
      const subject = { cn: 'Test Product', o: 'Test Org', c: 'US' };
      
      await expect(provisionCertificate({
        vaultKeyId: 'test-cert',
        subject
      })).rejects.toThrow('API error');
    });

    it('should handle Vault errors gracefully', async () => {
      (ensureVaultRunning as any).mockRejectedValue(new Error('Vault error'));
      const subject = { cn: 'Test Product', o: 'Test Org', c: 'US' };
      
      await expect(provisionCertificate({
        vaultKeyId: 'test-cert',
        subject
      })).rejects.toThrow('Vault error');
    });
  });
});







