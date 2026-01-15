import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { detectLogtoEndpoint } from '../src/lib/logto-endpoint.js';

describe('Endpoint Timing - Canonical Variables Before Services Start', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment
    process.env = { ...originalEnv };
    delete process.env.PUBLIC_LOGTO_DOMAIN;
    delete process.env.NGROK_LOGTO_DOMAIN;
    delete process.env.VITE_LOGTO_ENDPOINT;
    // Note: We never read ENDPOINT - it's only derived in docker-compose.yml
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Endpoint detection timing with canonical variables', () => {
    it('should detect endpoint from PUBLIC_LOGTO_DOMAIN before services start', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';

      // Simulate what happens in run() - detect endpoint first
      const endpointConfig = detectLogtoEndpoint();

      // Verify endpoint is detected correctly
      expect(endpointConfig.endpoint).toBe('https://auth.originvault.dev');
      expect(endpointConfig.source).toBe('env');
    });

    it('should detect endpoint from NGROK_LOGTO_DOMAIN when PUBLIC_LOGTO_DOMAIN not set', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      // Simulate what happens in run() - detect endpoint first
      const endpointConfig = detectLogtoEndpoint();

      // Verify endpoint is detected correctly
      expect(endpointConfig.endpoint).toBe('https://test-logto.ngrok.app');
      expect(endpointConfig.source).toBe('ngrok');
    });

    it('should use VITE_LOGTO_ENDPOINT when canonical vars are not set', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://custom-endpoint.com';

      const endpointConfig = detectLogtoEndpoint();

      expect(endpointConfig.endpoint).toBe('https://custom-endpoint.com');
      expect(endpointConfig.source).toBe('vite');
      expect(endpointConfig.warnings.some(w => w.includes('VITE_LOGTO_ENDPOINT as a fallback'))).toBe(true);
    });

    it('should fallback to 127.0.0.1 when no endpoint env vars are set', () => {
      // No env vars set

      const endpointConfig = detectLogtoEndpoint();

      expect(endpointConfig.endpoint).toBe('http://127.0.0.1:3001');
      expect(endpointConfig.source).toBe('fallback');
      expect(endpointConfig.warnings.some(w => w.includes('No public Logto URL configured'))).toBe(true);
    });

    it('should auto-correct localhost hostname to 127.0.0.1', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001';

      const endpointConfig = detectLogtoEndpoint();

      // Should be auto-corrected to 127.0.0.1
      expect(endpointConfig.endpoint).toBe('http://127.0.0.1:3001');
      expect(endpointConfig.warnings.some(w => w.includes('localhost') && w.includes('hostname'))).toBe(true);
    });
  });

  describe('Execution order', () => {
    it('should detect endpoint from canonical vars before any service operations', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';

      // Simulate the order in run():
      // 1. Detect endpoint FIRST from canonical variables
      const endpointConfig = detectLogtoEndpoint();

      // 2. THEN services would start (docker-compose derives ENDPOINT from canonical vars)
      // Verify endpoint is correctly detected
      expect(endpointConfig.endpoint).toBe('https://auth.originvault.dev');
      expect(endpointConfig.source).toBe('env');
    });

    it('should prioritize PUBLIC_LOGTO_DOMAIN over NGROK_LOGTO_DOMAIN', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const endpointConfig = detectLogtoEndpoint();

      expect(endpointConfig.endpoint).toBe('https://auth.originvault.dev');
      expect(endpointConfig.source).toBe('env');
    });
  });
});

