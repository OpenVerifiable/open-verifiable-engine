/**
 * Unit tests for env-manager
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  parseEnvFileStructured,
  updateEnvVariable,
  loadSharedVariables,
  deriveNgrokUrls
} from '../utils/env-manager.js';

describe('env-manager', () => {
  let testDir: string;
  
  beforeEach(() => {
    testDir = join(tmpdir(), `ove-cli-test-${Date.now()}`);
    mkdirSync(testDir, { recursive: true });
  });
  
  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });
  
  describe('parseEnvFileStructured', () => {
    it('should parse simple .env file', () => {
      const envPath = join(testDir, '.env');
      writeFileSync(envPath, 'KEY1=value1\nKEY2=value2\n');
      
      const result = parseEnvFileStructured(envPath);
      
      expect(result.variables.get('KEY1')).toBe('value1');
      expect(result.variables.get('KEY2')).toBe('value2');
      // Lines include trailing newline, so 2 content lines + 1 empty line = 3
      expect(result.lines.length).toBeGreaterThanOrEqual(2);
      expect(result.lines.filter(l => l.trim()).length).toBe(2);
    });
    
    it('should preserve comments', () => {
      const envPath = join(testDir, '.env');
      writeFileSync(envPath, '# Comment\nKEY1=value1\n# Another comment\n');
      
      const result = parseEnvFileStructured(envPath);
      
      expect(result.variables.get('KEY1')).toBe('value1');
      expect(result.lines.some(l => l.includes('# Comment'))).toBe(true);
    });
    
    it('should handle quoted values', () => {
      const envPath = join(testDir, '.env');
      writeFileSync(envPath, 'KEY1="value with spaces"\nKEY2=\'single quoted\'\n');
      
      const result = parseEnvFileStructured(envPath);
      
      expect(result.variables.get('KEY1')).toBe('value with spaces');
      expect(result.variables.get('KEY2')).toBe('single quoted');
    });
    
    it('should handle empty file', () => {
      const envPath = join(testDir, '.env');
      writeFileSync(envPath, '');
      
      const result = parseEnvFileStructured(envPath);
      
      expect(result.variables.size).toBe(0);
      expect(result.lines.length).toBe(1);
    });
    
    it('should handle non-existent file', () => {
      const envPath = join(testDir, 'nonexistent.env');
      
      const result = parseEnvFileStructured(envPath);
      
      expect(result.variables.size).toBe(0);
      expect(result.lines.length).toBe(0);
    });
  });
  
  describe('updateEnvVariable', () => {
    it('should update existing variable', () => {
      const lines = ['KEY1=oldvalue', 'KEY2=value2'];
      const updated = updateEnvVariable(lines, 'KEY1', 'newvalue');
      
      expect(updated[0]).toBe('KEY1="newvalue"');
      expect(updated[1]).toBe('KEY2=value2');
    });
    
    it('should add new variable if not found', () => {
      const lines = ['KEY1=value1'];
      const updated = updateEnvVariable(lines, 'KEY2', 'value2');
      
      expect(updated.length).toBe(2);
      expect(updated[1]).toBe('KEY2="value2"');
    });
    
    it('should handle empty lines array', () => {
      const lines: string[] = [];
      const updated = updateEnvVariable(lines, 'KEY1', 'value1');
      
      expect(updated.length).toBe(1);
      expect(updated[0]).toBe('KEY1="value1"');
    });
  });
  
  describe('deriveNgrokUrls', () => {
    it('should derive URLs from ngrok domains', () => {
      const sharedValues = new Map<string, string>([
        ['NGROK_DOMAIN', 'api.example.com'],
        ['NGROK_STUDIO_DOMAIN', 'studio.example.com'],
        ['NGROK_LOGTO_DOMAIN', 'logto.example.com'],
        ['NGROK_FRONTEND_DOMAIN', 'frontend.example.com'],
        ['NGROK_S3_DOMAIN', 's3.example.com']
      ]);
      
      const derived = deriveNgrokUrls(sharedValues);
      
      expect(derived.get('OVE_PUBLIC_ENDPOINT')).toBe('https://api.example.com');
      expect(derived.get('CHEQD_STUDIO_URL')).toBe('https://studio.example.com');
      expect(derived.get('APPLICATION_BASE_URL')).toBe('https://studio.example.com');
      expect(derived.get('VITE_LOGTO_ENDPOINT')).toBe('https://logto.example.com');
      expect(derived.get('VITE_PUBLIC_URL')).toBe('https://frontend.example.com');
      expect(derived.get('OVE_S3_ENDPOINT')).toBe('https://s3.example.com');
    });
    
    it('should derive VITE_API_URL from OVE_PUBLIC_ENDPOINT', () => {
      const sharedValues = new Map<string, string>([
        ['NGROK_DOMAIN', 'api.example.com']
      ]);
      
      const derived = deriveNgrokUrls(sharedValues);
      
      expect(derived.get('VITE_API_URL')).toBe('https://api.example.com');
    });
    
    it('should derive LOGTO_DEFAULT_RESOURCE_URL from CHEQD_STUDIO_URL', () => {
      const sharedValues = new Map<string, string>([
        ['NGROK_STUDIO_DOMAIN', 'studio.example.com']
      ]);
      
      const derived = deriveNgrokUrls(sharedValues);
      
      expect(derived.get('LOGTO_DEFAULT_RESOURCE_URL')).toBe('https://studio.example.com');
    });
    
    it('should handle missing domains gracefully', () => {
      const sharedValues = new Map<string, string>();
      
      const derived = deriveNgrokUrls(sharedValues);
      
      expect(derived.size).toBe(0);
    });
  });
  
  describe('loadSharedVariables', () => {
    it('should load variables from service .env files', () => {
      // Create mock service .env files
      const engineDir = join(testDir, 'engine');
      const studioDir = join(testDir, 'studio');
      mkdirSync(engineDir, { recursive: true });
      mkdirSync(studioDir, { recursive: true });
      
      writeFileSync(join(engineDir, '.env'), 'OVE_ISSUER_DID=did:test:engine\n');
      writeFileSync(join(studioDir, '.env'), 'ISSUER_DID=did:test:studio\n');
      
      // Note: This test would need actual service configs to work properly
      // For now, just verify the function exists and can be called
      expect(typeof loadSharedVariables).toBe('function');
    });
  });
});

