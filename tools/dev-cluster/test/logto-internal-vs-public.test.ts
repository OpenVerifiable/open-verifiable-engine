import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Regression test for ENDPOINT architecture.
 *
 * This test verifies the critical invariant:
 * - Logto container ENDPOINT must be the public URL (for OIDC discovery + OAuth callbacks)
 * - ADMIN_ENDPOINT stays localhost for local admin console access
 */
describe('ENDPOINT vs Public Issuer Separation', () => {
  const originalEnv = process.env;
  const composeFile = join(__dirname, '../docker-compose.yml');

  beforeEach(() => {
    process.env = { ...originalEnv };
    vi.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('docker-compose.yml configuration', () => {
    it('should derive ENDPOINT from canonical domain vars', () => {
      const composeContent = readFileSync(composeFile, 'utf-8');
      
      expect(composeContent).toMatch(
        /ENDPOINT:\s*https:\/\/\$\{PUBLIC_LOGTO_DOMAIN:-\$\{NGROK_LOGTO_DOMAIN:-localhost:3001\}\}/
      );
    });

    it('should have hardcoded localhost for ADMIN_ENDPOINT', () => {
      const composeContent = readFileSync(composeFile, 'utf-8');
      
      // ADMIN_ENDPOINT should also be hardcoded
      expect(composeContent).toMatch(/ADMIN_ENDPOINT:\s*http:\/\/localhost:3002/);
    });
  });

  describe('Validation for external OAuth', () => {
    it('should warn if Bluesky enabled with localhost public URL', async () => {
      process.env.BLUESKY_CLIENT_ID = 'test-client-id';
      process.env.PUBLIC_LOGTO_DOMAIN = '';
      process.env.NGROK_LOGTO_DOMAIN = '';
      
      const { validatePublicOriginForOAuth } = await import('../src/lib/logto-endpoint.js');
      
      const publicOrigin = 'http://localhost:3001'; // loopback
      const oauthEnabled = true;
      
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      validatePublicOriginForOAuth(publicOrigin, oauthEnabled);
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it('should pass validation if Bluesky enabled with ngrok URL', async () => {
      process.env.BLUESKY_CLIENT_ID = 'test-client-id';
      process.env.NGROK_LOGTO_DOMAIN = 'https://test.ngrok.app';
      
      const { validatePublicOriginForOAuth } = await import('../src/lib/logto-endpoint.js');
      
      const publicOrigin = 'https://test.ngrok.app';
      const oauthEnabled = true;
      
      // Should not throw
      expect(() => {
        validatePublicOriginForOAuth(publicOrigin, oauthEnabled);
      }).not.toThrow();
    });

    it('should pass validation if no external OAuth enabled', async () => {
      delete process.env.BLUESKY_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_ID;
      
      const { validatePublicOriginForOAuth } = await import('../src/lib/logto-endpoint.js');
      
      const publicOrigin = 'http://localhost:3001'; // loopback is OK if no external OAuth
      const oauthEnabled = false;
      
      // Should not throw
      expect(() => {
        validatePublicOriginForOAuth(publicOrigin, oauthEnabled);
      }).not.toThrow();
    });
  });

  describe('Invariant enforcement', () => {
    it('should verify public URL is derived from canonical variables', async () => {
      process.env.NGROK_LOGTO_DOMAIN = 'https://test.ngrok.app';
      
      const { derivePublicLogtoUrl } = await import('../src/lib/logto-endpoint.js');
      
      const publicUrl = derivePublicLogtoUrl();
      
      // Should use ngrok URL for public
      expect(publicUrl).toBe('https://test.ngrok.app');
      expect(publicUrl).not.toContain('localhost');
    });
  });
});

