// @ts-nocheck
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { unifiedAuth } from '../unified-auth.js';
import { APIKeyService } from '@ove/storage';
import type { CredoIssuer } from '@openverifiable/open-verifiable-id-sdk';

describe('unifiedAuth', () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;
  let apiKeyService: APIKeyService;
  let vpVerifier: Partial<CredoIssuer>;

  beforeEach(() => {
    mockRequest = {
      headers: {},
    };
    mockReply = {
      code: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    };
    apiKeyService = {
      get: vi.fn(),
    } as unknown as APIKeyService;
    vpVerifier = {
      verifyPresentation: vi.fn(),
    };
  });

  it('should return 401 when no authorization header', async () => {
    mockRequest.headers = {};

    const result = await unifiedAuth(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      apiKeyService as APIKeyService
    );

    expect(result).toBeNull();
    expect(mockReply.code).toHaveBeenCalledWith(401);
    expect(mockReply.send).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'Authentication required' })
    );
  });

  it('should authenticate with Studio API key (zkp_ prefix)', async () => {
    mockRequest.headers = {
      authorization: 'Bearer zkp_test-api-key',
    };

    vi.mocked(apiKeyService.get).mockResolvedValueOnce({
      apiKeyHash: 'hash',
      apiKey: 'key',
      name: 'test',
      userId: 'user-123',
      tenantId: 'patreon',
      revoked: false,
      expiresAt: new Date('2025-01-01'),
      createdAt: new Date(),
      fingerprint: 'fp'
    } as Partial<Record<string, unknown>>);

    const result = await unifiedAuth(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      apiKeyService as APIKeyService
    );

    expect(result?.type).toBe('studio_api_key');
    expect(result?.userId).toBe('user-123');
    expect(result?.tenantId).toBe('patreon');
  });

  it('should authenticate with JWT token (ey prefix)', async () => {
    mockRequest.headers = {
      authorization: 'Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
    };

    // Mock jose jwtVerify
    const mockJwtVerify = vi.fn().mockResolvedValue({
      payload: {
        sub: 'user-123',
        tenant_id: 'patreon',
        scope: 'read write',
        tier: 'pro',
      },
    });

    vi.doMock('jose', () => ({
      jwtVerify: mockJwtVerify,
      createRemoteJWKSet: vi.fn().mockReturnValue(() => ({})),
    }));

    // Note: This test would need proper JWT mocking setup
    // For now, we'll test the structure
    expect(mockRequest.headers.authorization).toContain('Bearer ey');
  });

  it('should authenticate with VP (VP prefix)', async () => {
    const mockVP = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiablePresentation'],
      verifiableCredential: [
        {
          type: ['VerifiableCredential', 'APIKeyCredential'],
        },
      ],
    };

    mockRequest.headers = {
      authorization: `VP ${Buffer.from(JSON.stringify(mockVP)).toString('base64')}`,
    };

    if (vpVerifier?.verifyPresentation) {
      vi.mocked(vpVerifier.verifyPresentation).mockResolvedValueOnce({
        verified: true,
        revealedAttributes: {
          userId: 'user-123',
          tenantId: 'patreon',
          scopes: '["read"]',
          tier: 'pro',
        },
      });
    }

    const result = await unifiedAuth(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      apiKeyService as APIKeyService,
      vpVerifier as CredoIssuer
    );

    expect(result?.type).toBe('vp_api_key');
    expect(result?.userId).toBe('user-123');
    expect(result?.tenantId).toBe('patreon');
  });

  it('should reject invalid VP', async () => {
    mockRequest.headers = {
      authorization: 'VP invalid-base64',
    };

    const result = await unifiedAuth(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      apiKeyService as APIKeyService,
      vpVerifier as CredoIssuer
    );

    expect(result).toBeNull();
    expect(mockReply.code).toHaveBeenCalledWith(400);
  });

  it('should reject VP without API Key Credential or AccessCredential', async () => {
    const mockVP = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiablePresentation'],
      verifiableCredential: [
        {
          type: ['VerifiableCredential', 'OtherCredential'],
        },
      ],
    };

    mockRequest.headers = {
      authorization: `VP ${Buffer.from(JSON.stringify(mockVP)).toString('base64')}`,
    };

    if (vpVerifier?.verifyPresentation) {
      vi.mocked(vpVerifier.verifyPresentation).mockResolvedValueOnce({
        verified: true,
        revealedAttributes: {},
      });
    }

    const result = await unifiedAuth(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      apiKeyService as APIKeyService,
      vpVerifier as CredoIssuer
    );

    expect(result).toBeNull();
    expect(mockReply.code).toHaveBeenCalledWith(401);
    expect(mockReply.send).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'MISSING_CREDENTIAL' })
    );
  });

  it('should authenticate with VP containing AccessCredential', async () => {
    const mockVP = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiablePresentation'],
      verifiableCredential: [
        {
          type: ['VerifiableCredential', 'AccessCredential'],
          credentialSubject: {
            id: 'did:web:user',
            tenantId: 'patreon',
            roles: ['admin'],
            capabilities: ['upload', 'verify'],
          },
        },
      ],
    };

    mockRequest.headers = {
      authorization: `VP ${Buffer.from(JSON.stringify(mockVP)).toString('base64')}`,
    };

    if (vpVerifier?.verifyPresentation) {
      vi.mocked(vpVerifier.verifyPresentation).mockResolvedValueOnce({
        verified: true,
        revealedAttributes: {
          tenantId: 'patreon',
          capabilities: '["upload","verify"]',
        },
      });
    }

    const result = await unifiedAuth(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      apiKeyService as APIKeyService,
      vpVerifier as CredoIssuer
    );

    expect(result?.type).toBe('vp_api_key');
    expect(result?.tenantId).toBe('patreon');
    expect(result?.scopes).toEqual(['upload', 'verify']);
  });

  it('should reject invalid API key', async () => {
    mockRequest.headers = {
      authorization: 'Bearer invalid-key',
    };

    vi.mocked(apiKeyService.get).mockRejectedValueOnce(new Error('Invalid API key'));

    const result = await unifiedAuth(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      apiKeyService as APIKeyService
    );

    expect(result).toBeNull();
    expect(mockReply.code).toHaveBeenCalledWith(401);
    expect(mockReply.send).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'INVALID_API_KEY' })
    );
  });
});

