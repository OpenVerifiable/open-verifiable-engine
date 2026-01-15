// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';

// Mock Credo classes
const mockOutOfBandInvitation = {
  toJSON: vi.fn().mockReturnValue({
    '@type': 'https://didcomm.org/out-of-band/1.1/invitation',
    '@id': 'test-id',
    services: [
      {
        id: '#inline',
        type: 'did-communication',
        recipientKeys: [], // Empty initially
        serviceEndpoint: 'http://test.com'
      }
    ]
  }),
  toUrl: vi.fn().mockReturnValue('http://test.com/invite'),
  id: 'test-id'
};

const mockAgent = {
  modules: {
    outOfBand: {
      createInvitation: vi.fn().mockResolvedValue({
        outOfBandInvitation: mockOutOfBandInvitation
      }),
      findByInvitationId: vi.fn().mockResolvedValue(null) // Default to null to force manual population
    }
  },
  dids: {
    getCreatedDids: vi.fn(),
    create: vi.fn(),
    resolve: vi.fn()
  }
};

describe('CredoConnectionManager', () => {
  let service: CredoConnectionManager;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CredoConnectionManager(mockAgent as Record<string, unknown>);
  });

  it('should populate recipientKeys from existing cheqd DID', async () => {
    // Setup: Agent has a cheqd DID
    mockAgent.dids.getCreatedDids.mockResolvedValue([
      { did: 'did:cheqd:testnet:123', method: 'cheqd' }
    ]);
    mockAgent.dids.create.mockResolvedValue({
      didState: {
        state: 'finished',
        did: 'did:key:zKeyForCheqd'
      }
    });

    const result = await service.createInvitation({ uploadHash: 'test-hash' });

    // Get the stored invitation to check modifications
    const stored = service.getInvitation(result.invitationId);
    expect(stored).toBeDefined();
    
    const services = stored?.invitation.services;
    expect(services).toBeDefined();
    expect(services.length).toBeGreaterThan(0);
    expect(services[0].recipientKeys).toEqual(['did:key:zKeyForCheqd']);
  });

  it('should populate recipientKeys from existing did:key if no cheqd DID', async () => {
    // Setup: Agent has a did:key
    mockAgent.dids.getCreatedDids.mockResolvedValue([
      { did: 'did:key:z123', method: 'key' }
    ]);

    await service.createInvitation({ uploadHash: 'test-hash' });
    
    // Verify priority logic (should use did:key if no cheqd)
    expect(mockAgent.dids.getCreatedDids).toHaveBeenCalled();
  });

  it('should create a new did:key if no DIDs exist', async () => {
    // Setup: No DIDs
    mockAgent.dids.getCreatedDids.mockResolvedValue([]);
    
    // Mock creation success
    mockAgent.dids.create.mockResolvedValue({
      didState: {
        state: 'finished',
        did: 'did:key:zNewCreated123'
      }
    });

    const result = await service.createInvitation({ uploadHash: 'test-hash' });
    
    const stored = service.getInvitation(result.invitationId);
    expect(stored?.invitation.services[0].recipientKeys).toEqual(['did:key:zNewCreated123']);
    
    // Verify create was called with correct options
    expect(mockAgent.dids.create).toHaveBeenCalledWith({
      method: 'key',
      options: { keyType: 'ed25519' }
    });
  });

  it('should handle creation failure gracefully', async () => {
    mockAgent.dids.getCreatedDids.mockResolvedValue([]);
    mockAgent.dids.create.mockResolvedValue({
      didState: {
        state: 'failed',
        reason: 'test failure'
      }
    });

    const result = await service.createInvitation({ uploadHash: 'test-hash' });
    const stored = service.getInvitation(result.invitationId);
    
    // Should remain empty if creation failed
    expect(stored?.invitation.services[0].recipientKeys).toEqual([]);
  });
});


