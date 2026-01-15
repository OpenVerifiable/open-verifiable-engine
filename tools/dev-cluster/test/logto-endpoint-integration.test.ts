import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { detectLogtoEndpoint } from '../src/lib/logto-endpoint.js';

describe('detectLogtoEndpoint', () => {
  const originalEnv = process.env;
  const cleanEnv = () => {
    const e = { ...originalEnv } as NodeJS.ProcessEnv;
    delete e.PUBLIC_LOGTO_DOMAIN;
    delete e.NGROK_LOGTO_DOMAIN;
    delete e.VITE_LOGTO_ENDPOINT;
    return e;
  };

  beforeEach(() => {
    process.env = cleanEnv();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Priority order', () => {
    it('should prioritize PUBLIC_LOGTO_DOMAIN over NGROK_LOGTO_DOMAIN', () => {
      process.env = {
        ...cleanEnv(),
        PUBLIC_LOGTO_DOMAIN: 'auth.originvault.dev',
        NGROK_LOGTO_DOMAIN: 'test-logto.ngrok.app',
        VITE_LOGTO_ENDPOINT: 'https://vite-endpoint.com',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should prioritize NGROK_LOGTO_DOMAIN over VITE_LOGTO_ENDPOINT', () => {
      process.env = {
        ...cleanEnv(),
        NGROK_LOGTO_DOMAIN: 'test-logto.ngrok.app',
        VITE_LOGTO_ENDPOINT: 'https://vite-endpoint.com',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });

    it('should use VITE_LOGTO_ENDPOINT when higher priority vars are not set', () => {
      process.env = {
        ...cleanEnv(),
        VITE_LOGTO_ENDPOINT: 'https://vite-endpoint.com',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://vite-endpoint.com');
      expect(config.source).toBe('vite');
      expect(config.warnings.some(w => w.includes('VITE_LOGTO_ENDPOINT as a fallback'))).toBe(true);
    });

    it('should fallback to 127.0.0.1 when no env vars are set', () => {
      process.env = { ...cleanEnv() };
      delete process.env.PUBLIC_LOGTO_DOMAIN;
      delete process.env.NGROK_LOGTO_DOMAIN;
      delete process.env.VITE_LOGTO_ENDPOINT;

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.source).toBe('fallback');
      expect(config.warnings.length).toBeGreaterThan(0);
      expect(config.warnings.some(w => w.includes('No public Logto URL configured'))).toBe(true);
    });
  });

  describe('Localhost auto-correction (hostname-only)', () => {
    it('should auto-correct localhost hostname to 127.0.0.1', () => {
      process.env = {
        ...cleanEnv(),
        VITE_LOGTO_ENDPOINT: 'http://localhost:3001',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.warnings.some(w => w.includes('localhost') && w.includes('hostname'))).toBe(true);
    });

    it('should preserve HTTPS scheme when correcting localhost hostname', () => {
      process.env = {
        ...cleanEnv(),
        VITE_LOGTO_ENDPOINT: 'https://localhost:3001',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://127.0.0.1:3001');
      expect(config.warnings.some(w => w.includes('HTTPS with 127.0.0.1'))).toBe(true);
    });

    it('should NOT modify URLs with "localhost" as substring but not hostname', () => {
      process.env = {
        ...cleanEnv(),
        NGROK_LOGTO_DOMAIN: 'mylocalhost-proxy.example.com',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://mylocalhost-proxy.example.com');
      expect(config.warnings.some(w => w.includes('localhost'))).toBe(false);
    });
  });

  describe('URL validation', () => {
    it('should validate endpoint format', () => {
      process.env = {
        ...cleanEnv(),
        VITE_LOGTO_ENDPOINT: 'not-a-valid-url',
      };

      const config = detectLogtoEndpoint();
      // Should still return the value but with a warning
      expect(config.warnings.some(w => w.includes('Invalid URL format'))).toBe(true);
    });

    it('should accept valid HTTP endpoints', () => {
      process.env = {
        ...cleanEnv(),
        VITE_LOGTO_ENDPOINT: 'http://127.0.0.1:3001',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.warnings.filter(w => w.includes('Invalid URL format')).length).toBe(0);
    });

    it('should accept valid HTTPS endpoints', () => {
      process.env = {
        ...cleanEnv(),
        PUBLIC_LOGTO_DOMAIN: 'auth.originvault.dev',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.warnings.filter(w => w.includes('Invalid URL format')).length).toBe(0);
    });
  });

  describe('PUBLIC_LOGTO_DOMAIN handling', () => {
    it('should add https:// prefix if not present', () => {
      process.env = {
        ...cleanEnv(),
        PUBLIC_LOGTO_DOMAIN: 'auth.originvault.dev',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should preserve https:// prefix if present', () => {
      process.env = {
        ...cleanEnv(),
        PUBLIC_LOGTO_DOMAIN: 'https://auth.originvault.dev',
      };

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });
  });

  describe('NGROK_LOGTO_DOMAIN handling', () => {
    it('should add https:// prefix if not present', () => {
      process.env = {
        ...originalEnv,
        NGROK_LOGTO_DOMAIN: 'test-logto.ngrok.app',
      };
      delete process.env.PUBLIC_LOGTO_DOMAIN;

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });

    it('should preserve http:// prefix if present', () => {
      process.env = {
        ...originalEnv,
        NGROK_LOGTO_DOMAIN: 'http://test-logto.ngrok.app',
      };
      delete process.env.PUBLIC_LOGTO_DOMAIN;

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('http://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });

    it('should preserve https:// prefix if present', () => {
      process.env = {
        ...originalEnv,
        NGROK_LOGTO_DOMAIN: 'https://test-logto.ngrok.app',
      };
      delete process.env.PUBLIC_LOGTO_DOMAIN;

      const config = detectLogtoEndpoint();
      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });
  });
});

