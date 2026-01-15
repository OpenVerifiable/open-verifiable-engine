/**
 * Tests for CheqdStudioClient
 * Per DEV-0003: Cheqd API Client & DLR Publish
 * 
 * Uses real HTTP integration with MSW server for realistic testing
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { GeneratedCheqdStudioClient } from '../cheqdClient.js';
import type { ResourceMetadata, ResourceSearchResponse } from '../cheqdClient.js';
import { setStudioConfig } from '../mutator.js';

// MSW server for real HTTP integration
const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'warn' });
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  server.resetHandlers();
});

describe('GeneratedCheqdStudioClient', () => {
  const baseURL = 'https://api.test.com';
  const apiKey = 'test-api-key';
  let client: GeneratedCheqdStudioClient;
  let originalEnv: NodeJS.ProcessEnv;

  beforeAll(() => {
    // Store original env
    originalEnv = { ...process.env };
    // Set env vars that customInstance uses
    process.env.CHEQD_STUDIO_API_URL = baseURL;
    process.env.CHEQD_STUDIO_API_KEY = apiKey;
  });

  afterAll(() => {
    // Restore original env
    process.env = originalEnv;
  });

  beforeEach(() => {
    client = new GeneratedCheqdStudioClient(baseURL, apiKey);
    // Set the global config for customInstance
    setStudioConfig({
      baseUrl: baseURL,
      apiKey: apiKey
    });
  });

  describe('constructor', () => {
    it('should use provided baseURL and apiKey', () => {
      const customClient = new GeneratedCheqdStudioClient('https://custom.api.com', 'custom-key');
      expect(customClient).toBeDefined();
    });

    it('should use environment variables when not provided', () => {
      const originalEnv = { ...process.env };
      process.env.CHEQD_STUDIO_API_URL = 'https://env.api.com';
      process.env.CHEQD_STUDIO_API_KEY = 'env-key';
      
      const envClient = new GeneratedCheqdStudioClient();
      expect(envClient).toBeDefined();
      
      process.env = originalEnv;
    });
  });

  describe('createResource', () => {
    it('should create a resource successfully', async () => {
      const mockResponse: ResourceMetadata = {
        resourceId: 'test-resource-id',
        resourceName: 'test-resource',
        resourceType: 'TestType',
        checksum: 'test-checksum',
        created: '2024-01-01T00:00:00Z',
        updated: '2024-01-01T00:00:00Z',
        network: 'testnet',
        did: 'did:cheqd:testnet:test-did',
      };

      server.use(
        http.post(`${baseURL}/resource/create/did%3Acheqd%3Atestnet%3Atest-did`, async ({ request }) => {
          const body = await request.json();
          expect(request.headers.get('x-api-key')).toBe(apiKey);
          expect(body).toMatchObject({
            name: 'test-resource',
            type: 'TestType',
            data: 'test-data',
            encoding: 'base64',
            network: 'testnet',
          });
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await client.createResource('did:cheqd:testnet:test-did', {
        name: 'test-resource',
        type: 'TestType',
        data: 'test-data',
        encoding: 'base64',
        network: 'testnet',
      });

      expect(result).toEqual(mockResponse);
    });

    it('should handle DID encoding properly', async () => {
      const mockResponse: ResourceMetadata = {
        resourceId: 'test-id',
        resourceName: 'test-resource',
        resourceType: 'TestType',
        checksum: 'test-checksum',
        created: '2024-01-01T00:00:00Z',
        updated: '2024-01-01T00:00:00Z',
        network: 'testnet',
        did: 'did:cheqd:testnet:test-did',
      };

      server.use(
        http.post(`${baseURL}/resource/create/did%3Acheqd%3Atestnet%3Atest-did`, () => {
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await client.createResource('did:cheqd:testnet:test-did', {
        name: 'test-resource',
        type: 'TestType',
        data: 'test-data',
      });

      expect(result.resourceId).toBe('test-id');
    });

    it('should handle API errors', async () => {
      server.use(
        http.post(`${baseURL}/resource/create/did%3Acheqd%3Atestnet%3Atest-did`, () => {
          return HttpResponse.json({ error: 'Unauthorized' }, { status: 401 });
        })
      );

      await expect(
        client.createResource('did:cheqd:testnet:test-did', {
          name: 'test-resource',
          type: 'TestType',
          data: 'test-data',
        })
      ).rejects.toThrow();
    });
  });

  describe('searchResources', () => {
    it('should search resources successfully', async () => {
      const mockResponse: ResourceSearchResponse = {
        resources: [
          {
            resourceId: 'resource-1',
            resourceName: 'test-resource',
            resourceType: 'TestType',
            checksum: 'test-checksum',
            created: '2024-01-01T00:00:00Z',
            updated: '2024-01-01T00:00:00Z',
            network: 'testnet',
            did: 'did:cheqd:testnet:test-did',
          },
        ],
      };

      server.use(
        http.get(`${baseURL}/resource/search/did%3Acheqd%3Atestnet%3Atest-did`, async ({ request }) => {
          const url = new URL(request.url);
          expect(request.headers.get('x-api-key')).toBe(apiKey);
          expect(url.searchParams.get('resourceName')).toBe('test-resource');
          expect(url.searchParams.get('resourceType')).toBe('TestType');
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await client.searchResources('did:cheqd:testnet:test-did', {
        resourceName: 'test-resource',
        resourceType: 'TestType',
      });

      expect(result).toEqual(mockResponse);
    });

    it('should handle empty search params', async () => {
      const mockResponse: ResourceSearchResponse = {
        resources: [],
      };

      server.use(
        http.get(`${baseURL}/resource/search/did%3Acheqd%3Atestnet%3Atest-did`, ({ request }) => {
          expect(request.headers.get('x-api-key')).toBe(apiKey);
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await client.searchResources('did:cheqd:testnet:test-did');

      expect(result.resources).toEqual([]);
    });
  });

  describe('createBulkResources', () => {
    it('should create bulk resources successfully', async () => {
      const mockResponse = {
        resources: [
          {
            resourceId: 'resource-1',
            resourceName: 'test-resource-1',
            resourceType: 'TestType',
            checksum: 'checksum-1',
            created: '2024-01-01T00:00:00Z',
            updated: '2024-01-01T00:00:00Z',
            network: 'testnet',
            did: 'did:cheqd:testnet:test-did',
          },
          {
            resourceId: 'resource-2',
            resourceName: 'test-resource-2',
            resourceType: 'TestType',
            checksum: 'checksum-2',
            created: '2024-01-01T00:00:00Z',
            updated: '2024-01-01T00:00:00Z',
            network: 'testnet',
            did: 'did:cheqd:testnet:test-did',
          },
        ],
      };

      server.use(
        http.post(`${baseURL}/resource/create/bulk/did%3Acheqd%3Atestnet%3Atest-did`, async ({ request }) => {
          const body = await request.json();
          expect(request.headers.get('x-api-key')).toBe(apiKey);
          expect(body).toMatchObject({
            resources: expect.arrayContaining([
              expect.objectContaining({ name: 'test-resource-1' }),
              expect.objectContaining({ name: 'test-resource-2' }),
            ]),
            network: 'testnet',
          });
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await client.createBulkResources('did:cheqd:testnet:test-did', {
        resources: [
          {
            name: 'test-resource-1',
            type: 'TestType',
            data: 'data-1',
            encoding: 'base64',
          },
          {
            name: 'test-resource-2',
            type: 'TestType',
            data: 'data-2',
            encoding: 'base64',
          },
        ],
        network: 'testnet',
      });

      expect(result.resources).toHaveLength(2);
      expect(result.resources[0].resourceId).toBe('resource-1');
      expect(result.resources[1].resourceId).toBe('resource-2');
    });
  });

  describe('getResource', () => {
    it('should get a resource by ID', async () => {
      const mockResponse: ResourceSearchResponse = {
        resources: [
          {
            resourceId: 'specific-resource-id',
            resourceName: 'specific-resource',
            resourceType: 'TestType',
            checksum: 'test-checksum',
            created: '2024-01-01T00:00:00Z',
            updated: '2024-01-01T00:00:00Z',
            network: 'testnet',
            did: 'did:cheqd:testnet:test-did',
          },
        ],
      };

      server.use(
        http.get(`${baseURL}/resource/search/did%3Acheqd%3Atestnet%3Atest-did`, ({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('resourceId')).toBe('specific-resource-id');
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await client.getResource('did:cheqd:testnet:test-did', 'specific-resource-id');

      expect(result.resources[0].resourceId).toBe('specific-resource-id');
    });
  });

  describe('getResourceByNameAndType', () => {
    it('should get a resource by name and type', async () => {
      const mockResponse: ResourceSearchResponse = {
        resources: [
          {
            resourceId: 'named-resource-id',
            resourceName: 'named-resource',
            resourceType: 'SpecificType',
            checksum: 'test-checksum',
            created: '2024-01-01T00:00:00Z',
            updated: '2024-01-01T00:00:00Z',
            network: 'testnet',
            did: 'did:cheqd:testnet:test-did',
          },
        ],
      };

      server.use(
        http.get(`${baseURL}/resource/search/did%3Acheqd%3Atestnet%3Atest-did`, ({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('resourceName')).toBe('named-resource');
          expect(url.searchParams.get('resourceType')).toBe('SpecificType');
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await client.getResourceByNameAndType(
        'did:cheqd:testnet:test-did',
        'named-resource',
        'SpecificType'
      );

      expect(result.resources[0].resourceName).toBe('named-resource');
      expect(result.resources[0].resourceType).toBe('SpecificType');
    });
  });
});
