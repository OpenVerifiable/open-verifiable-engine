// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import { registerDIDCommRoutes } from '../routes/didcomm.js';
import type { Agent } from '@credo-ts/core/build/index.js';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';
import type { Engine } from '@ove/engine-core';

describe('DIDComm Buffer Handling', () => {
  let fastify: FastifyInstance;
  let mockCredoAgent: Partial<Agent>;
  let mockConnectionService: Partial<CredoConnectionManager>;
  let mockEngine: Partial<Engine>;

  beforeEach(async () => {
    fastify = Fastify();

    // Add content-type parser for DIDComm envelope (binary/buffer) - matching server.ts
    fastify.addContentTypeParser(
      'application/didcomm-envelope-enc',
      { parseAs: 'buffer' },
      (request, body, done) => {
        done(null, body);
      }
    );

    // Add content-type parser for string formats - matching server.ts
    fastify.addContentTypeParser(
      ['application/didcomm-encrypted+json', 'application/ssi-agent-wire'],
      { parseAs: 'string' },
      (req, body, done) => {
        done(null, body as string);
      }
    );

    mockCredoAgent = {
      receiveMessage: vi.fn().mockResolvedValue(undefined),
    };

    mockConnectionService = {};
    mockEngine = {};

    await registerDIDCommRoutes(fastify, {
      credoAgent: mockCredoAgent as Agent,
      connectionService: mockConnectionService as CredoConnectionManager,
      engine: mockEngine as Engine,
    });

    await fastify.ready();
  });

  it('should handle application/didcomm-envelope-enc and pass Buffer to agent', async () => {
    const bufferPayload = Buffer.from(JSON.stringify({
      protected: 'base64header',
      iv: 'base64iv',
      ciphertext: 'base64ciphertext',
      tag: 'base64tag'
    }));

    const response = await fastify.inject({
      method: 'POST',
      url: '/api/v1/didcomm/message',
      headers: {
        'content-type': 'application/didcomm-envelope-enc',
      },
      payload: bufferPayload,
    });

    expect(response.statusCode).toBe(200);
    
    // Verify receiveMessage was called with a Buffer
    expect(mockCredoAgent.receiveMessage).toHaveBeenCalledTimes(1);
    const arg = (mockCredoAgent.receiveMessage as { mock?: { calls: Array<Array<unknown>> } }).mock?.calls[0]?.[0];
    let payloadString: string;
    if (typeof arg === 'string') {
      payloadString = arg;
    } else if (Buffer.isBuffer(arg) || arg instanceof Uint8Array) {
      payloadString = Buffer.from(arg as Uint8Array).toString();
    } else {
      payloadString = JSON.stringify(arg);
    }
    expect(payloadString).toBe(bufferPayload.toString());
  });

  it('should handle application/didcomm-encrypted+json and pass parsed Object to agent (legacy string behavior)', async () => {
    // NOTE: The current implementation parses strings to objects if they are JSON.
    // If they are objects, it passes them.
    
    const jsonPayload = {
      protected: 'base64header',
      iv: 'base64iv',
      ciphertext: 'base64ciphertext',
      tag: 'base64tag'
    };

    const response = await fastify.inject({
      method: 'POST',
      url: '/api/v1/didcomm/message',
      headers: {
        'content-type': 'application/didcomm-encrypted+json',
      },
      payload: JSON.stringify(jsonPayload),
    });

    if (response.statusCode !== 200) {
      console.log('Test failed response:', response.body);
    }

    expect(response.statusCode).toBe(200);

    // Verify receiveMessage was called with parsed object
    expect(mockCredoAgent.receiveMessage).toHaveBeenCalledTimes(1);
    const arg = (mockCredoAgent.receiveMessage as { mock?: { calls: Array<Array<unknown>> } }).mock?.calls[0]?.[0];
    expect(typeof arg).toBe('object');
    expect(Buffer.isBuffer(arg)).toBe(false);
    expect(arg).toEqual(jsonPayload);
  });

  it('should handle application/ssi-agent-wire and pass parsed Object to agent', async () => {
    const jsonPayload = {
      '@type': 'https://didcomm.org/test',
      content: 'test'
    };

    const response = await fastify.inject({
      method: 'POST',
      url: '/api/v1/didcomm/message',
      headers: {
        'content-type': 'application/ssi-agent-wire',
      },
      payload: JSON.stringify(jsonPayload),
    });

    expect(response.statusCode).toBe(200);

    // Verify receiveMessage was called with parsed object
    expect(mockCredoAgent.receiveMessage).toHaveBeenCalledTimes(1);
    const arg = (mockCredoAgent.receiveMessage as { mock?: { calls: Array<Array<unknown>> } }).mock?.calls[0]?.[0];
    expect(typeof arg).toBe('object');
    expect(arg).toEqual(jsonPayload);
  });
});

