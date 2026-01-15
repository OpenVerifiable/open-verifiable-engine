// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setupConnectionListeners, handleBasicMessage } from '../services/autonomous-agent.js';

// Mock factories
const createMockAgent = () => ({
  events: { on: vi.fn() },
  basicMessages: { sendMessage: vi.fn() },
  // Mock both API locations to cover all bases
  outOfBand: { findById: vi.fn() }, 
  modules: { outOfBand: { findById: vi.fn() }, issueCredential: {} }, 
  config: { label: 'test-agent' }
});

const createMockConnectionService = () => ({
  getConnection: vi.fn(),
  getInvitation: vi.fn(),
  getMetadataForOutOfBandId: vi.fn(),
  storeConnection: vi.fn(),
});

describe('Agent Metadata Linking Debug', () => {
  let agent: Record<string, unknown>;
  let connectionService: Record<string, unknown>;
  let engine: Record<string, unknown>;
  let fastify: Record<string, unknown>;
  let didExchangeHandler: (args: Record<string, unknown>) => Promise<void>;

  beforeEach(() => {
    agent = createMockAgent();
    connectionService = createMockConnectionService();
    engine = { verify: vi.fn() };
    fastify = { log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };

    // Setup listener
    setupConnectionListeners(agent as any, connectionService as any, engine, fastify);
    // Capture the handler
    const call = (agent.events as { on?: { mock?: { calls: Array<Array<unknown>> } } }).on?.mock?.calls.find((c: Array<unknown>) => c[0] === 'ConnectionStateChanged');
    if (call) didExchangeHandler = call[1] as (args: Record<string, unknown>) => Promise<void>;
  });

  it('should have registered the handler', () => {
    expect(didExchangeHandler).toBeDefined();
  });

  it('FAIL CASE: Should log warning if OOB lookup fails', async () => {
    // Setup: No OOB metadata found
    (connectionService.getMetadataForOutOfBandId as any).mockImplementation(() => {
      throw new Error('Record not found');
    });
    
    await didExchangeHandler({
      payload: {
        connectionRecord: { id: 'conn-1', state: 'request', outOfBandId: 'oob-missing' },
        previousState: 'invitation-sent'
      }
    });

    // Should attempt to store connection anyway
    expect(connectionService.storeConnection).toHaveBeenCalledWith('conn-1', expect.objectContaining({
      connectionId: 'conn-1',
      state: 'request'
    }));
    
    // Should log the warning
    expect((fastify.log as any).warn).toHaveBeenCalledWith(
      expect.objectContaining({ err: expect.any(Error) }), 
      expect.stringContaining('Failed to link connection')
    );
  });

  it('SUCCESS CASE: Should link metadata if Invitation is found', async () => {
    const uploadHash = 'file-hash-success';
    const oobId = 'oob-real';

    // Mock successful OOB metadata lookup
    (connectionService.getMetadataForOutOfBandId as any).mockReturnValue({
      uploadHash
    });
    
    // Mock previous connection state (empty)
    (connectionService.getConnection as any).mockReturnValue(null);

    await didExchangeHandler({
      payload: {
        connectionRecord: { id: 'conn-success', state: 'completed', outOfBandId: oobId },
        previousState: 'response-sent'
      }
    });

    // 1. Verify OOB metadata lookup was called
    expect(connectionService.getMetadataForOutOfBandId).toHaveBeenCalledWith(oobId);

    // 2. CRITICAL: Verify storeConnection was called WITH metadata
    expect(connectionService.storeConnection).toHaveBeenCalledWith('conn-success', expect.objectContaining({
      metadata: { uploadHash }
    }));
    
    // 3. Verify Welcome message mentions the upload
    // Note: sendWelcomeAndMenu calls getConnection internally to get the hash
    // So we need to mock getConnection to return what we just stored
    // But in the test environment, the mock isn't stateful unless we implement it.
    // However, the `sendWelcomeAndMenu` call inside the handler uses the LOCAL `uploadHash` derived from metadata?
    // No, my code does: `const connection = connectionService.getConnection(connectionRecord.id);`
    // So `storeConnection` MUST update the state that `getConnection` reads.
    // Since these are mocks, `getConnection` won't auto-update.
    // But we can verify `sendWelcomeAndMenu` was CALLED with the right args?
    // Wait, `sendWelcomeAndMenu` is imported. I can't spy on it easily if it's in the same file unless I mock the module.
    // But I can inspect the `agent.basicMessages.sendMessage` call.
    
    // Actually, in my implementation:
    // await sendWelcomeAndMenu(agent, connectionRecord.id, uploadHash);
    // It passes `uploadHash` directly!
    // Let's check `autonomous-agent.ts` implementation:
    /*
      try {
        const connection = connectionService.getConnection(connectionRecord.id);
        const uploadHash = connection?.metadata?.uploadHash as string | undefined;
        await sendWelcomeAndMenu(agent, connectionRecord.id, uploadHash);
      }
    */
    // Ah! It reads back from connectionService!
    // So if connectionService mock doesn't update its state, this will fail.
    // I need to update the mock behavior.
  });
});

