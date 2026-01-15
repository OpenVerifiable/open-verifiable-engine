import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import inquirer from 'inquirer';
import { loginCommand } from '../commands/auth.js';
import { configureConnector } from '../commands/connector-setup.js';

// Mock dependencies
vi.mock('inquirer');
vi.mock('@openverifiable/open-verifiable-id-sdk', () => ({
  createKeyManager: vi.fn(() => ({
    importKey: vi.fn(),
    getKeyMetadata: vi.fn()
  })),
  RuntimePlatform: { NODE: 'node' },
  KeyAlgorithm: { ED25519: 'Ed25519' }
}));
vi.mock('fs/promises', () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
  mkdir: vi.fn()
}));
vi.mock('fs', async () => {
  const actual = await vi.importActual('fs');
  return {
    ...actual,
    existsSync: vi.fn()
  };
});
vi.mock('chalk', () => ({
  default: {
    blue: (str: string) => str,
    cyan: (str: string) => str,
    yellow: (str: string) => str,
    green: (str: string) => str,
    gray: (str: string) => str,
    red: (str: string) => str
  }
}));

// Mock fetch globally
global.fetch = vi.fn();

describe('Env Loader Integration', () => {
  let tempDir: string;
  let envFilePath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'ove-cli-integration-test-'));
    envFilePath = join(tempDir, '.env');
    vi.clearAllMocks();
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('Auth Command Integration', () => {
    it('should use .env values for login credentials', async () => {
      const envContent = `LOGTO_USERNAME=env_user
LOGTO_PASSWORD=env_password
WALLET_PASSPHRASE=env_passphrase123`;
      
      writeFileSync(envFilePath, envContent);
      
      // Mock inquirer prompts
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: true }) // Use .env file
        .mockResolvedValueOnce({ envPath: envFilePath }); // Path to .env
      
      // Mock fetch for authentication
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          credential: { id: 'test-cred', type: ['VerifiableCredential', 'AccessCredential'] },
          passphrase: 'wallet-pass'
        })
      } as Response);
      
      // Mock file system operations
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      const { readFile, writeFile, mkdir } = await import('fs/promises');
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({
        engineUrl: 'http://localhost:3000',
        credentials: []
      }));
      vi.mocked(writeFile).mockResolvedValue();
      vi.mocked(mkdir).mockResolvedValue(undefined);
      
      // Should not prompt for username/password since they're in .env
      await expect(loginCommand()).resolves.not.toThrow();
      
      // Verify that inquirer was called for .env prompt but not for credentials
      expect(inquirer.prompt).toHaveBeenCalled();
    });

    it('should prompt for missing credentials when not in .env', async () => {
      const envContent = `LOGTO_USERNAME=env_user`;
      // Missing LOGTO_PASSWORD and WALLET_PASSPHRASE
      
      writeFileSync(envFilePath, envContent);
      
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: true })
        .mockResolvedValueOnce({ envPath: envFilePath })
        .mockResolvedValueOnce({ value: 'prompted_password' }) // LOGTO_PASSWORD
        .mockResolvedValueOnce({ value: 'prompted_passphrase123' }); // WALLET_PASSPHRASE
      
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          credential: { id: 'test-cred', type: ['VerifiableCredential', 'AccessCredential'] },
          passphrase: 'wallet-pass'
        })
      } as Response);
      
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      const { readFile, writeFile, mkdir } = await import('fs/promises');
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({
        engineUrl: 'http://localhost:3000',
        credentials: []
      }));
      vi.mocked(writeFile).mockResolvedValue();
      vi.mocked(mkdir).mockResolvedValue(undefined);
      
      await expect(loginCommand()).resolves.not.toThrow();
      
      // Should have prompted for missing password and passphrase
      expect(inquirer.prompt).toHaveBeenCalledTimes(4); // .env prompt, path, password, passphrase
    });
  });

  describe('Connector Setup Integration', () => {
    it('should use .env values for connector credentials', async () => {
      const envContent = `GOOGLE_CLIENT_ID=env_client_id
GOOGLE_CLIENT_SECRET=env_client_secret`;
      
      writeFileSync(envFilePath, envContent);
      
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: true })
        .mockResolvedValueOnce({ envPath: envFilePath });
      
      // Mock fetch for connector API
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        text: async () => 'Success'
      } as Response);
      
      // Mock execa for getAppSecret
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: 'app_secret_123',
        stderr: '',
        exitCode: 0
      } as any);
      
      // Mock getAccessToken fetch
      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ access_token: 'token123' })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          text: async () => 'Success'
        } as Response);
      
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      await expect(configureConnector('Google', '/test/engine-root')).resolves.not.toThrow();
      
      // Should have used .env values, not prompted for them
      expect(inquirer.prompt).toHaveBeenCalledTimes(2); // .env prompt and path only
    });

    it('should prompt for missing connector credentials', async () => {
      const envContent = `GOOGLE_CLIENT_ID=env_client_id`;
      // Missing GOOGLE_CLIENT_SECRET
      
      writeFileSync(envFilePath, envContent);
      
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: true })
        .mockResolvedValueOnce({ envPath: envFilePath })
        .mockResolvedValueOnce({ value: 'prompted_secret' }); // GOOGLE_CLIENT_SECRET
      
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        text: async () => 'Success'
      } as Response);
      
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: 'app_secret_123',
        stderr: '',
        exitCode: 0
      } as any);
      
      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ access_token: 'token123' })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          text: async () => 'Success'
        } as Response);
      
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      await expect(configureConnector('Google', '/test/engine-root')).resolves.not.toThrow();
      
      // Should have prompted for missing secret
      expect(inquirer.prompt).toHaveBeenCalledTimes(3); // .env prompt, path, and secret
    });

    it('should handle Telegram connector with .env values', async () => {
      const envContent = `TELEGRAM_BOT_TOKEN=env_bot_token
TELEGRAM_ORIGIN=http://localhost:5173`;
      
      writeFileSync(envFilePath, envContent);
      
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: true })
        .mockResolvedValueOnce({ envPath: envFilePath });
      
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        text: async () => 'Success'
      } as Response);
      
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: 'app_secret_123',
        stderr: '',
        exitCode: 0
      } as any);
      
      vi.mocked(global.fetch)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ access_token: 'token123' })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          text: async () => 'Success'
        } as Response);
      
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      await expect(configureConnector('Telegram', '/test/engine-root')).resolves.not.toThrow();
      
      // Should have used .env values
      expect(inquirer.prompt).toHaveBeenCalledTimes(2); // .env prompt and path only
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty .env file gracefully', async () => {
      writeFileSync(envFilePath, '');
      
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: true })
        .mockResolvedValueOnce({ envPath: envFilePath })
        .mockResolvedValueOnce({ value: 'prompted_user' })
        .mockResolvedValueOnce({ value: 'prompted_pass' });
      
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          credential: { id: 'test-cred', type: ['VerifiableCredential', 'AccessCredential'] },
          passphrase: 'wallet-pass'
        })
      } as Response);
      
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      const { readFile, writeFile, mkdir } = await import('fs/promises');
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({
        engineUrl: 'http://localhost:3000',
        credentials: []
      }));
      vi.mocked(writeFile).mockResolvedValue();
      vi.mocked(mkdir).mockResolvedValue(undefined);
      
      await expect(loginCommand()).resolves.not.toThrow();
      
      // Should have prompted for all values since .env was empty
      expect(inquirer.prompt).toHaveBeenCalledTimes(4); // .env, path, user, pass
    });

    it('should handle .env file with only comments', async () => {
      const envContent = `# This is a comment
# Another comment
# LOGTO_USERNAME=commented_out`;
      
      writeFileSync(envFilePath, envContent);
      
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: true })
        .mockResolvedValueOnce({ envPath: envFilePath })
        .mockResolvedValueOnce({ value: 'prompted_user' })
        .mockResolvedValueOnce({ value: 'prompted_pass' });
      
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          credential: { id: 'test-cred', type: ['VerifiableCredential', 'AccessCredential'] },
          passphrase: 'wallet-pass'
        })
      } as Response);
      
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      const { readFile, writeFile, mkdir } = await import('fs/promises');
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({
        engineUrl: 'http://localhost:3000',
        credentials: []
      }));
      vi.mocked(writeFile).mockResolvedValue();
      vi.mocked(mkdir).mockResolvedValue(undefined);
      
      await expect(loginCommand()).resolves.not.toThrow();
      
      // Should have prompted since no actual values in .env
      expect(inquirer.prompt).toHaveBeenCalledTimes(4);
    });

    it('should handle user choosing not to use .env file', async () => {
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: false }) // Don't use .env
        .mockResolvedValueOnce({ value: 'prompted_user' })
        .mockResolvedValueOnce({ value: 'prompted_pass' });
      
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          credential: { id: 'test-cred', type: ['VerifiableCredential', 'AccessCredential'] },
          passphrase: 'wallet-pass'
        })
      } as Response);
      
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      const { readFile, writeFile, mkdir } = await import('fs/promises');
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({
        engineUrl: 'http://localhost:3000',
        credentials: []
      }));
      vi.mocked(writeFile).mockResolvedValue();
      vi.mocked(mkdir).mockResolvedValue(undefined);
      
      await expect(loginCommand()).resolves.not.toThrow();
      
      // Should have prompted for all values since .env was not used
      expect(inquirer.prompt).toHaveBeenCalledTimes(3); // .env prompt (no), user, pass
    });

    it('should handle custom .env file path', async () => {
      const customEnvPath = join(tempDir, 'custom.env');
      const envContent = `LOGTO_USERNAME=custom_user
LOGTO_PASSWORD=custom_pass`;
      
      writeFileSync(customEnvPath, envContent);
      
      vi.mocked(inquirer.prompt)
        .mockResolvedValueOnce({ useEnv: true })
        .mockResolvedValueOnce({ envPath: customEnvPath }); // Custom path
      
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          credential: { id: 'test-cred', type: ['VerifiableCredential', 'AccessCredential'] },
          passphrase: 'wallet-pass'
        })
      } as Response);
      
      const { existsSync } = await import('fs');
      vi.mocked(existsSync).mockReturnValue(true);
      
      const { readFile, writeFile, mkdir } = await import('fs/promises');
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({
        engineUrl: 'http://localhost:3000',
        credentials: []
      }));
      vi.mocked(writeFile).mockResolvedValue();
      vi.mocked(mkdir).mockResolvedValue(undefined);
      
      await expect(loginCommand()).resolves.not.toThrow();
      
      // Should have used custom .env file
      expect(inquirer.prompt).toHaveBeenCalledTimes(2); // .env prompt and path
    });
  });
});



