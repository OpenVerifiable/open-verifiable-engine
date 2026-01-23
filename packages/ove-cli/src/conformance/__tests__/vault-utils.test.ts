/**
 * Tests for Vault utility functions
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  isVaultRunning,
  startVault,
  waitForVault,
  checkCertificateExists,
  getVaultToken,
  ensureVaultRunning
} from '../vault-utils.js';
import { execSync } from 'child_process';

// Mock child_process
vi.mock('child_process', () => ({
  execSync: vi.fn()
}));

// Mock VaultConfigManager
vi.mock('@ove/hashicorp-vault', () => ({
  VaultConfigManager: vi.fn().mockImplementation(() => ({
    initialize: vi.fn().mockResolvedValue(true),
    get: vi.fn(),
    isVaultAvailable: vi.fn().mockReturnValue(true)
  }))
}));

describe('vault-utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.VAULT_TOKEN;
  });

  describe('isVaultRunning', () => {
    it('should return true when Vault container is running', () => {
      (execSync as any).mockReturnValue('ove-vault\n');
      
      const result = isVaultRunning();
      
      expect(result).toBe(true);
      expect(execSync).toHaveBeenCalledWith(
        'docker ps --filter "name=ove-vault" --format "{{.Names}}"',
        { encoding: 'utf-8', stdio: 'pipe' }
      );
    });

    it('should return false when Vault container is not running', () => {
      (execSync as any).mockReturnValue('');
      
      const result = isVaultRunning();
      
      expect(result).toBe(false);
    });

    it('should return false when Docker command fails', () => {
      (execSync as any).mockImplementation(() => {
        throw new Error('Docker not available');
      });
      
      const result = isVaultRunning();
      
      expect(result).toBe(false);
    });
  });

  describe('startVault', () => {
    it('should start Vault via Docker Compose', async () => {
      (execSync as any).mockReturnValue('');
      
      await startVault();
      
      expect(execSync).toHaveBeenCalledWith(
        'docker compose --profile vault up -d vault',
        { encoding: 'utf-8', stdio: 'inherit' }
      );
    });

    it('should handle Docker Compose errors', async () => {
      (execSync as any).mockImplementation(() => {
        throw new Error('Docker Compose failed');
      });
      
      await expect(startVault()).rejects.toThrow('Docker Compose failed');
    });
  });

  describe('waitForVault', () => {
    it('should return immediately if Vault is ready', async () => {
      (execSync as any).mockReturnValue('Vault is ready');
      
      await waitForVault(5);
      
      expect(execSync).toHaveBeenCalledWith(
        'docker exec ove-vault vault status',
        { encoding: 'utf-8', stdio: 'pipe', timeout: 2000 }
      );
    });

    it('should wait and retry if Vault is not ready', async () => {
      let callCount = 0;
      (execSync as any).mockImplementation(() => {
        callCount++;
        if (callCount < 3) {
          throw new Error('Not ready');
        }
        return 'Vault is ready';
      });
      
      vi.useFakeTimers();
      const waitPromise = waitForVault(5);
      
      // Fast-forward time
      await vi.advanceTimersByTimeAsync(3000);
      
      await waitPromise;
      
      expect(execSync).toHaveBeenCalledTimes(3);
      vi.useRealTimers();
    });

    it('should throw error after max attempts', async () => {
      (execSync as any).mockImplementation(() => {
        throw new Error('Not ready');
      });
      
      vi.useFakeTimers();
      const waitPromise = waitForVault(3);
      
      await vi.advanceTimersByTimeAsync(5000);
      
      await expect(waitPromise).rejects.toThrow('Vault not responding');
      vi.useRealTimers();
    });
  });

  describe('checkCertificateExists', () => {
    it('should return true when certificate exists in Vault', async () => {
      const mockVault = {
        initialize: vi.fn().mockResolvedValue(true),
        get: vi.fn().mockResolvedValue('certificate-content'),
        isVaultAvailable: vi.fn().mockReturnValue(true)
      };
      
      const { VaultConfigManager } = await import('@ove/hashicorp-vault');
      (VaultConfigManager as any).mockImplementation(() => mockVault);
      
      const result = await checkCertificateExists('test-cert');
      
      expect(result).toBe(true);
      expect(mockVault.get).toHaveBeenCalledWith('C2PA_CERTIFICATE_test-cert', undefined, false);
    });

    it('should return false when certificate does not exist', async () => {
      const mockVault = {
        initialize: vi.fn().mockResolvedValue(true),
        get: vi.fn().mockResolvedValue(undefined),
        isVaultAvailable: vi.fn().mockReturnValue(true)
      };
      
      const { VaultConfigManager } = await import('@ove/hashicorp-vault');
      (VaultConfigManager as any).mockImplementation(() => mockVault);
      
      const result = await checkCertificateExists('test-cert');
      
      expect(result).toBe(false);
    });

    it('should return false when Vault is not available', async () => {
      const mockVault = {
        initialize: vi.fn().mockResolvedValue(false),
        isVaultAvailable: vi.fn().mockReturnValue(false)
      };
      
      const { VaultConfigManager } = await import('@ove/hashicorp-vault');
      (VaultConfigManager as any).mockImplementation(() => mockVault);
      
      const result = await checkCertificateExists('test-cert');
      
      expect(result).toBe(false);
    });
  });

  describe('getVaultToken', () => {
    it('should return token from environment variable', () => {
      process.env.VAULT_TOKEN = 'custom-token';
      
      const token = getVaultToken();
      
      expect(token).toBe('custom-token');
    });

    it('should return dev token when no env var set', () => {
      delete process.env.VAULT_TOKEN;
      
      const token = getVaultToken();
      
      expect(token).toBe('dev-token');
    });
  });

  describe('ensureVaultRunning', () => {
    it('should return immediately if Vault is already running', async () => {
      (execSync as any).mockReturnValue('ove-vault\n');
      
      await ensureVaultRunning();
      
      expect(execSync).toHaveBeenCalledTimes(1); // Only check, no start
    });

    it('should start Vault if not running', async () => {
      let callCount = 0;
      (execSync as any).mockImplementation((cmd: string) => {
        callCount++;
        if (cmd.includes('docker ps')) {
          return ''; // Not running
        }
        if (cmd.includes('docker compose')) {
          return ''; // Start command
        }
        if (cmd.includes('vault status')) {
          return 'Vault is ready'; // Ready after start
        }
        return '';
      });
      
      vi.useFakeTimers();
      const ensurePromise = ensureVaultRunning();
      await vi.advanceTimersByTimeAsync(2000);
      await ensurePromise;
      vi.useRealTimers();
      
      expect(execSync).toHaveBeenCalledWith(
        'docker compose --profile vault up -d vault',
        expect.any(Object)
      );
    });

    it('should handle Vault startup failure gracefully', async () => {
      (execSync as any).mockImplementation((cmd: string) => {
        if (cmd.includes('docker ps')) {
          return ''; // Not running
        }
        if (cmd.includes('docker compose')) {
          throw new Error('Docker Compose failed');
        }
        return '';
      });
      
      await expect(ensureVaultRunning()).rejects.toThrow('Docker Compose failed');
    });
  });
});







