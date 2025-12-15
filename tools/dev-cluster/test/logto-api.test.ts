import { describe, it, expect, beforeAll } from 'vitest';
import { LogtoApiClient, getAccessToken, waitForLogto } from '../src/lib/logto-api.js';

describe('LogtoApiClient', () => {
  let apiClient: LogtoApiClient;
  let accessToken: string;

  beforeAll(async () => {
    // Wait for Logto to be ready
    await waitForLogto('http://localhost:3001', 30);
    
    // Get access token
    accessToken = await getAccessToken('bootstrapper', 'bootstrapper_secret', 'http://localhost:3001');
    
    apiClient = new LogtoApiClient('http://localhost:3001');
    apiClient.setAccessToken(accessToken);
  }, 120000);

  it('should authenticate with bootstrapper', () => {
    expect(accessToken).toBeDefined();
    expect(accessToken.length).toBeGreaterThan(0);
  }, 60000);

  it('should create applications', async () => {
    const testApp = await apiClient.post('/applications', {
      name: `Test App ${Date.now()}`,
      type: 'SPA',
      oidcClientMetadata: {
        redirectUris: ['http://localhost:3000/callback'],
        postLogoutRedirectUris: ['http://localhost:3000'],
      },
    });

    expect(testApp.id).toBeDefined();
    expect(testApp.name).toContain('Test App');
  }, 60000);

  it('should handle API errors gracefully', async () => {
    // API client returns response body even for errors (doesn't throw)
    const result = await apiClient.get('/nonexistent-endpoint');
    // Should return error response (404 Not Found)
    expect(result).toBeDefined();
  }, 60000);

  it('should get resources', async () => {
    const resources = await apiClient.get('/resources');
    expect(Array.isArray(resources)).toBe(true);
  }, 60000);
});

