import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { applyBlueskyDefaults } from '../commands/init.js';

describe('Bluesky configuration defaults and corrections', () => {
  let originalEnv: string | undefined;

  beforeEach(() => {
    originalEnv = process.env.OVE_PUBLIC_ENDPOINT;
    delete process.env.OVE_PUBLIC_ENDPOINT;
  });

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.OVE_PUBLIC_ENDPOINT = originalEnv;
    } else {
      delete process.env.OVE_PUBLIC_ENDPOINT;
    }
  });

  it('returns applied and corrected lists', () => {
    const sharedValues = new Map<string, string>();

    const result = applyBlueskyDefaults(
      sharedValues,
      'https://example.test'
    );

    expect(result).toHaveProperty('applied');
    expect(result).toHaveProperty('corrected');
    expect(Array.isArray(result.applied)).toBe(true);
    expect(Array.isArray(result.corrected)).toBe(true);
  });

  it('defaults BLUESKY_CLIENT_METADATA_URI and BLUESKY_CLIENT_ID based on public endpoint', () => {
    const sharedValues = new Map<string, string>();

    const result = applyBlueskyDefaults(
      sharedValues,
      'https://example.test'
    );

    const metadataUri = sharedValues.get('BLUESKY_CLIENT_METADATA_URI');
    const clientId = sharedValues.get('BLUESKY_CLIENT_ID');

    expect(metadataUri).toBe(
      'https://example.test/.well-known/oauth-client-metadata.json'
    );
    expect(clientId).toBe(metadataUri);
    expect(result.applied).toContain('BLUESKY_CLIENT_METADATA_URI');
    expect(result.applied).toContain('BLUESKY_CLIENT_ID');
  });

  it('uses existing BLUESKY_CLIENT_METADATA_URI when setting default BLUESKY_CLIENT_ID', () => {
    const sharedValues = new Map<string, string>([
      [
        'BLUESKY_CLIENT_METADATA_URI',
        'https://engine.test/.well-known/oauth-client-metadata.json',
      ],
    ]);

    const result = applyBlueskyDefaults(
      sharedValues,
      'https://engine.test'
    );

    expect(sharedValues.get('BLUESKY_CLIENT_ID')).toBe(
      'https://engine.test/.well-known/oauth-client-metadata.json'
    );
    expect(result.applied).toContain('BLUESKY_CLIENT_ID');
  });

  it('preserves valid explicit BLUESKY_CLIENT_ID if already set', () => {
    const sharedValues = new Map<string, string>([
      [
        'BLUESKY_CLIENT_ID',
        'https://engine.test/.well-known/oauth-client-metadata.json',
      ],
      ['BLUESKY_JWKS_URI', 'https://engine.test/.well-known/jwks.json'],
      ['BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD', 'private_key_jwt'],
    ]);

    const result = applyBlueskyDefaults(sharedValues, 'https://engine.test');

    expect(sharedValues.get('BLUESKY_CLIENT_ID')).toBe(
      'https://engine.test/.well-known/oauth-client-metadata.json'
    );
    expect(result.corrected).toHaveLength(0);
  });

  it('falls back to http://localhost:3000 when no public endpoint is provided', () => {
    const sharedValues = new Map<string, string>();

    const result = applyBlueskyDefaults(
      sharedValues,
      'http://localhost:3000'
    );

    expect(sharedValues.get('BLUESKY_CLIENT_METADATA_URI')).toBe(
      'http://localhost:3000/.well-known/oauth-client-metadata.json'
    );
    expect(sharedValues.get('BLUESKY_CLIENT_ID')).toBe(
      'http://localhost:3000/.well-known/oauth-client-metadata.json'
    );
    expect(result.applied).toContain('BLUESKY_CLIENT_METADATA_URI');
    expect(result.applied).toContain('BLUESKY_CLIENT_ID');
  });

  it('detects and corrects /client-id issue', () => {
    const sharedValues = new Map<string, string>([
      ['BLUESKY_CLIENT_ID', 'https://example.test/client-id'],
      [
        'BLUESKY_CLIENT_METADATA_URI',
        'https://example.test/.well-known/oauth-client-metadata.json',
      ],
    ]);

    const result = applyBlueskyDefaults(
      sharedValues,
      'https://example.test'
    );

    expect(result.corrected.length).toBeGreaterThan(0);
    expect(
      result.corrected.some((c) => c.includes('BLUESKY_CLIENT_ID'))
    ).toBe(true);
    expect(sharedValues.get('BLUESKY_CLIENT_ID')).toBe(
      'https://example.test/.well-known/oauth-client-metadata.json'
    );
  });

  it('sets missing JWKS URI and reports as applied', () => {
    const sharedValues = new Map<string, string>([
      [
        'BLUESKY_CLIENT_ID',
        'https://example.test/.well-known/oauth-client-metadata.json',
      ],
      ['BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD', 'private_key_jwt'],
    ]);

    const result = applyBlueskyDefaults(
      sharedValues,
      'https://example.test'
    );

    expect(result.applied).toContain('BLUESKY_JWKS_URI');
    expect(sharedValues.get('BLUESKY_JWKS_URI')).toBe(
      'https://example.test/.well-known/jwks.json'
    );
  });

  it('corrects domain mismatches', () => {
    const sharedValues = new Map<string, string>([
      [
        'BLUESKY_CLIENT_ID',
        'https://wrong.com/.well-known/oauth-client-metadata.json',
      ],
    ]);

    const result = applyBlueskyDefaults(
      sharedValues,
      'https://correct.com'
    );

    expect(
      result.corrected.some((c) => c.includes('BLUESKY_CLIENT_ID'))
    ).toBe(true);
    expect(sharedValues.get('BLUESKY_CLIENT_ID')).toMatch(
      /^https:\/\/correct\.com/
    );
  });
});

