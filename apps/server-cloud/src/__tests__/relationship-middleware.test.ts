// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DIDCommManager } from '@openverifiable/open-verifiable-id-sdk';
import { requireActiveRelationship, handleRelationshipInit, isRelationshipMessage } from '../middleware/relationship.js';
import type { FastifyRequest, FastifyReply } from 'fastify';

describe('Relationship Middleware', () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;
  let mockManager: Partial<DIDCommManager>;

  beforeEach(() => {
    mockRequest = {};

    mockReply = {
      code: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    };

    mockManager = {
      isTrustedPeer: vi.fn(),
      acceptRelationship: vi.fn(),
      getServiceDID: vi.fn().mockReturnValue('did:peer:server'),
      packMessage: vi.fn(),
    };
  });

  describe('requireActiveRelationship', () => {
    it('should return true if relationship is active', async () => {
      (mockManager.isTrustedPeer as ReturnType<typeof vi.fn>).mockResolvedValue(true);

      const result = await requireActiveRelationship(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        mockManager as DIDCommManager,
        'did:peer:client'
      );

      expect(result).toBe(true);
      expect(mockManager.isTrustedPeer).toHaveBeenCalledWith('did:peer:client');
    });

    it('should return false and send 403 if no active relationship', async () => {
      (mockManager.isTrustedPeer as ReturnType<typeof vi.fn>).mockResolvedValue(false);

      const result = await requireActiveRelationship(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        mockManager as DIDCommManager,
        'did:peer:unknown'
      );

      expect(result).toBe(false);
      expect(mockReply.code).toHaveBeenCalledWith(403);
      expect(mockReply.send).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'RELATIONSHIP_REQUIRED',
        })
      );
    });
  });

  describe('handleRelationshipInit', () => {
    it('should accept relationship initialization', async () => {
      const messageBody = {
        requesterDid: 'did:peer:client',
        requesterAlias: 'test-client',
        capabilities: ['upload'],
        purpose: 'Testing',
      };

      (mockManager.acceptRelationship as ReturnType<typeof vi.fn>).mockResolvedValue(
        'packed-acceptance-message'
      );

      const result = await handleRelationshipInit(
        messageBody,
        'did:peer:client',
        mockManager as DIDCommManager
      );

      expect(result.accepted).toBe(true);
      expect(result.response).toBe('packed-acceptance-message');
      expect(mockManager.acceptRelationship).toHaveBeenCalledWith(
        'did:peer:client',
        'test-client',
        ['upload']
      );
    });

    it('should validate relationship init request schema', async () => {
      const invalidBody = {
        // Missing required fields
        purpose: 'Testing',
      };

      (mockManager.acceptRelationship as ReturnType<typeof vi.fn>).mockResolvedValue('packed');

      await expect(
        handleRelationshipInit(
          invalidBody,
          'did:peer:client',
          mockManager as DIDCommManager
        )
      ).rejects.toThrow();
    });
  });

  describe('isRelationshipMessage', () => {
    it('should identify relationship initialization request', () => {
      const messageType = 'https://openverifiable.org/relationship/1.0/init-request';
      expect(isRelationshipMessage(messageType)).toBe(true);
    });

    it('should identify relationship initialization response', () => {
      const messageType = 'https://openverifiable.org/relationship/1.0/init-response';
      expect(isRelationshipMessage(messageType)).toBe(true);
    });

    it('should return false for non-relationship messages', () => {
      expect(isRelationshipMessage('https://openverifiable.org/ingest/1.0/request')).toBe(false);
      expect(isRelationshipMessage('https://openverifiable.org/verify/1.0/request')).toBe(false);
      expect(isRelationshipMessage('custom/message')).toBe(false);
    });
  });
});



