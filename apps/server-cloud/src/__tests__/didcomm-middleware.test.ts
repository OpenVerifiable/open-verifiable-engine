// @ts-nocheck
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import { createDIDCommAgent } from '@openverifiable/open-verifiable-id-sdk';
import { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import { generateKMSKey } from '../utils/kms-key.js';
import { didcommAuthMiddleware, packDIDCommResponse } from '../middleware/didcomm.js';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { join } from 'path';
import { existsSync, mkdirSync, unlinkSync } from 'fs';

describe('DIDComm Middleware', () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;
  let manager: DIDCommManager;
  let veramoAgent: ReturnType<typeof createDIDCommAgent>['agent'];
  let testDbPath: string;

  beforeAll(async () => {
    // Create test database
    const testTmpDir = join(process.cwd(), '.test-tmp');
    if (!existsSync(testTmpDir)) {
      mkdirSync(testTmpDir, { recursive: true });
    }
    testDbPath = join(testTmpDir, `test-didcomm-${Date.now()}.sqlite`);
    
    const kmsKey = generateKMSKey();
    const agentWrapper = createDIDCommAgent({
      dbPath: testDbPath,
      kmsSecretKey: kmsKey,
    });
    veramoAgent = agentWrapper.agent;
    manager = new DIDCommManager(agentWrapper);
    await manager.initialize();
    await manager.getOrCreateServiceDID('test-server');
  });

  afterAll(async () => {
    if (manager) {
      await manager.shutdown();
    }
    if (testDbPath && existsSync(testDbPath)) {
      unlinkSync(testDbPath);
    }
  });

  beforeEach(() => {
    mockRequest = {
      headers: {},
      body: {},
    };

    mockReply = {
      code: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    };
  });

  describe('didcommAuthMiddleware', () => {
    it('should return null if content-type is not DIDComm', async () => {
      mockRequest.headers = {
        'content-type': 'application/json',
      };

      const result = await didcommAuthMiddleware(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        manager,
        veramoAgent
      );

      expect(result).toBeNull();
    });

    it('should return error if no message in body', async () => {
      mockRequest.headers = {
        'content-type': 'application/didcomm-encrypted+json',
      };
      mockRequest.body = {};

      const result = await didcommAuthMiddleware(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        manager,
        veramoAgent
      );

      expect(result).toBeNull();
      expect(mockReply.code).toHaveBeenCalledWith(400);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Missing DIDComm message in request body',
        })
      );
    });

    it('should unpack valid DIDComm message from peer with active relationship', async () => {
      // Create a client DID and pack a message
      const clientKmsKey = generateKMSKey();
      const clientAgentWrapper = createDIDCommAgent({
        dbPath: join(process.cwd(), '.test-tmp', `client-${Date.now()}.sqlite`),
        kmsSecretKey: clientKmsKey,
      });
      const clientManager = new DIDCommManager(clientAgentWrapper);
      await clientManager.initialize();
      const clientDid = await clientManager.getOrCreateServiceDID('test-client');
      const serverDid = await manager.getOrCreateServiceDID('test-server');

      // Establish relationship
      await manager.addTrustedPeer(clientDid, 'test-client');
      await clientManager.addTrustedPeer(serverDid, 'test-server');

      // Pack a message from client
      const message = {
        type: 'https://openverifiable.org/ingest/1.0/request',
        id: `msg-${Date.now()}`,
        body: { data: 'test' },
        created_time: new Date().toISOString(),
      };
      const packedMessage = await clientManager.packMessage(message, serverDid);

      mockRequest.headers = {
        'content-type': 'application/didcomm-encrypted+json',
      };
      mockRequest.body = { message: packedMessage };

      const result = await didcommAuthMiddleware(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        manager,
        veramoAgent
      );

      expect(result).toEqual({
        senderDid: clientDid,
        body: { data: 'test' },
        messageType: 'https://openverifiable.org/ingest/1.0/request',
      });
      expect(mockReply.code).not.toHaveBeenCalled();
      
      await clientManager.shutdown();
    });

    it('should reject message from peer without active relationship', async () => {
      // Create a client DID but don't establish relationship
      const clientKmsKey = generateKMSKey();
      const clientAgentWrapper = createDIDCommAgent({
        dbPath: join(process.cwd(), '.test-tmp', `client-untrusted-${Date.now()}.sqlite`),
        kmsSecretKey: clientKmsKey,
      });
      const clientManager = new DIDCommManager(clientAgentWrapper);
      await clientManager.initialize();
      await clientManager.getOrCreateServiceDID('untrusted-client');
      const serverDid = await manager.getOrCreateServiceDID('test-server');

      // Pack a message from untrusted client (skip relationship check to allow packing)
      // The middleware will reject it during unpacking/relationship validation
      const message = {
        type: 'https://openverifiable.org/ingest/1.0/request',
        id: `msg-${Date.now()}`,
        body: { data: 'test' },
        created_time: new Date().toISOString(),
      };
      const packedMessage = await clientManager.packMessage(message, serverDid, true); // skipRelationshipCheck = true

      mockRequest.headers = {
        'content-type': 'application/didcomm-encrypted+json',
      };
      mockRequest.body = { message: packedMessage };

      const result = await didcommAuthMiddleware(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        manager,
        veramoAgent
      );

      // Veramo successfully unpacks the message, but relationship check fails
      expect(result).toBeNull();
      expect(mockReply.code).toHaveBeenCalledWith(403);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'No active relationship with this service',
          code: 'RELATIONSHIP_REQUIRED',
        })
      );
      
      await clientManager.shutdown();
    });

    it('should decrypt messages encrypted to relationship-specific pairwise DID', async () => {
      // 1. Create relationship (this creates pairwise DID)
      const clientKmsKey = generateKMSKey();
      const clientAgentWrapper = createDIDCommAgent({
        dbPath: join(process.cwd(), '.test-tmp', `client-pairwise-${Date.now()}.sqlite`),
        kmsSecretKey: clientKmsKey,
      });
      const clientManager = new DIDCommManager(clientAgentWrapper);
      await clientManager.initialize();
      const clientDid = await clientManager.getOrCreateServiceDID('client');
      const serverDid = await manager.getOrCreateServiceDID('test-server');

      // Establish relationship - this creates a pairwise DID
      await manager.acceptRelationship(clientDid, 'Test Client', ['test']);
      
      // Get the pairwise DID (not the service DID)
      const pairwiseDid = manager.getPairwiseDid(clientDid);
      expect(pairwiseDid).toBeDefined();
      expect(pairwiseDid).not.toBe(serverDid); // Should be different from service DID
      
      // Verify relationship lookup works (if method exists)
      if (typeof manager.findRelationshipByServerDid === 'function') {
        const relationship = manager.findRelationshipByServerDid(pairwiseDid!);
        expect(relationship).not.toBeNull();
        expect(relationship?.peerDid).toBe(clientDid);
      }

      // 2. Pack message to pairwise DID (not SERVICE_DID)
      const message = {
        id: 'test-msg-pairwise',
        type: 'test/message',
        from: clientDid,
        to: pairwiseDid!,
        body: { test: 'pairwise' },
      };

      const packedMessage = await clientManager.packMessage(message, pairwiseDid!, true);

      // 3. Verify middleware can decrypt it
      mockRequest.headers = {
        'content-type': 'application/didcomm-encrypted+json',
      };
      mockRequest.body = { message: packedMessage };

      const result = await didcommAuthMiddleware(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        manager,
        veramoAgent
      );

      // 4. Verify senderDid is extracted correctly
      expect(result).not.toBeNull();
      expect(result?.senderDid).toBe(clientDid);
      expect(result?.body).toBeDefined();
      expect(result?.messageType).toBe('test/message');
      expect(result?.body.test).toBe('pairwise');

      await clientManager.shutdown();
    });

    it('should allow relationship initialization messages without prior relationship', async () => {
      // Create a new client DID
      const clientKmsKey = generateKMSKey();
      const clientAgentWrapper = createDIDCommAgent({
        dbPath: join(process.cwd(), '.test-tmp', `client-new-${Date.now()}.sqlite`),
        kmsSecretKey: clientKmsKey,
      });
      const clientManager = new DIDCommManager(clientAgentWrapper);
      await clientManager.initialize();
      const clientDid = await clientManager.getOrCreateServiceDID('new-client');
      const serverDid = await manager.getOrCreateServiceDID('test-server');

      // Pack a relationship init message
      const message = {
        type: 'https://openverifiable.org/relationship/1.0/init-request',
        id: `msg-${Date.now()}`,
        body: {
          requesterDid: clientDid,
          requesterAlias: 'client',
          capabilities: ['upload'],
        },
        created_time: new Date().toISOString(),
      };
      const packedMessage = await clientManager.packMessage(message, serverDid, true);

      mockRequest.headers = {
        'content-type': 'application/didcomm-encrypted+json',
      };
      mockRequest.body = { message: packedMessage };

      const result = await didcommAuthMiddleware(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        manager,
        veramoAgent
      );

      expect(result).toEqual({
        senderDid: clientDid,
        body: message.body,
        messageType: 'https://openverifiable.org/relationship/1.0/init-request',
      });
      expect(mockReply.code).not.toHaveBeenCalled();
      
      await clientManager.shutdown();
    });

    it('should handle unpacking errors', async () => {
      mockRequest.headers = {
        'content-type': 'application/didcomm-encrypted+json',
      };
      mockRequest.body = { message: 'invalid-message' };

      const result = await didcommAuthMiddleware(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        manager,
        veramoAgent
      );

      expect(result).toBeNull();
      expect(mockReply.code).toHaveBeenCalledWith(400);
      // Veramo may return different error messages for invalid messages
      const sendCall = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(sendCall.code).toBe('DECRYPTION_FAILED');
      expect(sendCall.error).toBeDefined();
    });
  });

  describe('packDIDCommResponse', () => {
    it('should pack a response message', async () => {
      const responseBody = {
        status: 'success',
        data: 'test',
      };

      // Create a recipient DID
      const recipientKmsKey = generateKMSKey();
      const recipientAgentWrapper = createDIDCommAgent({
        dbPath: join(process.cwd(), '.test-tmp', `recipient-${Date.now()}.sqlite`),
        kmsSecretKey: recipientKmsKey,
      });
      const recipientManager = new DIDCommManager(recipientAgentWrapper);
      await recipientManager.initialize();
      const recipientDid = await recipientManager.getOrCreateServiceDID('recipient');
      const serverDid = await manager.getOrCreateServiceDID('test-server');

      // Establish relationship
      await manager.addTrustedPeer(recipientDid, 'recipient');

      const result = await packDIDCommResponse(
        responseBody,
        'test/response',
        recipientDid,
        manager
      );

      expect(result).toBeDefined();
      expect(typeof result).toBe('string');
      
      await recipientManager.shutdown();
    });

    it('should generate unique message IDs', async () => {
      // Create a recipient DID
      const recipientKmsKey = generateKMSKey();
      const recipientAgentWrapper = createDIDCommAgent({
        dbPath: join(process.cwd(), '.test-tmp', `recipient-ids-${Date.now()}.sqlite`),
        kmsSecretKey: recipientKmsKey,
      });
      const recipientManager = new DIDCommManager(recipientAgentWrapper);
      await recipientManager.initialize();
      const recipientDid = await recipientManager.getOrCreateServiceDID('recipient');
      const serverDid = await manager.getOrCreateServiceDID('test-server');

      // Establish relationship (both ways for proper DIDComm)
      await manager.addTrustedPeer(recipientDid, 'recipient');
      await recipientManager.addTrustedPeer(serverDid, 'server');

      const result1 = await packDIDCommResponse(
        {},
        'test/response',
        recipientDid,
        manager
      );

      const result2 = await packDIDCommResponse(
        {},
        'test/response',
        recipientDid,
        manager
      );

      // Unpack both using recipient's agent to check IDs are different
      const recipientAgent = recipientAgentWrapper.agent;
      const unpacked1 = await recipientAgent.unpackDIDCommMessage({ message: result1 });
      const unpacked2 = await recipientAgent.unpackDIDCommMessage({ message: result2 });

      expect(unpacked1.message.id).not.toBe(unpacked2.message.id);
      
      await recipientManager.shutdown();
    });

    it('should include timestamp', async () => {
      // Create a recipient DID
      const recipientKmsKey = generateKMSKey();
      const recipientAgentWrapper = createDIDCommAgent({
        dbPath: join(process.cwd(), '.test-tmp', `recipient-time-${Date.now()}.sqlite`),
        kmsSecretKey: recipientKmsKey,
      });
      const recipientManager = new DIDCommManager(recipientAgentWrapper);
      await recipientManager.initialize();
      const recipientDid = await recipientManager.getOrCreateServiceDID('recipient');
      const serverDid = await manager.getOrCreateServiceDID('test-server');

      // Establish relationship (both ways for proper DIDComm)
      await manager.addTrustedPeer(recipientDid, 'recipient');
      await recipientManager.addTrustedPeer(serverDid, 'server');

      const packed = await packDIDCommResponse(
        {},
        'test/response',
        recipientDid,
        manager
      );

      // Unpack using recipient's agent (the actual recipient)
      const recipientAgent = recipientAgentWrapper.agent;
      const unpacked = await recipientAgent.unpackDIDCommMessage({ message: packed });

      expect(unpacked.message.created_time).toBeDefined();
      expect(new Date(unpacked.message.created_time!).getTime()).toBeLessThanOrEqual(Date.now());
      
      await recipientManager.shutdown();
    });
  });
});
