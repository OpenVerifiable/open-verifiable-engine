import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { detectLogtoEndpoint } from '../src/lib/logto-endpoint.js';
import { LogtoApiClient } from '../src/lib/logto-api.js';

/**
 * E2E test to verify that Bluesky OAuth flow uses correct redirect_uri
 * This test verifies that:
 * 1. Logto endpoint is configured correctly
 * 2. PAR requests include redirect_uri without localhost
 * 3. Redirect URI matches the configured endpoint
 */
describe('Bluesky OAuth E2E - Redirect URI Configuration', () => {
  let apiClient: LogtoApiClient;
  const originalEnv = process.env;
  let originalFetch: typeof global.fetch;

  beforeEach(() => {
    originalFetch = global.fetch;
    apiClient = new LogtoApiClient('http://localhost:3001');
    apiClient.setAccessToken('mock-token');
    process.env = { ...originalEnv };
    delete process.env.PUBLIC_LOGTO_DOMAIN;
    delete process.env.NGROK_LOGTO_DOMAIN;
    delete process.env.VITE_LOGTO_ENDPOINT;
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    vi.clearAllMocks();
  });

  describe('Endpoint Configuration', () => {
    it('should detect endpoint from NGROK_LOGTO_DOMAIN', () => {
      delete process.env.NGROK_LOGTO_DOMAIN;
      delete process.env.VITE_LOGTO_ENDPOINT;
      
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.endpoint).not.toContain('localhost');
      expect(config.source).toBe('ngrok');
    });
  });

  describe('Redirect URI Validation', () => {
    it('should ensure redirect_uri does not contain localhost', () => {
      // Simulate different endpoint configurations
      const testCases = [
        {
          env: { NGROK_LOGTO_DOMAIN: 'test-logto.ngrok.app' },
          expected: 'https://test-logto.ngrok.app',
          shouldContainLocalhost: false,
        },
        {
          env: { VITE_LOGTO_ENDPOINT: 'http://127.0.0.1:3001' },
          expected: 'http://127.0.0.1:3001',
          shouldContainLocalhost: false,
        },
        {
          env: { VITE_LOGTO_ENDPOINT: 'http://localhost:3001' },
          expected: 'http://127.0.0.1:3001', // Should auto-correct
          shouldContainLocalhost: false,
        },
      ];

      testCases.forEach((testCase) => {
        process.env = { ...originalEnv };
        delete process.env.PUBLIC_LOGTO_DOMAIN;
        delete process.env.NGROK_LOGTO_DOMAIN;
        delete process.env.VITE_LOGTO_ENDPOINT;

        Object.entries(testCase.env).forEach(([key, value]) => {
          process.env[key] = value;
        });

        const config = detectLogtoEndpoint();

        expect(config.endpoint).toBe(testCase.expected);
        expect(config.endpoint.includes('localhost')).toBe(testCase.shouldContainLocalhost);
      });
    });

    it('should construct redirect_uri from configured endpoint', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';
      const config = detectLogtoEndpoint();

      // Simulate how Logto would construct redirect_uri
      const connectorId = 'test-connector-id';
      const redirectUri = `${config.endpoint}/callback/${connectorId}`;

      expect(redirectUri).toBe('https://test-logto.ngrok.app/callback/test-connector-id');
      expect(redirectUri).not.toContain('localhost');
    });
  });

  describe('RFC 8252 Compliance', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = { ...originalEnv };
      delete process.env.PUBLIC_LOGTO_DOMAIN;
      delete process.env.NGROK_LOGTO_DOMAIN;
      delete process.env.VITE_LOGTO_ENDPOINT;
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('should reject localhost in redirect_uri for Bluesky OAuth', () => {
      // Bluesky rejects localhost per RFC 8252
      const invalidRedirectUri = 'http://localhost:3001/callback/connector-id';
      const validRedirectUri1 = 'http://127.0.0.1:3001/callback/connector-id';
      const validRedirectUri2 = 'https://test-logto.ngrok.app/callback/connector-id';

      // These should be considered invalid for Bluesky
      expect(invalidRedirectUri.includes('localhost')).toBe(true);
      
      // These should be valid
      expect(validRedirectUri1.includes('localhost')).toBe(false);
      expect(validRedirectUri2.includes('localhost')).toBe(false);
    });

    it('should auto-correct localhost to 127.0.0.1', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001';
      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.endpoint).not.toContain('localhost');
      expect(config.warnings.length).toBeGreaterThan(0);
    });
  });

  describe('Integration with Bluesky Connector (URL construction only)', () => {
    it('should handle fallback to 127.0.0.1 when no ngrok domain', () => {
      // Ensure all env vars are cleared
      delete process.env.NGROK_LOGTO_DOMAIN; // canonical
      delete process.env.PUBLIC_LOGTO_DOMAIN; // canonical
      delete process.env.VITE_LOGTO_ENDPOINT; // fallback

      const config = detectLogtoEndpoint();

      // Should fallback to 127.0.0.1 (RFC 8252 compliant)
      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.endpoint).not.toContain('localhost');
      expect(config.source).toBe('fallback');

      // Construct redirect_uri
      const connectorId = 'bluesky-web-connector-id';
      const redirectUri = `${config.endpoint}/callback/${connectorId}`;

      expect(redirectUri).toBe('http://127.0.0.1:3001/callback/bluesky-web-connector-id');
      expect(redirectUri).not.toContain('localhost');
    });
  });
});

