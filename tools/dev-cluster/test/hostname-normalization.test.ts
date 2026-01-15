import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { detectLogtoEndpoint } from '../src/lib/logto-endpoint.js';

describe('Hostname Normalization - URL Parsing Based Localhost Detection', () => {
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

  describe('Exact hostname matching (not substring)', () => {
    it('should detect localhost as exact hostname and normalize to 127.0.0.1', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.warnings.some(w => w.includes('localhost') && w.includes('hostname'))).toBe(true);
    });

    it('should NOT modify URLs containing "localhost" as substring', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'mylocalhost-proxy.example.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://mylocalhost-proxy.example.com');
      expect(config.warnings.some(w => w.includes('localhost'))).toBe(false);
    });

    it('should NOT modify URLs with localhost in path', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://example.com/localhost-test';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://example.com/localhost-test');
      expect(config.warnings.some(w => w.includes('localhost'))).toBe(false);
    });

    it('should NOT modify URLs with localhost in subdomain', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'localhost-proxy.example.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://localhost-proxy.example.com');
      expect(config.warnings.some(w => w.includes('localhost'))).toBe(false);
    });
  });

  describe('Port preservation', () => {
    it('should preserve port when normalizing localhost', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3002';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3002');
    });

    it('should preserve default HTTP port (80) when normalizing localhost', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:80';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:80');
    });

    it('should preserve default HTTPS port (443) when normalizing localhost', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://localhost:443';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://127.0.0.1:443');
    });

    it('should handle localhost without explicit port', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1');
    });
  });

  describe('Scheme preservation', () => {
    it('should preserve HTTP scheme when normalizing localhost', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001');
    });

    it('should preserve HTTPS scheme when normalizing localhost (with warning)', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://127.0.0.1:3001');
      expect(config.warnings.some(w => w.includes('HTTPS with 127.0.0.1'))).toBe(true);
      expect(config.warnings.some(w => w.includes('local TLS setup'))).toBe(true);
    });
  });

  describe('Path and query preservation', () => {
    it('should preserve path when normalizing localhost', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001/api/callback';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001/api/callback');
    });

    it('should preserve query parameters when normalizing localhost', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001?param=value';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001?param=value');
    });

    it('should preserve both path and query when normalizing localhost', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001/api/callback?code=123&state=abc';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001/api/callback?code=123&state=abc');
    });
  });

  describe('Case sensitivity', () => {
    it('should detect localhost case-insensitively', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://LOCALHOST:3001';

      const config = detectLogtoEndpoint();

      // URL parsing normalizes hostname to lowercase, so this should work
      expect(config.endpoint).toBe('http://127.0.0.1:3001');
    });

    it('should detect LocalHost case-insensitively', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://LocalHost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001');
    });
  });

  describe('Invalid URL handling', () => {
    it('should handle invalid URL format gracefully', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'not-a-valid-url';

      const config = detectLogtoEndpoint();

      expect(config.warnings.some(w => w.includes('Invalid URL format'))).toBe(true);
      // Should still return something
      expect(config.endpoint).toBeDefined();
    });

    it('should handle malformed URLs', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://';

      const config = detectLogtoEndpoint();

      expect(config.warnings.some(w => w.includes('Invalid URL format'))).toBe(true);
    });
  });

  describe('IPv6 localhost', () => {
    it('should NOT normalize IPv6 localhost (::1)', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://[::1]:3001';

      const config = detectLogtoEndpoint();

      // IPv6 localhost should not be normalized (only hostname "localhost")
      expect(config.endpoint).toBe('http://[::1]:3001');
      expect(config.warnings.some(w => w.includes('localhost'))).toBe(false);
    });
  });
});

