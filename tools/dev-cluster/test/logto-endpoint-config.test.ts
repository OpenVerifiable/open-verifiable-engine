import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Import the function we're testing (will fail until we create it)
import { detectLogtoEndpoint, type EndpointConfig } from '../src/lib/logto-endpoint.js';

describe('detectLogtoEndpoint', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment variables before each test
    vi.resetModules();
    process.env = { ...originalEnv };
    // Clear the specific env vars we're testing
    delete process.env.PUBLIC_LOGTO_DOMAIN;
    delete process.env.NGROK_LOGTO_DOMAIN;
    delete process.env.VITE_LOGTO_ENDPOINT;
    // Note: We never read ENDPOINT - it's only derived in docker-compose.yml
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Priority order', () => {
    it('should prioritize PUBLIC_LOGTO_DOMAIN over NGROK_LOGTO_DOMAIN', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should prioritize PUBLIC_LOGTO_DOMAIN over VITE_LOGTO_ENDPOINT', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';
      process.env.VITE_LOGTO_ENDPOINT = 'https://custom-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should prioritize NGROK_LOGTO_DOMAIN over VITE_LOGTO_ENDPOINT', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });

    it('should use VITE_LOGTO_ENDPOINT when neither PUBLIC_LOGTO_DOMAIN nor NGROK_LOGTO_DOMAIN is set', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://custom-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://custom-endpoint.com');
      expect(config.source).toBe('vite');
      expect(config.warnings.some(w => w.includes('VITE_LOGTO_ENDPOINT as a fallback'))).toBe(true);
    });

    it('should fallback to 127.0.0.1:3001 when no env vars are set', () => {
      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.source).toBe('fallback');
      expect(config.warnings.length).toBeGreaterThan(0);
      expect(config.warnings.some(w => w.includes('No public Logto URL configured'))).toBe(true);
      expect(config.warnings.some(w => w.includes('External OAuth providers'))).toBe(true);
    });
  });

  describe('URL format normalization', () => {
    it('should add https:// prefix to PUBLIC_LOGTO_DOMAIN if missing', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should preserve https:// prefix if already present in PUBLIC_LOGTO_DOMAIN', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'https://auth.originvault.dev';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://auth.originvault.dev');
      expect(config.source).toBe('env');
    });

    it('should add https:// prefix to NGROK_LOGTO_DOMAIN if missing', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
    });

    it('should preserve https:// prefix if already present in NGROK_LOGTO_DOMAIN', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'https://test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
    });

    it('should preserve http:// prefix if present in VITE_LOGTO_ENDPOINT', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001'); // Should auto-correct localhost
    });

    it('should preserve https:// prefix if present in VITE_LOGTO_ENDPOINT', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://custom-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://custom-endpoint.com');
    });
  });

  describe('localhost detection and auto-correction (hostname-only)', () => {
    it('should detect localhost hostname in NGROK_LOGTO_DOMAIN and auto-correct to 127.0.0.1', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'http://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.warnings.some(w => w.includes('localhost') && w.includes('hostname'))).toBe(true);
      expect(config.warnings.some(w => w.includes('Some OAuth providers reject'))).toBe(true);
    });

    it('should detect localhost hostname in VITE_LOGTO_ENDPOINT and auto-correct to 127.0.0.1', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.warnings.some(w => w.includes('localhost') && w.includes('hostname'))).toBe(true);
    });

    it('should preserve port when correcting localhost', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3002';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3002');
    });

    it('should handle localhost without port', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1');
    });

    it('should warn about HTTPS with 127.0.0.1', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://127.0.0.1:3001');
      expect(config.warnings.some(w => w.includes('HTTPS with 127.0.0.1'))).toBe(true);
    });

    it('should NOT modify URLs that contain "localhost" as substring but not hostname', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'mylocalhost-proxy.example.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://mylocalhost-proxy.example.com');
      expect(config.warnings.some(w => w.includes('localhost'))).toBe(false);
    });

    it('should not modify URLs that do not contain localhost', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.warnings.some(w => w.includes('localhost'))).toBe(false);
    });
  });

  describe('Edge cases', () => {
    it('should handle empty string in PUBLIC_LOGTO_DOMAIN', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = '';
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://test-logto.ngrok.app');
      expect(config.source).toBe('ngrok');
    });

    it('should handle empty string in NGROK_LOGTO_DOMAIN', () => {
      process.env.NGROK_LOGTO_DOMAIN = '';
      process.env.VITE_LOGTO_ENDPOINT = 'https://custom-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://custom-endpoint.com');
      expect(config.source).toBe('vite');
    });

    it('should handle empty string in VITE_LOGTO_ENDPOINT', () => {
      process.env.VITE_LOGTO_ENDPOINT = '';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('http://127.0.0.1:3001');
      expect(config.source).toBe('fallback');
    });

    it('should handle whitespace-only values', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = '   ';
      process.env.NGROK_LOGTO_DOMAIN = '   ';
      process.env.VITE_LOGTO_ENDPOINT = 'https://custom-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.endpoint).toBe('https://custom-endpoint.com');
      expect(config.source).toBe('vite');
    });

    it('should handle invalid URL format gracefully', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'not-a-valid-url';

      const config = detectLogtoEndpoint();

      // Should still return something, even if invalid
      expect(config.endpoint).toBeDefined();
      expect(config.warnings.some(w => w.includes('Invalid URL format'))).toBe(true);
    });
  });

  describe('Internal ENDPOINT derivation', () => {
    it('should never return ngrok URL for ENDPOINT (internal only)', async () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test.ngrok.app';
      process.env.PUBLIC_LOGTO_DOMAIN = 'https://auth.originvault.dev';
      
      // Import the new function (will fail until we create it)
      const { deriveLogtoInternalEndpoint } = await import('../src/lib/logto-endpoint.js');
      
      const endpoint = deriveLogtoInternalEndpoint();
      
      expect(endpoint).toBe('http://localhost:3001');
      expect(endpoint).not.toContain('ngrok');
      expect(endpoint).not.toContain('originvault');
      expect(endpoint).not.toContain('https');
    });

    it('should always return localhost even when no public domain is set', async () => {
      delete process.env.NGROK_LOGTO_DOMAIN;
      delete process.env.PUBLIC_LOGTO_DOMAIN;
      
      const { deriveLogtoInternalEndpoint } = await import('../src/lib/logto-endpoint.js');
      
      const endpoint = deriveLogtoInternalEndpoint();
      
      expect(endpoint).toBe('http://localhost:3001');
    });
  });

  describe('Warnings', () => {
    it('should include warning when using fallback', () => {
      const config = detectLogtoEndpoint();

      expect(config.warnings.length).toBeGreaterThan(0);
      expect(config.warnings.some(w => w.includes('No public Logto URL configured'))).toBe(true);
      expect(config.warnings.some(w => w.includes('External OAuth providers'))).toBe(true);
    });

    it('should include warning when using VITE_LOGTO_ENDPOINT as fallback', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'https://custom-endpoint.com';

      const config = detectLogtoEndpoint();

      expect(config.warnings.some(w => w.includes('VITE_LOGTO_ENDPOINT as a fallback'))).toBe(true);
      expect(config.warnings.some(w => w.includes('Prefer PUBLIC_LOGTO_DOMAIN'))).toBe(true);
    });

    it('should include warning when localhost hostname is detected', () => {
      process.env.VITE_LOGTO_ENDPOINT = 'http://localhost:3001';

      const config = detectLogtoEndpoint();

      expect(config.warnings.some(w => w.includes('localhost') && w.includes('hostname'))).toBe(true);
      expect(config.warnings.some(w => w.includes('Some OAuth providers reject'))).toBe(true);
    });

    it('should not include warnings for valid production domains', () => {
      process.env.PUBLIC_LOGTO_DOMAIN = 'auth.originvault.dev';

      const config = detectLogtoEndpoint();

      expect(config.warnings.length).toBe(0);
    });

    it('should not include warnings for valid ngrok domains', () => {
      process.env.NGROK_LOGTO_DOMAIN = 'test-logto.ngrok.app';

      const config = detectLogtoEndpoint();

      expect(config.warnings.length).toBe(0);
    });
  });
});

