import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerDIDCommRoutes } from '../didcomm.js';
import { Engine } from '@ove/engine-core';
import type { Agent } from '@credo-ts/core/build/index.js';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';

// Mock CredoConnectionManager
vi.mock('@openverifiable/open-verifiable-id-sdk', () => ({
  CredoConnectionManager: vi.fn().mockImplementation(() => ({
    processMessage: vi.fn(),
  })),
}));

describe('DIDComm Routes', () => {
  let app: FastifyInstance;
  let mockCredoAgent: Partial<Agent>;
  let mockEngine: Partial<Engine>;
  let mockConnectionService: Partial<CredoConnectionManager>;

  beforeEach(async () => {
    app = Fastify();
    
    await app.register((await import('@fastify/swagger')).default, {
      openapi: {
        info: {
          title: 'Test API',
          version: '1.0.0',
        },
      },
    });

    mockCredoAgent = {
      config: { label: 'test-agent' },
    } as Partial<Agent>;

    mockEngine = {} as Engine;

    mockConnectionService = {
      processMessage: vi.fn(),
    } as Partial<CredoConnectionManager>;

    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    vi.clearAllMocks();
  });

  describe('POST /api/v1/didcomm/message', () => {
    it('should process DIDComm message successfully', async () => {
      const mockResponse = { message: { type: 'response' } };
      vi.mocked(mockConnectionService.processMessage).mockResolvedValueOnce(mockResponse as never);

      await registerDIDCommRoutes(app, {
        credoAgent: mockCredoAgent as Agent,
        connectionService: mockConnectionService as CredoConnectionManager,
        engine: mockEngine as Engine,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/didcomm/message',
        payload: {
          type: 'https://didcomm.org/connections/1.0/request',
        },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('message');
    });

    it('should handle errors gracefully', async () => {
      vi.mocked(mockConnectionService.processMessage).mockRejectedValueOnce(new Error('Processing failed'));

      await registerDIDCommRoutes(app, {
        credoAgent: mockCredoAgent as Agent,
        connectionService: mockConnectionService as CredoConnectionManager,
        engine: mockEngine as Engine,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/didcomm/message',
        payload: {
          type: 'invalid',
        },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(response.statusCode).toBeGreaterThanOrEqual(400);
    });
  });
});

