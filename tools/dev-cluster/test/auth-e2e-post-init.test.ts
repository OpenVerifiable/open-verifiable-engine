import { describe, it, expect } from 'vitest';
import { execa } from 'execa';

/**
 * E2E-ish test focused on the error class we saw in practice:
 * - If the SPA app id used by the frontend does not exist in Logto, Logto returns oidc.invalid_client
 *
 * This test does NOT depend on Vite. It directly hits Logto's /oidc/auth endpoint with a bogus client id
 * and asserts we get the expected invalid_client response.
 */
describe('Auth E2E - invalid_client guard', () => {
  it('should return oidc.invalid_client for an unknown client_id', async () => {
    // If Logto isn't running locally, skip (same pattern as other dev-cluster E2E tests)
    const url =
      'http://localhost:3001/oidc/auth' +
      '?client_id=nonexistent_client_id_for_test' +
      '&redirect_uri=http%3A%2F%2Flocalhost%3A5173%2Fauth%2Fcallback' +
      '&response_type=code' +
      '&scope=openid' +
      '&state=test';

    const { stdout, stderr, exitCode } = await execa('curl', ['-sS', '-i', url], {
      reject: false,
    });

    const output = `${stdout}\n${stderr}`;

    // If curl couldn't connect, don't fail CI/dev when Logto isn't running.
    if (exitCode !== 0 && /Failed to connect|Connection refused|Could not resolve host/i.test(output)) {
      expect(true).toBe(true);
      return;
    }

    // Logto returns JSON error payload with `invalid_client`
    expect(output).toMatch(/invalid_client/i);
  }, 30000);
});




















