// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setupConnectionListeners, handleBasicMessage, sendWelcomeAndMenu } from '../services/autonomous-agent.js';
import { BasicMessageEventTypes } from '@credo-ts/core/build/index.js';

describe('Autonomous Agent Service', () => {
  let mockAgent: Record<string, unknown>;
  let mockConnectionService: Record<string, unknown>;
  let mockEngine: Record<string, unknown>;
  let mockFastify: Record<string, unknown>;

  beforeEach(() => {
    mockAgent = {
      events: {
        on: vi.fn(),
      },
      basicMessages: {
        sendMessage: vi.fn(),
      },
      modules: {
        outOfBand: {
          findById: vi.fn(),
        },
        issueCredential: {},
      },
    };

    mockConnectionService = {
      getConnection: vi.fn(),
      getInvitation: vi.fn(),
      storeConnection: vi.fn(),
    };

    mockEngine = {
      verify: vi.fn(),
    };

    mockFastify = {
      log: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
    };
  });

  describe('setupConnectionListeners', () => {
    it('should register event listeners', () => {
      setupConnectionListeners(mockAgent as any, mockConnectionService as any, mockEngine, mockFastify);
      expect((mockAgent.events as any).on).toHaveBeenCalledWith('ConnectionStateChanged', expect.any(Function));
      expect((mockAgent.events as any).on).toHaveBeenCalledWith(BasicMessageEventTypes.BasicMessageStateChanged, expect.any(Function));
    });

    it('should link metadata when outOfBandId is present', async () => {
      setupConnectionListeners(mockAgent, mockConnectionService, mockEngine, mockFastify);
      
      const calls = (mockAgent.events as { on?: { mock?: { calls: Array<Array<unknown>> } } }).on?.mock?.calls || [];
      const handler = calls.find((call: Array<unknown>) => call[0] === 'ConnectionStateChanged')?.[1] as ((event: Record<string, unknown>) => Promise<void>) | undefined;
      
      // Mock OOB metadata lookup
      const oobId = 'oob-123';
      const uploadHash = 'hash-123';
      
      // Mock the connection service's getMetadataForOutOfBandId method
      (mockConnectionService as any).getMetadataForOutOfBandId = vi.fn().mockReturnValue({
        uploadHash
      });

      await handler({
        payload: {
          connectionRecord: {
            id: 'conn-123',
            state: 'request',
            outOfBandId: oobId,
          },
          previousState: 'invitation-sent',
        },
      });

      // Verify getMetadataForOutOfBandId was called with the OOB ID
      expect((mockConnectionService as any).getMetadataForOutOfBandId).toHaveBeenCalledWith(oobId);
      expect(mockConnectionService.storeConnection).toHaveBeenCalledWith('conn-123', expect.objectContaining({
        metadata: { uploadHash }
      }));
    });
  });

  describe('handleBasicMessage', () => {
    it('should send welcome menu on "help"', async () => {
      const connId = 'conn-1';
      await handleBasicMessage(mockAgent, mockConnectionService, mockEngine, {
        connectionId: connId,
        content: 'help',
        role: 'receiver'
      }, mockFastify);

      expect(mockAgent.basicMessages.sendMessage).toHaveBeenCalledWith(connId, expect.stringContaining('Welcome'));
    });

    it('should suggest offer on "offer" command if upload exists', async () => {
      const connId = 'conn-1';
      const uploadHash = 'hash-abc';
      
      mockConnectionService.getConnection.mockReturnValue({
        metadata: { uploadHash }
      });

      await handleBasicMessage(mockAgent, mockConnectionService, mockEngine, {
        connectionId: connId,
        content: 'offer',
        role: 'receiver'
      }, mockFastify);

      expect(mockAgent.basicMessages.sendMessage).toHaveBeenCalledWith(connId, expect.stringContaining(uploadHash));
    });

    it('should handle "offer" command when no upload exists', async () => {
      const connId = 'conn-1';
      
      mockConnectionService.getConnection.mockReturnValue({
        metadata: {}
      });

      await handleBasicMessage(mockAgent, mockConnectionService, mockEngine, {
        connectionId: connId,
        content: 'offer',
        role: 'receiver'
      }, mockFastify);

      expect(mockAgent.basicMessages.sendMessage).toHaveBeenCalledWith(connId, expect.stringContaining('No active upload session'));
    });
  });
});










