import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  loadConfig,
  saveConfig,
  validateConfig,
  maskPassword,
  getConfigPath,
  DEFAULT_CONFIG,
  type OVEConfig
} from '../config.js';

describe('Config Management', () => {
  let tempDir: string;
  let configPath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'ove-cli-test-'));
    configPath = join(tempDir, '.ove-config.json');
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('getConfigPath', () => {
    it('should return correct config path', () => {
      const path = getConfigPath('/test/root');
      expect(path).toBe('/test/root/.ove-config.json');
    });
  });

  describe('loadConfig', () => {
    it('should return default config when file does not exist', () => {
      const config = loadConfig(configPath);
      expect(config).toEqual(DEFAULT_CONFIG);
    });

    it('should load existing config from file', () => {
      const testConfig: OVEConfig = {
        adminUsername: 'testuser',
        adminPassword: 'testpass123',
        initialized: true,
        lastReset: '2025-11-23T10:00:00.000Z'
      };
      
      writeFileSync(configPath, JSON.stringify(testConfig));
      const config = loadConfig(configPath);
      
      expect(config).toEqual(testConfig);
    });

    it('should throw error for invalid JSON', () => {
      writeFileSync(configPath, 'invalid json{]');
      
      expect(() => loadConfig(configPath)).toThrow('Failed to load config');
    });

    it('should handle file read errors', () => {
      const invalidPath = join(tempDir, 'nonexistent', 'config.json');
      
      // Should return default config if file doesn't exist
      const config = loadConfig(invalidPath);
      expect(config).toEqual(DEFAULT_CONFIG);
    });
  });

  describe('saveConfig', () => {
    it('should save config to file', () => {
      const testConfig: OVEConfig = {
        adminUsername: 'testuser',
        adminPassword: 'testpass123',
        initialized: true,
        spaAppId: 'test-app-id'
      };
      
      saveConfig(configPath, testConfig);
      const loaded = loadConfig(configPath);
      
      expect(loaded).toEqual(testConfig);
    });

    it('should format JSON with indentation', () => {
      const testConfig: OVEConfig = {
        adminUsername: 'test',
        adminPassword: 'pass123',
        initialized: false
      };
      
      saveConfig(configPath, testConfig);
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fileContent = require('fs').readFileSync(configPath, 'utf-8');
      
      expect(fileContent).toContain('  "adminUsername"');
      expect(fileContent).toContain('  "initialized"');
    });

    it('should throw error on write failure', () => {
      const invalidPath = '/nonexistent/path/config.json';
      const testConfig: OVEConfig = { ...DEFAULT_CONFIG };
      
      expect(() => saveConfig(invalidPath, testConfig)).toThrow('Failed to save config');
    });
  });

  describe('validateConfig', () => {
    it('should validate correct config', () => {
      const config: Partial<OVEConfig> = {
        adminUsername: 'admin',
        adminPassword: 'password123',
        initialized: true
      };
      
      const result = validateConfig(config);
      
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject empty username', () => {
      const config: Partial<OVEConfig> = {
        adminUsername: ''
      };
      
      const result = validateConfig(config);
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('adminUsername must be a non-empty string');
    });

    it('should reject short password', () => {
      const config: Partial<OVEConfig> = {
        adminPassword: '12345'
      };
      
      const result = validateConfig(config);
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('adminPassword must be at least 6 characters');
    });

    it('should reject invalid initialized type', () => {
      const config: any = {
        initialized: 'true' // Should be boolean
      };
      
      const result = validateConfig(config);
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('initialized must be a boolean');
    });

    it('should collect multiple errors', () => {
      const config: any = {
        adminUsername: '',
        adminPassword: '12',
        initialized: 'yes'
      };
      
      const result = validateConfig(config);
      
      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(3);
    });

    it('should allow partial config validation', () => {
      const config: Partial<OVEConfig> = {
        adminUsername: 'newuser'
      };
      
      const result = validateConfig(config);
      
      expect(result.valid).toBe(true);
    });

    it('should validate empty object', () => {
      const config: Partial<OVEConfig> = {};
      
      const result = validateConfig(config);
      
      expect(result.valid).toBe(true);
    });
  });

  describe('maskPassword', () => {
    it('should mask password with asterisks', () => {
      expect(maskPassword('password')).toBe('********');
    });

    it('should handle short passwords', () => {
      expect(maskPassword('abc')).toBe('***');
    });

    it('should handle long passwords', () => {
      expect(maskPassword('verylongpassword123')).toBe('*******************');
    });

    it('should handle empty string', () => {
      expect(maskPassword('')).toBe('');
    });
  });
});

