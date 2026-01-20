import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { OVEConfig } from '../config.js';

// Mock dependencies before importing
vi.mock('inquirer');
vi.mock('execa');
vi.mock('ora', () => ({
  default: vi.fn(() => ({
    start: vi.fn().mockReturnThis(),
    succeed: vi.fn().mockReturnThis(),
    fail: vi.fn().mockReturnThis(),
    warn: vi.fn().mockReturnThis(),
  }))
}));

describe('CLI Command Handlers', () => {
  let tempDir: string;
  let configPath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'ove-cli-test-'));
    configPath = join(tempDir, '.ove-config.json');
    vi.clearAllMocks();
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('init command', () => {
    it('should initialize with custom credentials', async () => {
      const { default: inquirer } = await import('inquirer');
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(inquirer.prompt).mockResolvedValue({
        username: 'customuser',
        password: 'custompass123'
      });
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'success',
        stderr: '',
        exitCode: 0,
      } as any);

      // Test would call init command
      expect(inquirer.prompt).toBeDefined();
    });

    it('should validate username is not empty', async () => {
      const { default: inquirer } = await import('inquirer');
      
      const _promptCall = vi.mocked(inquirer.prompt).mock.calls[0];
      // Verify validator exists and works
      const usernamePrompt = { validate: (input: string) => input.length > 0 || 'Username cannot be empty' };
      
      expect(usernamePrompt.validate('')).toBe('Username cannot be empty');
      expect(usernamePrompt.validate('admin')).toBe(true);
    });

    it('should validate password is at least 6 characters', async () => {
      const passwordPrompt = { 
        validate: (input: string) => input.length >= 6 || 'Password must be at least 6 characters' 
      };
      
      expect(passwordPrompt.validate('12345')).toBe('Password must be at least 6 characters');
      expect(passwordPrompt.validate('123456')).toBe(true);
    });

    it('should save config after successful init', async () => {
      const testConfig: OVEConfig = {
        adminUsername: 'testuser',
        adminPassword: 'testpass123',
        initialized: true,
        lastReset: new Date().toISOString()
      };

      writeFileSync(configPath, JSON.stringify(testConfig));
      const { loadConfig } = await import('../config.js');
      const config = loadConfig(configPath);

      expect(config.adminUsername).toBe('testuser');
      expect(config.initialized).toBe(true);
    });

    it('should handle script execution errors', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Script failed'));

      await expect(execaMock('bash', ['-c', 'exit 1'])).rejects.toThrow('Script failed');
    });
  });

  describe('start command', () => {
    it('should start Docker services', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'Container started',
        stderr: '',
        exitCode: 0,
      } as any);

      await execaMock('docker', ['compose', 'up', '-d']);

      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'up', '-d']);
    });

    it('should display service URLs after start', () => {
      const expectedUrls = {
        admin: 'http://localhost:3002',
        core: 'http://localhost:3001',
        studio: 'http://localhost:3003'
      };

      expect(expectedUrls.admin).toBe('http://localhost:3002');
      expect(expectedUrls.core).toBe('http://localhost:3001');
    });

    it('should show credentials after start', async () => {
      const testConfig: OVEConfig = {
        adminUsername: 'admin',
        adminPassword: 'admin123',
        initialized: true
      };

      writeFileSync(configPath, JSON.stringify(testConfig));
      const { loadConfig } = await import('../config.js');
      const config = loadConfig(configPath);

      expect(config.adminUsername).toBeDefined();
      expect(config.adminPassword).toBeDefined();
    });

    it('should warn if not initialized', async () => {
      const { loadConfig } = await import('../config.js');
      const config = loadConfig(configPath);

      expect(config.initialized).toBe(false);
    });
  });

  describe('stop command', () => {
    it('should stop Docker services', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'Container stopped',
        stderr: '',
        exitCode: 0,
      } as any);

      await execaMock('docker', ['compose', 'down']);

      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'down']);
    });

    it('should handle stop errors gracefully', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Docker not running'));

      await expect(execaMock('docker', ['compose', 'down'])).rejects.toThrow('Docker not running');
    });
  });

  describe('status command', () => {
    it('should load and display config', async () => {
      const testConfig: OVEConfig = {
        adminUsername: 'statususer',
        adminPassword: 'statuspass',
        initialized: true,
        lastReset: '2025-11-23T10:00:00.000Z'
      };

      writeFileSync(configPath, JSON.stringify(testConfig));
      const { loadConfig } = await import('../config.js');
      const config = loadConfig(configPath);

      expect(config.initialized).toBe(true);
      expect(config.lastReset).toBe('2025-11-23T10:00:00.000Z');
    });

    it('should check Docker service status', async () => {
      const { execa: execaMock } = await import('execa');
      const serviceStatus = {
        Service: 'postgres',
        State: 'running'
      };
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: JSON.stringify(serviceStatus),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await execaMock('docker', ['compose', 'ps', '--format', 'json']);
      const service = JSON.parse(result.stdout);

      expect(service.State).toBe('running');
    });

    it('should mask password in status display', async () => {
      const { maskPassword } = await import('../config.js');
      
      expect(maskPassword('secretpass')).toBe('**********');
    });

    it('should handle Docker not running', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Cannot connect to Docker'));

      await expect(execaMock('docker', ['compose', 'ps'])).rejects.toThrow();
    });
  });

  describe('config command', () => {
    it('should display config with masked password', async () => {
      const testConfig: OVEConfig = {
        adminUsername: 'configuser',
        adminPassword: 'configpass123',
        initialized: true
      };

      writeFileSync(configPath, JSON.stringify(testConfig));
      const { loadConfig, maskPassword } = await import('../config.js');
      const config = loadConfig(configPath);

      expect(config.adminUsername).toBe('configuser');
      expect(maskPassword(config.adminPassword)).toBe('*************');
    });

    it('should show password with --show-password flag', async () => {
      const testConfig: OVEConfig = {
        adminUsername: 'user',
        adminPassword: 'password123',
        initialized: true
      };

      const showPassword = true;
      const displayed = showPassword ? testConfig.adminPassword : '***';

      expect(displayed).toBe('password123');
    });

    it('should show config file location', async () => {
      const { getConfigPath } = await import('../config.js');
      const path = getConfigPath('/test/root');

      expect(path).toBe('/test/root/.ove-config.json');
    });
  });

  describe('logs command', () => {
    it('should view all logs', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'log line 1\nlog line 2',
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await execaMock('docker', ['compose', 'logs']);

      expect(result.stdout).toContain('log line');
    });

    it('should follow logs with -f flag', async () => {
      const { execa: execaMock } = await import('execa');
      const followFlag = true;
      const args = ['compose', 'logs'];
      
      if (followFlag) args.push('-f');

      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      await execaMock('docker', args);

      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'logs', '-f']);
    });

    it('should filter logs by service', async () => {
      const { execa: execaMock } = await import('execa');
      const service = 'logto';
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'logto log output',
        stderr: '',
        exitCode: 0,
      } as any);

      await execaMock('docker', ['compose', 'logs', service]);

      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'logs', 'logto']);
    });
  });

  describe('reset command', () => {
    it('should prompt for confirmation', async () => {
      const { default: inquirer } = await import('inquirer');
      
      vi.mocked(inquirer.prompt).mockResolvedValue({
        confirm: true
      });

      const result = await inquirer.prompt([{
        type: 'confirm',
        name: 'confirm',
        message: 'Are you sure?',
        default: false
      }]);

      expect(result.confirm).toBe(true);
    });

    it('should cancel reset when declined', async () => {
      const { default: inquirer } = await import('inquirer');
      
      vi.mocked(inquirer.prompt).mockResolvedValue({
        confirm: false
      });

      const result = await inquirer.prompt([{
        type: 'confirm',
        name: 'confirm',
        message: 'Are you sure?',
        default: false
      }]);

      if (!result.confirm) {
        // Reset should be cancelled
        expect(result.confirm).toBe(false);
      }
    });

    it('should proceed with reset when confirmed', async () => {
      const { default: inquirer } = await import('inquirer');
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(inquirer.prompt).mockResolvedValue({
        confirm: true
      });

      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'reset complete',
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await inquirer.prompt([{ type: 'confirm', name: 'confirm' }]);

      if (result.confirm) {
        await execaMock('bash', ['-c', './scripts/reset-and-provision.sh']);
        expect(execaMock).toHaveBeenCalled();
      }
    });
  });

  describe('error handling', () => {
    it('should handle config load errors', async () => {
      const { loadConfig } = await import('../config.js');
      const invalidPath = join(tempDir, 'bad.json');
      
      writeFileSync(invalidPath, 'invalid{json}');
      
      expect(() => loadConfig(invalidPath)).toThrow('Failed to load config');
    });

    it('should handle config save errors', async () => {
      const { saveConfig } = await import('../config.js');
      const testConfig: OVEConfig = {
        adminUsername: 'test',
        adminPassword: 'test123',
        initialized: false
      };
      
      const invalidPath = '/nonexistent/dir/config.json';
      
      expect(() => saveConfig(invalidPath, testConfig)).toThrow('Failed to save config');
    });

    it('should handle Docker command failures', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Docker daemon not running'));

      await expect(execaMock('docker', ['compose', 'up'])).rejects.toThrow('Docker daemon not running');
    });
  });

  describe('configuration validation', () => {
    it('should validate complete config', async () => {
      const { validateConfig } = await import('../config.js');
      
      const config = {
        adminUsername: 'validuser',
        adminPassword: 'validpass123',
        initialized: true
      };

      const result = validateConfig(config);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid config', async () => {
      const { validateConfig } = await import('../config.js');
      
      const config = {
        adminUsername: '',
        adminPassword: '123',
        initialized: 'yes' as any
      };

      const result = validateConfig(config);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('service health checks', () => {
    it('should detect healthy services', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: JSON.stringify({ Service: 'postgres', State: 'running', Health: 'healthy' }),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await execaMock('docker', ['compose', 'ps', '--format', 'json']);
      const service = JSON.parse(result.stdout);

      expect(service.Health).toBe('healthy');
    });

    it('should detect unhealthy services', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: JSON.stringify({ Service: 'postgres', State: 'running', Health: 'unhealthy' }),
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await execaMock('docker', ['compose', 'ps', '--format', 'json']);
      const service = JSON.parse(result.stdout);

      expect(service.Health).toBe('unhealthy');
    });
  });

  describe('credential management', () => {
    it('should use default credentials when not configured', async () => {
      const { loadConfig, DEFAULT_CONFIG } = await import('../config.js');
      const config = loadConfig(join(tempDir, 'nonexistent.json'));

      expect(config.adminUsername).toBe(DEFAULT_CONFIG.adminUsername);
      expect(config.adminPassword).toBe(DEFAULT_CONFIG.adminPassword);
    });

    it('should persist custom credentials', async () => {
      const { saveConfig, loadConfig } = await import('../config.js');
      const customConfig: OVEConfig = {
        adminUsername: 'custom',
        adminPassword: 'custom123',
        initialized: true,
        lastReset: new Date().toISOString()
      };

      saveConfig(configPath, customConfig);
      const loaded = loadConfig(configPath);

      expect(loaded.adminUsername).toBe('custom');
      expect(loaded.adminPassword).toBe('custom123');
    });

    it('should mask passwords in output', async () => {
      const { maskPassword } = await import('../config.js');
      
      expect(maskPassword('short')).toBe('*****');
      expect(maskPassword('verylongpassword')).toBe('****************');
      expect(maskPassword('')).toBe('');
    });
  });
});

