// @ts-nocheck
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { DataSource } from 'typeorm';
import { Entities } from '@veramo/data-store';
import { DIDCommService } from '../services/didcomm-service.js';
import { packDIDCommResponse } from '../middleware/didcomm.js';
import { createDIDCommAgentPostgres, DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import { generateKMSKey } from '../utils/kms-key.js';

/**
 * End-to-End tests for server DIDComm integration
 * Tests server initialization, peer registration, and message handling
 * 
 * NOTE: These tests require Postgres. Make sure Postgres is running:
 * docker compose -f tools/dev-cluster/docker-compose.yml up -d postgres
 */
describe('Server DIDComm E2E', () => {
  let dbConnection: DataSource;
  let didcommService: DIDCommService;
  let serverManager: DIDCommManager;
  let serverDid: string;
  let clientManager: DIDCommManager;
  let clientDid: string;
  let clientAgentWrapper: ReturnType<typeof createDIDCommAgentPostgres>;

  beforeAll(async () => {
    // Create Postgres DataSource for testing
    dbConnection = new DataSource({
      type: 'postgres',
      url: process.env.OVE_DB_URL || process.env.TEST_DB_URL || 'postgres://postgres:password@localhost:5432/originvault',
      entities: Entities,
      synchronize: true, // Auto-create schema for tests
      dropSchema: true, // Wipe existing data to ensure KMS keys match
      logging: false,
    });
    
    try {
      await dbConnection.initialize();
    } catch (error) {
      console.warn('⚠️  Skipping Postgres E2E tests - database not reachable');
      console.warn('   Make sure Postgres is running: docker compose -f tools/dev-cluster/docker-compose.yml up -d postgres');
      console.warn('   Error:', error instanceof Error ? error.message : String(error));
      // Skip all tests if database is not available
      return;
    }

    // Initialize DIDComm service with Postgres connection
    didcommService = new DIDCommService(dbConnection);
    const { manager, serviceDid } = await didcommService.initialize();
    serverManager = manager;
    serverDid = serviceDid;
    
    // Ensure server DID is fully initialized with encryption keys
    await serverManager.getOrCreateServiceDID('server-cloud');
    
    // Verify server DID has keys
    const serverAgent = didcommService.getAgent();
    const serverIdentifier = await serverAgent.didManagerGet({ did: serverDid });
    if (!serverIdentifier.keys || serverIdentifier.keys.length === 0) {
      throw new Error(`Server DID ${serverDid} has no keys`);
    }
    console.log(`✅ Server DID initialized with ${serverIdentifier.keys.length} keys`);

    // Create a client using Postgres (same connection, different KMS key for isolation)
    const clientKmsKey = generateKMSKey();
    clientAgentWrapper = createDIDCommAgentPostgres({
      dbConnection,
      kmsSecretKey: clientKmsKey,
    });
    await clientAgentWrapper.ensureInitialized();
    clientManager = new DIDCommManager(clientAgentWrapper);
    await clientManager.initialize();
    clientDid = await clientManager.getOrCreateServiceDID('test-client');

    // Establish trust
    await serverManager.addTrustedPeer(clientDid, 'test-client');
    await clientManager.addTrustedPeer(serverDid, 'server');
  }, 15000);

  afterAll(async () => {
    if (clientManager) {
      await clientManager.shutdown();
    }
    if (didcommService) {
      await didcommService.shutdown();
    }
    if (dbConnection && dbConnection.isInitialized) {
      await dbConnection.destroy();
    }
  });

  it('should initialize server with DID', () => {
    if (!dbConnection?.isInitialized) {
      console.warn('Skipping test - database not initialized');
      return;
    }
    expect(serverDid).toBeDefined();
    expect(serverDid).toContain('did:peer:');
    expect(serverManager).toBeDefined();
  });

  it('should register and list trusted peers', async () => {
    if (!dbConnection?.isInitialized) {
      console.warn('Skipping test - database not initialized');
      return;
    }
    const peers = await serverManager.listTrustedPeers();
    expect(peers).toBeDefined();
    expect(peers.length).toBeGreaterThan(0);

    const testClient = peers.find(p => p.alias === 'test-client');
    expect(testClient).toBeDefined();
    expect(testClient?.did).toBeDefined();
    expect(testClient?.did).toContain('did:peer:');
    // Verify the client DID is in the list (might be different due to DID creation timing)
    const clientInList = peers.some(p => p.did === clientDid);
    expect(clientInList).toBe(true);
  });

  it('should verify peer trust', async () => {
    if (!dbConnection?.isInitialized) {
      console.warn('Skipping test - database not initialized');
      return;
    }
    const isTrusted = await serverManager.isTrustedPeer(clientDid);
    expect(isTrusted).toBe(true);

    const untrustedDid = 'did:peer:fake123';
    const isUntrusted = await serverManager.isTrustedPeer(untrustedDid);
    expect(isUntrusted).toBe(false);
  });

  it('should pack and unpack messages between client and server', async () => {
    if (!dbConnection?.isInitialized) {
      console.warn('Skipping test - database not initialized');
      return;
    }
    // Client sends message to server
    const clientMessage = {
      type: 'https://openverifiable.org/test/1.0',
      id: `msg-${Date.now()}`,
      body: {
        action: 'test',
        data: 'Hello Server',
      },
      created_time: new Date().toISOString(),
    };

    const packedFromClient = await clientManager.packMessage(clientMessage, serverDid);
    
    // Server unpacks using manager (which uses Veramo agent internally)
    const unpacked = await serverManager.unpackMessage(packedFromClient);
    const receivedByServer = unpacked.message;
    const senderDid = unpacked.senderDid || '';

    expect(senderDid).toBe(clientDid);
    expect(receivedByServer.type).toBe(clientMessage.type);
    expect(receivedByServer.body).toEqual(clientMessage.body);

    // Server responds
    const serverResponse = {
      status: 'success',
      result: 'Processed',
    };

    const packedFromServer = await packDIDCommResponse(
      serverResponse,
      'https://openverifiable.org/test/1.0/response',
      clientDid,
      serverManager
    );

    // Client unpacks response using Veramo agent directly (supports ECDH-1PU)
    const clientAgent = clientAgentWrapper.agent;
    const unpackedClient = await clientAgent.unpackDIDCommMessage({
      message: packedFromServer,
    });
    const receivedByClient = unpackedClient.message;

    expect(receivedByClient.body).toEqual(serverResponse);
  });

  it('should handle OVE-specific message types', async () => {
    if (!dbConnection?.isInitialized) {
      console.warn('Skipping test - database not initialized');
      return;
    }
    // Test Ingest Request
    const ingestRequest = {
      type: 'https://openverifiable.org/ingest/1.0/request',
      id: `msg-${Date.now()}`,
      body: {
        file: Buffer.from('test data').toString('base64'),
        filename: 'test.txt',
        mimeType: 'text/plain',
        size: 9,
        entityId: 'did:key:z6Mktest',
      },
      created_time: new Date().toISOString(),
    };

    const packed = await clientManager.packMessage(ingestRequest, serverDid);
    const unpacked = await serverManager.unpackMessage(packed);
    const message = unpacked.message;

    expect(message.type).toBe('https://openverifiable.org/ingest/1.0/request');
    expect(message.body.filename).toBe('test.txt');

    // Test Verify Request
    const verifyRequest = {
      type: 'https://openverifiable.org/verify/1.0/request',
      id: `msg-${Date.now()}`,
      body: {
        hash: 'abc123',
      },
      created_time: new Date().toISOString(),
    };

    const packedVerify = await clientManager.packMessage(verifyRequest, serverDid);
    const unpackedVerify = await serverManager.unpackMessage(packedVerify);
    const verifyMessage = unpackedVerify.message;

    expect(verifyMessage.type).toBe('https://openverifiable.org/verify/1.0/request');
    expect(verifyMessage.body.hash).toBe('abc123');
  });

  it('should handle concurrent messages', async () => {
    if (!dbConnection?.isInitialized) {
      console.warn('Skipping test - database not initialized');
      return;
    }
    const messageCount = 10;
    const messages = Array.from({ length: messageCount }, (_, i) => ({
      type: 'https://example.com/concurrent/1.0',
      id: `msg-${Date.now()}-${i}`,
      body: {
        index: i,
        data: `Message ${i}`,
      },
      created_time: new Date().toISOString(),
    }));

    // Send all messages concurrently
    const packedMessages = await Promise.all(
      messages.map(msg => clientManager.packMessage(msg, serverDid))
    );

    // Unpack all messages concurrently using manager
    const unpackedMessages = await Promise.all(
      packedMessages.map(packed => serverManager.unpackMessage(packed))
    );

    // Verify all messages were processed correctly
    for (let i = 0; i < messageCount; i++) {
      expect(unpackedMessages[i].message.body).toEqual(messages[i].body);
      expect(unpackedMessages[i].senderDid).toBe(clientDid);
    }
  });

  it('should maintain service DID across restarts', async () => {
    if (!dbConnection?.isInitialized) {
      console.warn('Skipping test - database not initialized');
      return;
    }
    const originalDid = serverDid;

    // Simulate restart by getting the same DID again
    const sameDid = await serverManager.getOrCreateServiceDID('server-cloud');

    expect(sameDid).toBe(originalDid);
  });
});

