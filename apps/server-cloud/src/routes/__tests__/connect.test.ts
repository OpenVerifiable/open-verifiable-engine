import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerConnectRoutes } from '../connect.js';
import { Engine } from '@ove/engine-core';
import type { Agent } from '@credo-ts/core/build/index.js';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';

// Mock CredoConnectionManager
vi.mock('@openverifiable/open-verifiable-id-sdk', () => ({
  CredoConnectionManager: vi.fn().mockImplementation(() => ({
    createInvitation: vi.fn(),
    getInvitation: vi.fn(),
    getConnectionByInvitationId: vi.fn(),
  })),
}));

describe('Connect Routes', () => {
  let app: FastifyInstance;
  let mockCredoAgent: Partial<Agent>;
  let mockEngine: Partial<Engine>;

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
      modules: {},
    } as Partial<Agent>;

    mockEngine = {} as Engine;

    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    vi.clearAllMocks();
  });

  describe('POST /api/v1/connect/invitation', () => {
    it('should create invitation successfully', async () => {
      const connectionService = new CredoConnectionManager(mockCredoAgent as Agent);
      const mockInvitation = {
        invitationUrl: 'didcomm://invitation',
        invitationId: 'inv-123',
        metadata: { uploadHash: 'hash-123' },
      };
      vi.mocked(connectionService.createInvitation).mockResolvedValueOnce(mockInvitation);

      await registerConnectRoutes(app, {
        credoAgent: mockCredoAgent as Agent,
        engine: mockEngine as Engine,
        connectionService,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/connect/invitation',
        payload: {
          uploadHash: 'hash-123',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('invitationUrl');
      expect(body).toHaveProperty('invitationId');
    });

    it('should handle errors gracefully', async () => {
      const connectionService = new CredoConnectionManager(mockCredoAgent as Agent);
      vi.mocked(connectionService.createInvitation).mockRejectedValueOnce(new Error('Connection failed'));

      await registerConnectRoutes(app, {
        credoAgent: mockCredoAgent as Agent,
        engine: mockEngine as Engine,
        connectionService,
      });

      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/connect/invitation',
      });

      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('error');
    });
  });

  describe('GET /api/v1/connect/invitation/:id', () => {
    it('should return invitation when found', async () => {
      const connectionService = new CredoConnectionManager(mockCredoAgent as Agent);
      const mockInvitation = {
        invitationUrl: 'didcomm://invitation',
        invitationId: 'inv-123',
      };
      vi.mocked(connectionService.getInvitation).mockResolvedValueOnce(mockInvitation);

      await registerConnectRoutes(app, {
        credoAgent: mockCredoAgent as Agent,
        engine: mockEngine as Engine,
        connectionService,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/connect/invitation/inv-123',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('invitationId', 'inv-123');
    });
  });
});

