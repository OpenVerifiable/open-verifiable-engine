// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerDIDCommRoutes } from '../didcomm.js';
import { Engine } from '@ove/engine-core';
import type { Agent } from '@credo-ts/core/build/index.js';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';

describe('DIDComm Routes', () => {
  let app: FastifyInstance;
  let mockCredoAgent: Partial<Agent>;
  let mockEngine: Partial<Engine>;
  let mockConnectionService: CredoConnectionManager;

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

    mockConnectionService = new CredoConnectionManager(mockCredoAgent as Agent);
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('POST /api/v1/didcomm/message', () => {
    it('should process DIDComm message successfully', async () => {
      // The route calls credoAgent.receiveMessage(), not connectionService.processMessage()
      mockCredoAgent.receiveMessage = vi.fn().mockResolvedValueOnce(undefined);

      await registerDIDCommRoutes(app, {
        credoAgent: mockCredoAgent as Agent,
        connectionService: mockConnectionService as CredoConnectionManager,
        engine: mockEngine as Engine,
      });
      await app.ready();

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
      expect(mockCredoAgent.receiveMessage).toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      // Mock receiveMessage to throw an error
      mockCredoAgent.receiveMessage = vi.fn().mockRejectedValueOnce(new Error('Processing failed'));

      await registerDIDCommRoutes(app, {
        credoAgent: mockCredoAgent as Agent,
        connectionService: mockConnectionService as CredoConnectionManager,
        engine: mockEngine as Engine,
      });
      await app.ready();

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
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error');
    });
  });
});





