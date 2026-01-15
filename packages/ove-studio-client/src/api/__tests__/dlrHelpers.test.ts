/**
 * Integration tests for DLR helpers
 * Per DEV-0003: Cheqd API Client & DLR Publish
 * 
 * Uses real CheqdStudioClient with MSW server for realistic HTTP integration
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { 
  publishResource, 
  verifyResource, 
  publishSnapshot, 
  verifySnapshotResource,
  publishBulkResources 
} from '../dlrHelpers.js';
import { sha256 } from '../../proofSuites.js';
import type { Snapshot } from '../../snapshot.js';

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

describe('DLR Helpers', () => {
  const baseURL = 'https://api.test.com';
  const apiKey = 'test-api-key';
  const testDid = 'did:cheqd:testnet:test-did';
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

  describe('publishResource', () => {
    it('should publish a resource successfully', async () => {
      const mockResponse = {
        resourceId: 'test-resource-id',
        resourceName: 'test-resource',
        resourceType: 'TestType',
        checksum: 'test-checksum',
        created: '2024-01-01T00:00:00Z',
        updated: '2024-01-01T00:00:00Z',
        network: 'testnet',
        did: testDid,
      };

      server.use(
        http.post(`${baseURL}/resource/create/${encodeURIComponent(testDid)}`, async ({ request }) => {
          const body = await request.json() as Record<string, unknown>;
          expect(request.headers.get('x-api-key')).toBe(apiKey);
          expect(body.name).toBe('test-resource');
          expect(body.type).toBe('TestType');
          expect(body.data).toBe('test-data');
          expect(body.encoding).toBe('base64');
          expect(body.network).toBe('testnet');
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await publishResource(
        testDid,
        'test-resource',
        'TestType',
        'test-data',
        {
          apiKey,
          baseUrl: baseURL,
          network: 'testnet',
        }
      );

      expect(result.success).toBe(true);
      expect(result.resourceId).toBe('test-resource-id');
      expect(result.resourceUrl).toContain(testDid);
    });

    it('should handle ArrayBuffer data', async () => {
      const mockResponse = {
        resourceId: 'test-resource-id',
        resourceName: 'test-resource',
        resourceType: 'TestType',
        checksum: 'test-checksum',
        created: '2024-01-01T00:00:00Z',
        updated: '2024-01-01T00:00:00Z',
        network: 'testnet',
        did: testDid,
      };

      server.use(
        http.post(`${baseURL}/resource/create/${encodeURIComponent(testDid)}`, async ({ request }) => {
          const body = await request.json() as Record<string, unknown>;
          expect(body.encoding).toBe('base64');
          expect(typeof body.data).toBe('string');
          // Verify it's base64 encoded
          expect(body.data.length).toBeGreaterThan(0);
          return HttpResponse.json(mockResponse);
        })
      );

      const arrayBuffer = new TextEncoder().encode('test-data').buffer;
      const result = await publishResource(
        testDid,
        'test-resource',
        'TestType',
        arrayBuffer,
        {
          apiKey,
          baseUrl: baseURL,
          network: 'testnet',
        }
      );

      expect(result.success).toBe(true);
    });

    it('should handle errors gracefully', async () => {
      server.use(
        http.post(`${baseURL}/resource/create/${encodeURIComponent(testDid)}`, () => {
          return HttpResponse.json({ error: 'API Error' }, { status: 500 });
        })
      );

      const result = await publishResource(
        testDid,
        'test-resource',
        'TestType',
        'test-data',
        {
          apiKey,
          baseUrl: baseURL,
          network: 'testnet',
        }
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('verifyResource', () => {
    it('should verify a resource successfully', async () => {
      const mockResponse = {
        resources: [{
          resourceId: 'test-resource-id',
          resourceName: 'test-resource',
          resourceType: 'TestType',
          checksum: 'test-checksum',
          created: '2024-01-01T00:00:00Z',
          updated: '2024-01-01T00:00:00Z',
          network: 'testnet',
          did: testDid,
          data: 'test-data',
        }],
      };

      server.use(
        http.get(`${baseURL}/resource/search/${encodeURIComponent(testDid)}`, ({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('resourceName')).toBe('test-resource');
          expect(url.searchParams.get('resourceType')).toBe('TestType');
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await verifyResource(
        testDid,
        'test-resource',
        'TestType',
        undefined,
        {
          apiKey,
          baseUrl: baseURL,
        }
      );

      expect(result.success).toBe(true);
      expect(result.resource).toBeDefined();
      expect(result.resource?.resourceId).toBe('test-resource-id');
    });

    it('should handle resource not found', async () => {
      const mockResponse = {
        resources: [],
      };

      server.use(
        http.get(`${baseURL}/resource/search/${encodeURIComponent(testDid)}`, () => {
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await verifyResource(
        testDid,
        'nonexistent-resource',
        'TestType',
        undefined,
        {
          apiKey,
          baseUrl: baseURL,
        }
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe('Resource not found');
    });

    it('should verify hash when provided', async () => {
      const testData = 'test-data';
      const expectedHash = await sha256(new TextEncoder().encode(testData).buffer);

      const mockResponse = {
        resources: [{
          resourceId: 'test-resource-id',
          resourceName: 'test-resource',
          resourceType: 'TestType',
          checksum: 'test-checksum',
          created: '2024-01-01T00:00:00Z',
          updated: '2024-01-01T00:00:00Z',
          network: 'testnet',
          did: testDid,
          data: testData,
        }],
      };

      server.use(
        http.get(`${baseURL}/resource/search/${encodeURIComponent(testDid)}`, () => {
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await verifyResource(
        testDid,
        'test-resource',
        'TestType',
        expectedHash,
        {
          apiKey,
          baseUrl: baseURL,
        }
      );

      expect(result.success).toBe(true);
    });

    it('should detect hash mismatch', async () => {
      const testData = 'test-data';
      const wrongHash = 'wrong-hash';

      const mockResponse = {
        resources: [{
          resourceId: 'test-resource-id',
          resourceName: 'test-resource',
          resourceType: 'TestType',
          checksum: 'test-checksum',
          created: '2024-01-01T00:00:00Z',
          updated: '2024-01-01T00:00:00Z',
          network: 'testnet',
          did: testDid,
          data: testData,
        }],
      };

      server.use(
        http.get(`${baseURL}/resource/search/${encodeURIComponent(testDid)}`, () => {
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await verifyResource(
        testDid,
        'test-resource',
        'TestType',
        wrongHash,
        {
          apiKey,
          baseUrl: baseURL,
        }
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe('Resource content hash mismatch');
    });
  });

  describe('publishSnapshot', () => {
    it('should publish a snapshot successfully', async () => {
      const mockSnapshot: Snapshot = {
        snapshotId: 'test-snapshot-1',
        snapshotNumber: 1,
        issued: '2024-01-01T00:00:00Z',
        siteDid: testDid,
        routes: [],
        resources: [],
        schemas: {},
        proof: {
          type: 'Ed25519Signature2020',
          verificationMethod: `${testDid}#key-1`,
          created: '2024-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          proofValue: 'test-proof-value',
        },
      };

      const mockResponse = {
        resourceId: 'snapshot-resource-id',
        resourceName: 'snapshot-1',
        resourceType: 'Snapshot',
        checksum: 'test-checksum',
        created: '2024-01-01T00:00:00Z',
        updated: '2024-01-01T00:00:00Z',
        network: 'testnet',
        did: testDid,
      };

      server.use(
        http.post(`${baseURL}/resource/create/${encodeURIComponent(testDid)}`, async ({ request }) => {
          const body = await request.json() as Record<string, unknown>;
          expect(body.name).toBe('snapshot-1');
          expect(body.type).toBe('Snapshot');
          // publishResource doesn't set encoding for string data, only for ArrayBuffer
          expect(body.network).toBe('testnet');
          // Verify it's JSON stringified snapshot (not base64 encoded since it's a string)
          const snapshotData = typeof body.data === 'string' ? body.data : atob(body.data);
          const decoded = JSON.parse(snapshotData);
          expect(decoded.siteDid).toBe(testDid);
          expect(decoded.snapshotNumber).toBe(1);
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await publishSnapshot(mockSnapshot, {
        apiKey,
        baseUrl: baseURL,
        network: 'testnet',
      });

      expect(result.success).toBe(true);
      expect(result.resourceId).toBe('snapshot-resource-id');
    });
  });

  describe('verifySnapshotResource', () => {
    it('should verify a snapshot resource', async () => {
      const snapshotData = JSON.stringify({
        siteDid: testDid,
        snapshotNumber: 1,
        routes: [],
        resources: [],
      });
      const expectedHash = await sha256(new TextEncoder().encode(snapshotData).buffer);

      const mockResponse = {
        resources: [{
          resourceId: 'snapshot-resource-id',
          resourceName: 'snapshot-1',
          resourceType: 'Snapshot',
          checksum: 'test-checksum',
          created: '2024-01-01T00:00:00Z',
          updated: '2024-01-01T00:00:00Z',
          network: 'testnet',
          did: testDid,
          data: snapshotData,
        }],
      };

      server.use(
        http.get(`${baseURL}/resource/search/${encodeURIComponent(testDid)}`, ({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('resourceName')).toBe('snapshot-1');
          expect(url.searchParams.get('resourceType')).toBe('Snapshot');
          return HttpResponse.json(mockResponse);
        })
      );

      const result = await verifySnapshotResource(
        testDid,
        1,
        expectedHash,
        {
          apiKey,
          baseUrl: baseURL,
        }
      );

      expect(result.success).toBe(true);
    });
  });

  describe('publishBulkResources', () => {
    it('should publish multiple resources successfully', async () => {
      const mockResponse = {
        resources: [
          {
            resourceId: 'resource-1-id',
            resourceName: 'resource-1',
            resourceType: 'Type1',
            checksum: 'checksum-1',
            created: '2024-01-01T00:00:00Z',
            updated: '2024-01-01T00:00:00Z',
            network: 'testnet',
            did: testDid,
          },
          {
            resourceId: 'resource-2-id',
            resourceName: 'resource-2',
            resourceType: 'Type2',
            checksum: 'checksum-2',
            created: '2024-01-01T00:00:00Z',
            updated: '2024-01-01T00:00:00Z',
            network: 'testnet',
            did: testDid,
          },
        ],
      };

      // Mock individual createResource calls (function creates resources individually)
      let callCount = 0;
      server.use(
        http.post(`${baseURL}/resource/create/${encodeURIComponent(testDid)}`, async ({ request }) => {
          const body = await request.json() as Record<string, unknown>;
          callCount++;
          if (callCount === 1) {
            expect(body.name).toBe('resource-1');
            expect(body.type).toBe('Type1');
            expect(body.network).toBe('testnet');
            return HttpResponse.json(mockResponse.resources[0]);
          } else {
            expect(body.name).toBe('resource-2');
            expect(body.type).toBe('Type2');
            expect(body.network).toBe('testnet');
            return HttpResponse.json(mockResponse.resources[1]);
          }
        })
      );

      const resources = [
        { name: 'resource-1', type: 'Type1', data: 'data-1' },
        { name: 'resource-2', type: 'Type2', data: 'data-2' },
      ];

      const result = await publishBulkResources(
        testDid,
        resources,
        {
          apiKey,
          baseUrl: baseURL,
          network: 'testnet',
        }
      );

      expect(result).toHaveLength(2);
      expect(result[0].success).toBe(true);
      expect(result[1].success).toBe(true);
      expect(result[0].resourceId).toBe('resource-1-id');
      expect(result[1].resourceId).toBe('resource-2-id');
    });

    it('should handle bulk publish errors', async () => {
      server.use(
        http.post(`${baseURL}/resource/create/bulk/${encodeURIComponent(testDid)}`, () => {
          return HttpResponse.json({ error: 'Bulk API Error' }, { status: 500 });
        })
      );

      const resources = [
        { name: 'resource-1', type: 'Type1', data: 'data-1' },
        { name: 'resource-2', type: 'Type2', data: 'data-2' },
      ];

      const result = await publishBulkResources(
        testDid,
        resources,
        {
          apiKey,
          baseUrl: baseURL,
          network: 'testnet',
        }
      );

      expect(result).toHaveLength(2);
      expect(result[0].success).toBe(false);
      expect(result[1].success).toBe(false);
      expect(result[0].error).toBeDefined();
      expect(result[1].error).toBeDefined();
    });

    it('should handle ArrayBuffer data in bulk', async () => {
      const mockResponse = {
        resources: [
          {
            resourceId: 'resource-1-id',
            resourceName: 'resource-1',
            resourceType: 'Type1',
            checksum: 'checksum-1',
            created: '2024-01-01T00:00:00Z',
            updated: '2024-01-01T00:00:00Z',
            network: 'testnet',
            did: testDid,
          },
        ],
      };

      // Mock individual createResource call (function creates resources individually)
      server.use(
        http.post(`${baseURL}/resource/create/${encodeURIComponent(testDid)}`, async ({ request }) => {
          const body = await request.json() as Record<string, unknown>;
          expect(body.encoding).toBe('base64');
          expect(typeof body.data).toBe('string');
          expect(body.name).toBe('resource-1');
          expect(body.type).toBe('Type1');
          return HttpResponse.json(mockResponse.resources[0]);
        })
      );

      const arrayBuffer = new TextEncoder().encode('test-data').buffer;
      const resources = [
        { name: 'resource-1', type: 'Type1', data: arrayBuffer },
      ];

      const result = await publishBulkResources(
        testDid,
        resources,
        {
          apiKey,
          baseUrl: baseURL,
          network: 'testnet',
        }
      );

      expect(result[0].success).toBe(true);
    });
  });
});
