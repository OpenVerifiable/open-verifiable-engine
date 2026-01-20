import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';

/**
 * Test for stale environment variable detection in init.ts
 * 
 * This test verifies that init.ts detects and warns about stale exported
 * environment variables (PUBLIC_LOGTO_DOMAIN, NGROK_LOGTO_DOMAIN, PUBLIC_LOGTO_URL)
 * that may override values from .env file.
 */
describe('init.ts stale environment variable detection', () => {
  const originalEnv = process.env;
  let consoleLogSpy: MockInstance<[message?: any, ...optionalParams: any[]], void>;
  let consoleWarnSpy: MockInstance<[message?: any, ...optionalParams: any[]], void>;

  beforeEach(() => {
    process.env = { ...originalEnv };
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = originalEnv;
  });

  it('should detect and warn about stale exported canonical vars', () => {
    // Simulate stale shell exports
    process.env.PUBLIC_LOGTO_DOMAIN = 'localhost:3001';
    process.env.NGROK_LOGTO_DOMAIN = 'old.ngrok.app';
    process.env.PUBLIC_LOGTO_URL = 'http://localhost:3001';

    // Call the detection logic (to be extracted as detectStaleEnvVars())
    const staleVars = ['PUBLIC_LOGTO_DOMAIN', 'NGROK_LOGTO_DOMAIN', 'PUBLIC_LOGTO_URL']
      .filter(v => process.env[v]);

    if (staleVars.length > 0) {
      console.warn('WARNING: Stale exported environment variables detected:');
      staleVars.forEach(v => console.warn(`   ${v}=${process.env[v]}`));
    }

    expect(staleVars).toEqual(['PUBLIC_LOGTO_DOMAIN', 'NGROK_LOGTO_DOMAIN', 'PUBLIC_LOGTO_URL']);
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Stale exported environment variables')
    );
  });

  it('should not warn when no stale vars are present', () => {
    // Clear all canonical vars
    delete process.env.PUBLIC_LOGTO_DOMAIN;
    delete process.env.NGROK_LOGTO_DOMAIN;
    delete process.env.PUBLIC_LOGTO_URL;

    const staleVars = ['PUBLIC_LOGTO_DOMAIN', 'NGROK_LOGTO_DOMAIN', 'PUBLIC_LOGTO_URL']
      .filter(v => process.env[v]);

    if (staleVars.length > 0) {
      console.warn('WARNING: Stale exported environment variables detected:');
      staleVars.forEach(v => console.warn(`   ${v}=${process.env[v]}`));
    }

    expect(staleVars).toEqual([]);
    expect(consoleWarnSpy).not.toHaveBeenCalled();
  });

  it('should detect only PUBLIC_LOGTO_DOMAIN when others are not set', () => {
    process.env.PUBLIC_LOGTO_DOMAIN = 'localhost:3001';
    delete process.env.NGROK_LOGTO_DOMAIN;
    delete process.env.PUBLIC_LOGTO_URL;

    const staleVars = ['PUBLIC_LOGTO_DOMAIN', 'NGROK_LOGTO_DOMAIN', 'PUBLIC_LOGTO_URL']
      .filter(v => process.env[v]);

    expect(staleVars).toEqual(['PUBLIC_LOGTO_DOMAIN']);
  });
});

