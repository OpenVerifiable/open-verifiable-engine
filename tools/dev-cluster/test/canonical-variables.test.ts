import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { detectLogtoEndpoint, derivePublicLogtoUrl } from '../src/lib/logto-endpoint.js';

describe('Canonical Variables - PUBLIC_LOGTO_DOMAIN Priority', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
    delete process.env.PUBLIC_LOGTO_DOMAIN;
    delete process.env.NGROK_LOGTO_DOMAIN;
    delete process.env.VITE_LOGTO_ENDPOINT;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('PUBLIC_LOGTO_DOMAIN (production canonical)', () => {
    it('should have highest priority over all other variables', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';
      process.env.VITE_LOGTO_ENDPOINT = 'https://vite-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should add https:// prefix if missing', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should preserve https:// prefix if present', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'https://auth.originvault.dev';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should preserve http:// prefix if present', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'http://auth.originvault.dev';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should handle empty string as unset', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = '';
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });

    it('should handle whitespace-only as unset', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = '   ';
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });
  });

  describe('NGROK_LOGTO_DOMAIN (development canonical)', () => {
    it('should be used when PUBLIC_LOGTO_DOMAIN is not set', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });

    it('should be ignored when PUBLIC_LOGTO_DOMAIN is set', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });
  });

  describe('VITE_LOGTO_ENDPOINT (frontend-only fallback)', () => {
    it('should be used when canonical vars are not set', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://vite-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://vite-endpoint.com');
      expect(config.source).toBe('vite');
      expect(config.warnings.some(w => w.includes('VITE_LOGTO_ENDPOINT as a fallback'))).toBe(true);
      expect(config.warnings.some(w => w.includes('Prefer PUBLIC_LOGTO_DOMAIN'))).toBe(true);
    });

    it('should be ignored when PUBLIC_LOGTO_DOMAIN is set', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';
      process.env.VITE_LOGTO_ENDPOINT = 'https://vite-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
      expect(config.warnings.some(w => w.includes('VITE_LOGTO_ENDPOINT'))).toBe(false);
    });

    it('should be ignored when NGROK_LOGTO_DOMAIN is set', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';
      process.env.VITE_LOGTO_ENDPOINT = 'https://vite-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
      expect(config.warnings.some(w => w.includes('VITE_LOGTO_ENDPOINT'))).toBe(false);
    });
  });

  describe('derivePublicLogtoUrl() helper', () => {
    it('should return the endpoint from detectLogtoEndpoint()', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';

      const url = derivePublicLogtoUrl();

      expect(url).toBe('https://auth.originvault.dev');
    });

    it('should return ngrok URL when PUBLIC_LOGTO_DOMAIN not set', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const url = derivePublicLogtoUrl();

      expect(url).toBe('https://test-logto.ngrok.app');
    });

    it('should return fallback when no vars set', () => {
      const url = derivePublicLogtoUrl();

      expect(url).toBe('http://127.0.0.1:3001');
    });
  });

  describe('Priority order verification', () => {
    it('should follow exact priority: PUBLIC > NGROK > VITE > fallback', () => {
      // Test all combinations
      const testCases = [
        {
          env: { PUBLIC_LOGTO_DOMAIN: 'prod.example.com' },
          expected: 'https://prod.example.com',
          source: 'env' as const,
        },
        {
          env: { NGROK_LOGTO_DOMAIN: 'dev.ngrok.app' },
          expected: 'https://dev.ngrok.app',
          source: 'ngrok' as const,
        },
        {
          env: { VITE_LOGTO_ENDPOINT: 'https://vite.example.com' },
          expected: 'https://vite.example.com',
          source: 'vite' as const,
        },
        {
          env: {},
          expected: 'http://127.0.0.1:3001',
          source: 'fallback' as const,
        },
      ];

      for (const testCase of testCases) {
        process.env = { ...originalEnv };
        Object.assign(process.env, testCase.env);
        delete process.env.PUBLIC_LOGTO_DOMAIN;
        delete process.env.NGROK_LOGTO_DOMAIN;
        delete process.env.VITE_LOGTO_ENDPOINT;
        Object.assign(process.env, testCase.env);

        const config = detectLogtoEndpoint();
        expect(config.endpoint).toBe(testCase.expected);
        expect(config.source).toBe(testCase.source);
      }
    });
  });
});

