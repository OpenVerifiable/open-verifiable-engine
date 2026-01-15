import { describe, it, expect, vi, beforeEach } from 'vitest';

const execSyncMock = vi.fn();

vi.mock('child_process', () => ({
  execSync: execSyncMock,
}));

describe('syncBlueskyConfigToVault', () => {
  beforeEach(() => {
    execSyncMock.mockReset();
  });

  it('writes all Bluesky keys to Vault', async () => {
    const { syncBlueskyConfigToVault } = await import('../utils/vault-sync.js');

    const sharedValues = new Map<string, string>([
      [
        'BLUESKY_CLIENT_ID',
        'https://example.com/.well-known/oauth-client-metadata.json',
      ],
      [
        'BLUESKY_CLIENT_METADATA_URI',
        'https://example.com/.well-known/oauth-client-metadata.json',
      ],
      ['BLUESKY_JWKS_URI', 'https://example.com/.well-known/jwks.json'],
      ['BLUESKY_SCOPE', 'atproto transition:generic'],
      ['BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD', 'private_key_jwt'],
      ['OTHER_KEY', 'ignored'],
    ]);

    await syncBlueskyConfigToVault('/fake/root', sharedValues);

    expect(
      execSyncMock.mock.calls.some(([cmd]) =>
        String(cmd).includes('kv/ove/config/public/BLUESKY_CLIENT_ID')
      )
    ).toBe(true);
    expect(
      execSyncMock.mock.calls.some(([cmd]) =>
        String(cmd).includes('kv/ove/config/public/BLUESKY_JWKS_URI')
      )
    ).toBe(true);
    expect(
      execSyncMock.mock.calls.some(([cmd]) =>
        String(cmd).includes('OTHER_KEY')
      )
    ).toBe(false);
  });

  it('skips keys with no value', async () => {
    const { syncBlueskyConfigToVault } = await import('../utils/vault-sync.js');

    const sharedValues = new Map<string, string>([
      ['BLUESKY_CLIENT_ID', ''],
      ['BLUESKY_JWKS_URI', ''],
    ]);

    await syncBlueskyConfigToVault('/fake/root', sharedValues);

    expect(execSyncMock).not.toHaveBeenCalled();
  });
});

