import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  setupConnectors,
  setupCustomConnectors,
  configureConnector,
  saveConnectorConfig,
  getAppSecret,
  getAccessToken,
  type ConnectorConfig
} from '../commands/connector-setup.js';
import fs from 'node:fs/promises';
import * as path from 'node:path';

// Mock dependencies
vi.mock('execa');
vi.mock('inquirer');
vi.mock('ora', () => ({
  default: vi.fn(() => ({
    start: vi.fn().mockReturnThis(),
    stop: vi.fn().mockReturnThis(),
    succeed: vi.fn().mockReturnThis(),
    fail: vi.fn().mockReturnThis(),
    text: '',
  }))
}));
vi.mock('chalk', () => ({
  default: {
    blue: (str: string) => str,
    cyan: (str: string) => str,
    yellow: (str: string) => str,
    red: (str: string) => str,
    gray: (str: string) => str,
    white: (str: string) => str,
  }
}));
vi.mock('node:fs/promises', () => ({
  default: {
    access: vi.fn(),
    readFile: vi.fn(),
    writeFile: vi.fn()
  }
}));

// Mock fetch globally
global.fetch = vi.fn();

describe('Connector Setup', () => {
  const mockEngineRoot = '/test/engine-root';
  const mockComposeDir = path.join(mockEngineRoot, 'tools/dev-cluster');

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.OVE_ENGINE_ROOT = mockEngineRoot;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getAppSecret', () => {
    it('should retrieve app secret from database', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret-123\n',
        stderr: '',
        exitCode: 0,
      } as any);

      const secret = await getAppSecret(mockEngineRoot);

      expect(secret).toBe('test-secret-123');
      expect(execa).toHaveBeenCalledWith(
        'docker',
        expect.arrayContaining(['compose', 'exec', '-T', 'postgres']),
        expect.objectContaining({ cwd: mockComposeDir })
      );
    });

    it('should throw error if secret is empty', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: '\n',
        stderr: '',
        exitCode: 0,
      } as any);

      await expect(getAppSecret(mockEngineRoot)).rejects.toThrow(
        'Could not retrieve Admin App Secret from database'
      );
    });

    it('should handle execa errors gracefully', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockRejectedValue(new Error('Docker command failed'));

      await expect(getAppSecret(mockEngineRoot)).rejects.toThrow('Docker command failed');
    });
  });

  describe('getAccessToken', () => {
    it('should retrieve access token successfully', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token-123' })
      };
      vi.mocked(global.fetch).mockResolvedValue(mockResponse as any);

      const token = await getAccessToken('test-secret');

      expect(token).toBe('test-token-123');
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/oidc/token',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        })
      );
    });

    it('should throw error if response is not ok', async () => {
      const mockResponse = {
        ok: false,
        status: 401,
        text: vi.fn().mockResolvedValue('Unauthorized')
      };
      vi.mocked(global.fetch).mockResolvedValue(mockResponse as any);

      await expect(getAccessToken('invalid-secret')).rejects.toThrow(
        'Failed to get access token: 401'
      );
    });

    it('should throw error if access token is missing', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({})
      };
      vi.mocked(global.fetch).mockResolvedValue(mockResponse as any);

      await expect(getAccessToken('test-secret')).rejects.toThrow(
        'No access token in response'
      );
    });
  });

  describe('saveConnectorConfig', () => {
    it('should save connector config successfully', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({}),
        text: vi.fn().mockResolvedValue('')
      };
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any) // For getAccessToken
        .mockResolvedValueOnce(mockConnectorResponse as any); // For saveConnectorConfig

      const config: ConnectorConfig = {
        clientId: 'test-client-id',
        clientSecret: 'test-secret'
      };

      await saveConnectorConfig('Google', config, mockEngineRoot);

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/connectors',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-token',
            'Content-Type': 'application/json'
          }),
          body: JSON.stringify({
            connectorId: '@logto/connector-google',
            config
          })
        })
      );
    });

    it('should handle API errors', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const errorResponse = {
        ok: false,
        status: 422,
        text: vi.fn().mockResolvedValue('Validation error')
      };
      
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockResponse as any)
        .mockResolvedValueOnce(errorResponse as any);

      const config: ConnectorConfig = {
        clientId: 'invalid',
        clientSecret: 'invalid'
      };

      await expect(saveConnectorConfig('Google', config, mockEngineRoot)).rejects.toThrow(
        'API Error (422)'
      );
    });

    it('should throw error for unknown connector', async () => {
      const config: ConnectorConfig = { clientId: 'test', clientSecret: 'test' };
      
      // Should throw before trying to get app secret
      await expect(saveConnectorConfig('UnknownConnector', config, mockEngineRoot)).rejects.toThrow(
        'Unknown connector: UnknownConnector'
      );
      
      // Should not have called getAppSecret
      const { execa } = await import('execa');
      expect(execa).not.toHaveBeenCalled();
    });

    it('should use correct connector IDs', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({}),
        text: vi.fn().mockResolvedValue('')
      };
      const mockSieResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({
          socialSignInConnectorTargets: [],
          signInMode: 'SignInAndRegister'
        })
      };
      const mockSieUpdateResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({})
      };
      
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any) // Token for GitHub
        .mockResolvedValueOnce(mockConnectorResponse as any) // POST GitHub connector
        .mockResolvedValueOnce(mockSieResponse as any) // GET sign-in-exp
        .mockResolvedValueOnce(mockSieUpdateResponse as any) // PATCH sign-in-exp
        .mockResolvedValueOnce(mockTokenResponse as any) // Token for Adobe
        .mockResolvedValueOnce(mockConnectorResponse as any) // POST Adobe connector
        .mockResolvedValueOnce(mockSieResponse as any) // GET sign-in-exp
        .mockResolvedValueOnce(mockSieUpdateResponse as any); // PATCH sign-in-exp

      const config: ConnectorConfig = { clientId: 'test', clientSecret: 'test' };

      // Test standard connectors
      await saveConnectorConfig('GitHub', config, mockEngineRoot);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: expect.stringContaining('@logto/connector-github')
        })
      );

      // Test custom connectors
      await saveConnectorConfig('Adobe', config, mockEngineRoot);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: expect.stringContaining('@openverifiable/logto-connector-adobe')
        })
      );
    });
  });

  describe('setupCustomConnectors', () => {
    it('should setup custom connectors successfully', async () => {
      const { execa: _execa } = await import('execa');
      const _connectorsPath = path.resolve(mockEngineRoot, '../../open-verifiable-logto-connectors');
      
      // Mock fs.access to succeed
      vi.mocked(fs.access).mockResolvedValue(undefined);
      
      // Mock docker commands
      vi.mocked(_execa)
        .mockResolvedValueOnce({ stdout: 'container-id-123', stderr: '', exitCode: 0 } as any) // ps -q
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any) // mkdir
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any) // cp
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any) // test -d
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any) // cp -r
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any) // npm run cli
        .mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 0 } as any); // rm -rf

      await setupCustomConnectors(mockEngineRoot);

      expect(_execa).toHaveBeenCalledWith(
        'docker',
        ['compose', 'ps', '-q', 'logto'],
        expect.objectContaining({ cwd: mockComposeDir })
      );
    });

    it('should prompt for path if connectors repo not found', async () => {
      const inquirer = await import('inquirer');
      const { execa } = await import('execa');
      
      vi.mocked(fs.access)
        .mockRejectedValueOnce(new Error('Not found'))
        .mockResolvedValueOnce(undefined);
      
      vi.mocked(inquirer.default.prompt).mockResolvedValueOnce({
        pathInput: '/custom/path/to/connectors'
      } as any);
      vi.mocked(execa).mockResolvedValue({
        stdout: 'container-id',
        stderr: '',
        exitCode: 0,
      } as any);

      await setupCustomConnectors(mockEngineRoot);

      expect(inquirer.default.prompt).toHaveBeenCalled();
    });

    it('should throw error if container not found', async () => {
      const { execa } = await import('execa');
      vi.mocked(fs.access).mockResolvedValue(undefined);
      vi.mocked(execa).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      await expect(setupCustomConnectors(mockEngineRoot)).rejects.toThrow(
        'Logto container not found'
      );
    });

    it('should handle errors gracefully', async () => {
      const { execa } = await import('execa');
      vi.mocked(fs.access).mockResolvedValue(undefined);
      vi.mocked(execa).mockRejectedValue(new Error('Docker error'));

      await expect(setupCustomConnectors(mockEngineRoot)).rejects.toThrow('Docker error');
    });
  });

  describe('configureConnector', () => {
    it('should configure standard connector with client ID and secret', async () => {
      const inquirer = await import('inquirer');
      const { execa } = await import('execa');
      
      vi.mocked(inquirer.default.prompt).mockResolvedValueOnce({
        clientId: 'test-client-id',
        clientSecret: 'test-secret'
      } as any);

      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({}),
        text: vi.fn().mockResolvedValue('')
      };
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any)
        .mockResolvedValueOnce(mockConnectorResponse as any);

      await configureConnector('Google', mockEngineRoot);

      expect(inquirer.default.prompt).toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/connectors'),
        expect.any(Object)
      );
    });

    it('should configure Telegram with bot token and origin', async () => {
      const inquirer = await import('inquirer');
      const { execa } = await import('execa');
      
      vi.mocked(inquirer.default.prompt).mockResolvedValueOnce({
        botToken: '123456:ABC-DEF',
        origin: 'http://localhost:5173'
      } as any);

      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({}),
        text: vi.fn().mockResolvedValue('')
      };
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any)
        .mockResolvedValueOnce(mockConnectorResponse as any);

      await configureConnector('Telegram', mockEngineRoot);

      const promptCall = vi.mocked(inquirer.default.prompt).mock.calls[0][0] as any[];
      expect(promptCall.some((q: any) => q.name === 'botToken')).toBe(true);
      expect(promptCall.some((q: any) => q.name === 'origin')).toBe(true);
    });

    it('should configure Adobe/Patreon with redirect URI', async () => {
      const inquirer = await import('inquirer');
      const { execa } = await import('execa');
      
      vi.mocked(inquirer.default.prompt).mockResolvedValueOnce({
        clientId: 'test-client-id',
        clientSecret: 'test-secret',
        redirectUri: 'http://localhost:3001/callback'
      } as any);

      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({}),
        text: vi.fn().mockResolvedValue('')
      };
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any)
        .mockResolvedValueOnce(mockConnectorResponse as any);

      await configureConnector('Adobe', mockEngineRoot);

      const promptCall = vi.mocked(inquirer.default.prompt).mock.calls[0][0] as any[];
      expect(promptCall.some((q: any) => q.name === 'redirectUri')).toBe(true);
    });

    it('should handle configuration errors', async () => {
      const inquirer = await import('inquirer');
      const { execa } = await import('execa');
      
      vi.mocked(inquirer.default.prompt).mockResolvedValueOnce({
        clientId: 'test-client-id',
        clientSecret: 'test-secret'
      } as any);

      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const errorResponse = {
        ok: false,
        status: 422,
        text: vi.fn().mockResolvedValue('Invalid config')
      };
      
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any)
        .mockResolvedValueOnce(errorResponse as any);

      await expect(configureConnector('Google', mockEngineRoot)).rejects.toThrow();
    });
  });

  describe('setupConnectors', () => {
    it('should skip setup if user declines', async () => {
      const inquirer = await import('inquirer');
      vi.mocked(inquirer.default.prompt).mockResolvedValueOnce({
        setupNow: false
      } as any);

      await setupConnectors(mockEngineRoot);

      expect(inquirer.default.prompt).toHaveBeenCalledTimes(1);
    });

    it('should proceed with setup if user accepts', async () => {
      const inquirer = await import('inquirer');
      const { execa: _execa } = await import('execa');
      
      vi.mocked(inquirer.default.prompt)
        .mockResolvedValueOnce({ setupNow: true } as any)
        .mockResolvedValueOnce({ setupCustom: false } as any)
        .mockResolvedValueOnce({ connector: 'Finish' } as any);

      await setupConnectors(mockEngineRoot);

      expect(inquirer.default.prompt).toHaveBeenCalledTimes(3);
    });

    it('should setup custom connectors if requested', async () => {
      const inquirer = await import('inquirer');
      const { execa } = await import('execa');
      
      vi.mocked(fs.access).mockResolvedValue(undefined);
      vi.mocked(execa).mockResolvedValue({
        stdout: 'container-id',
        stderr: '',
        exitCode: 0,
      } as any);

      vi.mocked(inquirer.default.prompt)
        .mockResolvedValueOnce({ setupNow: true } as any)
        .mockResolvedValueOnce({ setupCustom: true } as any)
        .mockResolvedValueOnce({ connector: 'Finish' } as any);

      await setupConnectors(mockEngineRoot);

      expect(execa).toHaveBeenCalled();
    });

    it('should skip prompts if skipPrompts option is true', async () => {
      await setupConnectors(mockEngineRoot, { skipPrompts: true });

      const inquirer = await import('inquirer');
      expect(inquirer.default.prompt).not.toHaveBeenCalled();
    });

    it('should allow configuring multiple connectors', async () => {
      const inquirer = await import('inquirer');
      const { execa } = await import('execa');
      
      vi.mocked(inquirer.default.prompt)
        .mockResolvedValueOnce({ setupNow: true } as any)
        .mockResolvedValueOnce({ setupCustom: false } as any)
        .mockResolvedValueOnce({ connector: 'Google' } as any)
        .mockResolvedValueOnce({ clientId: 'google-id', clientSecret: 'google-secret' } as any)
        .mockResolvedValueOnce({ connector: 'GitHub' } as any)
        .mockResolvedValueOnce({ clientId: 'github-id', clientSecret: 'github-secret' } as any)
        .mockResolvedValueOnce({ connector: 'Finish' } as any);

      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({}),
        text: vi.fn().mockResolvedValue('')
      };
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any)
        .mockResolvedValueOnce(mockConnectorResponse as any)
        .mockResolvedValueOnce(mockTokenResponse as any)
        .mockResolvedValueOnce(mockConnectorResponse as any);

      await setupConnectors(mockEngineRoot);

      // Should have configured 2 connectors
      expect(global.fetch).toHaveBeenCalledTimes(4); // 2 tokens + 2 configs
    });
  });

  describe('setupAdobeCCAssetsWebhook', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('should be called when configuring Adobe connector', async () => {
      const inquirer = await import('inquirer');
      const { configureConnector } = await import('../commands/connector-setup.js');
      
      // Mock the full flow - this is a simplified test that verifies webhook setup is triggered
      vi.mocked(inquirer.default.prompt)
        .mockResolvedValueOnce({ useEnv: false } as any)
        .mockResolvedValueOnce({ value: 'test-id' } as any) // ADOBE_CLIENT_ID
        .mockResolvedValueOnce({ value: 'test-secret' } as any) // ADOBE_CLIENT_SECRET
        .mockResolvedValueOnce({ value: 'http://localhost:3001/callback' } as any) // ADOBE_REDIRECT_URI
        .mockResolvedValueOnce({ setupWebhook: false } as any); // Webhook setup prompt

      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({}),
        text: vi.fn().mockResolvedValue('')
      };
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any)
        .mockResolvedValueOnce(mockConnectorResponse as any);

      await configureConnector('Adobe', mockEngineRoot);

      // Should have prompted for webhook setup (setupWebhook prompt)
      const promptCalls = vi.mocked(inquirer.default.prompt).mock.calls;
      const webhookPrompts = promptCalls.filter((call: any) => 
        Array.isArray(call[0]) && call[0].some((q: any) => q.name === 'setupWebhook')
      );
      expect(webhookPrompts.length).toBeGreaterThan(0);
    });

    it('should not be called when configuring non-Adobe connectors', async () => {
      const inquirer = await import('inquirer');
      const { execa } = await import('execa');
      
      vi.mocked(inquirer.default.prompt)
        .mockResolvedValueOnce({ useEnv: false } as any)
        .mockResolvedValueOnce({ value: 'test-id' } as any) // GOOGLE_CLIENT_ID
        .mockResolvedValueOnce({ value: 'test-secret' } as any); // GOOGLE_CLIENT_SECRET

      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({}),
        text: vi.fn().mockResolvedValue('')
      };
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any)
        .mockResolvedValueOnce(mockConnectorResponse as any);

      // Configure Google (not Adobe) - should not prompt for webhook
      const { configureConnector } = await import('../commands/connector-setup.js');
      await configureConnector('Google', mockEngineRoot);

      // Should not have prompted for webhook setup
      const promptCalls = vi.mocked(inquirer.default.prompt).mock.calls;
      const webhookPrompts = promptCalls.filter((call: any) => 
        Array.isArray(call[0]) && call[0].some((q: any) => q.name === 'setupWebhook')
      );
      expect(webhookPrompts.length).toBe(0);
    });
  });

  describe('Social Sign-In Enablement', () => {
    it('should enable connector for sign-in after configuration', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockSieResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({
          socialSignInConnectorTargets: [],
          signInMode: 'SignIn'
        })
      };
      const mockTokenResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ access_token: 'test-token' })
      };
      const mockConnectorResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ id: 'connector-123' }),
        text: vi.fn().mockResolvedValue('')
      };
      const mockSieUpdateResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({})
      };

      vi.mocked(global.fetch)
        .mockResolvedValueOnce(mockTokenResponse as any) // Get token
        .mockResolvedValueOnce(mockConnectorResponse as any) // POST connector
        .mockResolvedValueOnce(mockSieResponse as any) // GET sign-in-exp
        .mockResolvedValueOnce(mockSieUpdateResponse as any); // PATCH sign-in-exp

      const config: ConnectorConfig = { clientId: 'test', clientSecret: 'test' };
      await saveConnectorConfig('GitHub', config, mockEngineRoot);

      // Verify sign-in experience was updated
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/sign-in-exp'),
        expect.objectContaining({ method: 'GET' })
      );
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/sign-in-exp'),
        expect.objectContaining({
          method: 'PATCH',
          body: expect.stringContaining('github')
        })
      );
    });

    it('should enable user registration when adding social connector', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockSieResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({
          socialSignInConnectorTargets: [],
          signInMode: 'SignIn' // Initially sign-in only
        })
      };

      vi.mocked(global.fetch)
        .mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({ access_token: 'test-token' }) } as any)
        .mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({}), text: vi.fn().mockResolvedValue('') } as any)
        .mockResolvedValueOnce(mockSieResponse as any)
        .mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({}) } as any);

      const config: ConnectorConfig = { clientId: 'test', clientSecret: 'test' };
      await saveConnectorConfig('Google', config, mockEngineRoot);

      // Verify registration was enabled
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/sign-in-exp'),
        expect.objectContaining({
          method: 'PATCH',
          body: expect.stringContaining('SignInAndRegister')
        })
      );
    });

    it('should not duplicate connector targets', async () => {
      const { execa } = await import('execa');
      vi.mocked(execa).mockResolvedValue({
        stdout: 'test-secret',
        stderr: '',
        exitCode: 0,
      } as any);

      const mockSieResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({
          socialSignInConnectorTargets: ['google'], // Already has google
          signInMode: 'SignInAndRegister'
        })
      };

      vi.mocked(global.fetch)
        .mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({ access_token: 'test-token' }) } as any)
        .mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({}), text: vi.fn().mockResolvedValue('') } as any)
        .mockResolvedValueOnce(mockSieResponse as any);

      const config: ConnectorConfig = { clientId: 'test', clientSecret: 'test' };
      await saveConnectorConfig('Google', config, mockEngineRoot);

      // Should not call PATCH since connector is already enabled
      const patchCalls = vi.mocked(global.fetch).mock.calls.filter(
        call => call[1]?.method === 'PATCH' && call[0].toString().includes('sign-in-exp')
      );
      expect(patchCalls).toHaveLength(0);
    });
  });
});

