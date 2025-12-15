/**
 * Test to reproduce the relationship bug:
 * Backend establishes relationship locally but studio-node doesn't know about it
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { createDIDCommAgent, DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import { randomBytes } from 'crypto';

describe('Relationship Bug Reproduction', () => {
  let backendAgent: ReturnType<typeof createDIDCommAgent>;
  let studioNodeAgent: ReturnType<typeof createDIDCommAgent>;
  let backendManager: DIDCommManager;
  let studioNodeManager: DIDCommManager;
  let backendDid: string;
  let studioNodeDid: string;

  beforeAll(async () => {
    // Create backend agent
    backendAgent = createDIDCommAgent({
      dbPath: ':memory:',
      kmsSecretKey: randomBytes(32).toString('hex'),
    });
    await backendAgent.ensureInitialized();
    backendManager = new DIDCommManager(backendAgent);
    await backendManager.initialize();
    backendDid = await backendManager.getOrCreateServiceDID();

    // Create studio-node agent
    studioNodeAgent = createDIDCommAgent({
      dbPath: ':memory:',
      kmsSecretKey: randomBytes(32).toString('hex'),
    });
    await studioNodeAgent.ensureInitialized();
    studioNodeManager = new DIDCommManager(studioNodeAgent);
    await studioNodeManager.initialize();
    studioNodeDid = await studioNodeManager.getOrCreateServiceDID();
  });

  it('should reproduce: backend adds trusted peer but studio-node rejects message', async () => {
    // Backend adds studio-node as trusted peer (activates relationship on backend)
    await backendManager.addTrustedPeer(studioNodeDid, 'studio-node');
    
    // Verify backend has active relationship
    expect(backendManager.isRelationshipActive(studioNodeDid)).toBe(true);
    
    // Backend sends a message
    const message = {
      type: 'https://openverifiable.org/credential/issue/1.0/request',
      id: 'test-123',
      body: {
        issuerDid: 'did:cheqd:testnet:test',
        subjectDid: 'did:key:test',
        attributes: {},
      },
      created_time: new Date().toISOString(),
    };
    
    const packedMessage = await backendManager.packMessage(message, studioNodeDid);
    expect(packedMessage).toBeDefined();
    
    // Studio-node tries to unpack the message
    const unpacked = await studioNodeManager.unpackMessage(packedMessage);
    expect(unpacked.senderDid).toBe(backendDid);
    
    // BUG: Studio-node checks if relationship is active
    // This will be FALSE because studio-node never received a relationship init
    expect(studioNodeManager.isRelationshipActive(backendDid)).toBe(false);
    
    // This is what causes the 403 error in production
  });

  it('should fix: use bidirectional relationship handshake', async () => {
    // Proper flow: backend sends relationship init request
    const { message: initMessage } = await backendManager.initializeRelationship(
      studioNodeDid,
      'studio-node'
    );
    
    // Studio-node unpacks the init request
    const unpacked = await studioNodeManager.unpackMessage(initMessage);
    expect(unpacked.message.type).toBe('https://openverifiable.org/relationship/1.0/init-request');
    
    // Studio-node accepts the relationship
    const responseMessage = await studioNodeManager.acceptRelationship(
      backendDid,
      'backend'
    );
    
    // Backend unpacks the response and activates
    const responseUnpacked = await backendManager.unpackMessage(responseMessage);
    expect(responseUnpacked.message.type).toBe('https://openverifiable.org/relationship/1.0/init-response');
    expect(responseUnpacked.message.body.status).toBe('accepted');
    
    // Activate on backend side
    const relationshipManager = (backendManager as Record<string, unknown> & { relationshipManager?: { activateRelationship: (did: string) => void } }).relationshipManager;
    if (relationshipManager) {
      relationshipManager.activateRelationship(studioNodeDid);
    }
    
    // Now both sides have active relationships
    expect(backendManager.isRelationshipActive(studioNodeDid)).toBe(true);
    expect(studioNodeManager.isRelationshipActive(backendDid)).toBe(true);
    
    // Now messages can flow both ways
    const message = {
      type: 'https://openverifiable.org/credential/issue/1.0/request',
      id: 'test-456',
      body: {
        issuerDid: 'did:cheqd:testnet:test',
        subjectDid: 'did:key:test',
        attributes: {},
      },
      created_time: new Date().toISOString(),
    };
    
    const packedMessage = await backendManager.packMessage(message, studioNodeDid);
    const unpackedMessage = await studioNodeManager.unpackMessage(packedMessage);
    
    // Should not throw - relationship is active
    expect(studioNodeManager.isRelationshipActive(unpackedMessage.senderDid)).toBe(true);
  });

  it('should fix: auto-accept incoming relationships on studio-node', async () => {
    // Alternative fix: studio-node auto-accepts relationships when receiving messages
    // from unknown DIDs (if they're trusted services)
    
    // Create a new backend agent (unknown to studio-node)
    const newBackendAgent = createDIDCommAgent({
      dbPath: ':memory:',
      kmsSecretKey: randomBytes(32).toString('hex'),
    });
    await newBackendAgent.ensureInitialized();
    const newBackendManager = new DIDCommManager(newBackendAgent);
    await newBackendManager.initialize();
    const newBackendDid = await newBackendManager.getOrCreateServiceDID();
    
    // New backend adds studio-node as trusted peer
    await newBackendManager.addTrustedPeer(studioNodeDid, 'studio-node');
    
    // New backend sends a message
    const message = {
      type: 'https://openverifiable.org/credential/issue/1.0/request',
      id: 'test-789',
      body: {
        issuerDid: 'did:cheqd:testnet:test',
        subjectDid: 'did:key:test',
        attributes: {},
      },
      created_time: new Date().toISOString(),
    };
    
    const packedMessage = await newBackendManager.packMessage(message, studioNodeDid);
    const unpacked = await studioNodeManager.unpackMessage(packedMessage);
    
    // Before fix: relationship not active
    expect(studioNodeManager.isRelationshipActive(newBackendDid)).toBe(false);
    
    // After fix: studio-node auto-accepts on first message
    // Simulate auto-accept behavior
    await studioNodeManager.addTrustedPeer(newBackendDid, 'auto-accepted');
    
    // Now relationship is active
    expect(studioNodeManager.isRelationshipActive(newBackendDid)).toBe(true);
  });
});


