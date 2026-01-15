import { describe, it, expect } from 'vitest';
import { validateBlueskyConfig } from '../utils/bluesky-validation.js';

const mapFrom = (values: Record<string, string>) =>
  new Map<string, string>(Object.entries(values));

describe('validateBlueskyConfig', () => {
  const publicEndpoint = 'https://open-verifiable-be.ngrok.app';

  it('detects /client-id endpoint issue and suggests metadata URI', () => {
    const shared = mapFrom({
      BLUESKY_CLIENT_ID: `${publicEndpoint}/client-id`,
      BLUESKY_CLIENT_METADATA_URI: `${publicEndpoint}/.well-known/oauth-client-metadata.json`,
    });

    const result = validateBlueskyConfig(shared, publicEndpoint);

    expect(result.isValid).toBe(false);
    expect(result.issues).toContain(
      'BLUESKY_CLIENT_ID points to text endpoint instead of JSON metadata'
    );
    expect(result.corrections.get('BLUESKY_CLIENT_ID')).toBe(
      `${publicEndpoint}/.well-known/oauth-client-metadata.json`
    );
  });

  it('detects missing JWKS URI for private_key_jwt', () => {
    const shared = mapFrom({
      BLUESKY_CLIENT_ID: `${publicEndpoint}/.well-known/oauth-client-metadata.json`,
      BLUESKY_CLIENT_METADATA_URI: `${publicEndpoint}/.well-known/oauth-client-metadata.json`,
      BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD: 'private_key_jwt',
    });

    const result = validateBlueskyConfig(shared, publicEndpoint);

    expect(result.isValid).toBe(false);
    expect(result.issues).toContain(
      'BLUESKY_JWKS_URI missing (required for private_key_jwt)'
    );
    expect(result.corrections.get('BLUESKY_JWKS_URI')).toBe(
      `${publicEndpoint}/.well-known/jwks.json`
    );
  });

  it('detects client_id/metadata_uri mismatch and aligns client_id', () => {
    const shared = mapFrom({
      BLUESKY_CLIENT_ID: `${publicEndpoint}/foo.json`,
      BLUESKY_CLIENT_METADATA_URI: `${publicEndpoint}/.well-known/oauth-client-metadata.json`,
    });

    const result = validateBlueskyConfig(shared, publicEndpoint);

    expect(result.isValid).toBe(false);
    expect(result.issues).toContain(
      'BLUESKY_CLIENT_ID and BLUESKY_CLIENT_METADATA_URI mismatch'
    );
    expect(result.corrections.get('BLUESKY_CLIENT_ID')).toBe(
      `${publicEndpoint}/.well-known/oauth-client-metadata.json`
    );
  });

  it('detects domain mismatches and rewrites URLs under publicEndpoint origin', () => {
    const shared = mapFrom({
      BLUESKY_CLIENT_ID:
        'https://wrong.example.com/.well-known/oauth-client-metadata.json',
      BLUESKY_CLIENT_METADATA_URI:
        'https://wrong.example.com/.well-known/oauth-client-metadata.json',
      BLUESKY_JWKS_URI: 'https://wrong.example.com/.well-known/jwks.json',
    });

    const result = validateBlueskyConfig(shared, publicEndpoint);

    expect(result.isValid).toBe(false);
    expect(result.issues.some((m) => m.includes('domain mismatch'))).toBe(true);

    const correctedClientId = result.corrections.get('BLUESKY_CLIENT_ID');
    const correctedMetadata = result.corrections.get('BLUESKY_CLIENT_METADATA_URI');
    const correctedJwks = result.corrections.get('BLUESKY_JWKS_URI');

    const expectedOrigin = new URL(publicEndpoint).origin;
    for (const value of [correctedClientId, correctedMetadata, correctedJwks]) {
      if (!value) continue;
      expect(new URL(value).origin).toBe(expectedOrigin);
    }
  });

  it('returns valid with no issues for correct config', () => {
    const shared = mapFrom({
      BLUESKY_CLIENT_ID: `${publicEndpoint}/.well-known/oauth-client-metadata.json`,
      BLUESKY_CLIENT_METADATA_URI: `${publicEndpoint}/.well-known/oauth-client-metadata.json`,
      BLUESKY_JWKS_URI: `${publicEndpoint}/.well-known/jwks.json`,
      BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD: 'private_key_jwt',
    });

    const result = validateBlueskyConfig(shared, publicEndpoint);

    expect(result.isValid).toBe(true);
    expect(result.issues).toHaveLength(0);
    expect(result.corrections.size).toBe(0);
  });
});

















