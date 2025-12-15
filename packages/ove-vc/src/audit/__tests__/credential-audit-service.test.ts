import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CredentialAuditService, type AuditRecord } from '../credential-audit-service.js';
import type { TAgent } from '@veramo/core';

// Type alias for test compatibility
type VeramoAgent = TAgent<Record<string, unknown>>;
import type { W3CVerifiableCredential } from '@veramo/core';
import type { Pool } from 'pg';

describe('CredentialAuditService', () => {
  let mockAgent: VeramoAgent & {
    cheqdCreateResource?: (args: Record<string, unknown>) => Promise<{ resourceId: string }>;
    cheqdGetResource?: (args: Record<string, unknown>) => Promise<{ data: string }>;
    keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
  };
  let mockPool: Pool;
  let service: CredentialAuditService;

  const mockCredential: W3CVerifiableCredential = {
    '@context': ['https://www.w3.org/2018/credentials/v1'],
    id: 'urn:uuid:test-cred-123',
    type: ['VerifiableCredential', 'TenantMembershipCredential'],
    issuer: 'did:cheqd:patreon',
    issuanceDate: '2025-01-15T00:00:00Z',
    credentialSubject: {
      id: 'did:logto:user123',
      tenantId: 'patreon',
      role: 'creator',
    },
    proof: {
      type: 'Ed25519Signature2020',
      created: '2025-01-15T00:00:00Z',
      proofPurpose: 'assertionMethod',
      verificationMethod: 'did:cheqd:patreon#key-1',
      proofValue: 'test-proof-value',
    },
  };

  beforeEach(() => {
    mockAgent = {
      cheqdCreateResource: vi.fn(),
      cheqdGetResource: vi.fn(),
      keyManagerGetKeyManagementSystems: vi.fn().mockResolvedValue(['local']),
    } as VeramoAgent & {
      cheqdCreateResource?: (args: Record<string, unknown>) => Promise<{ resourceId: string }>;
      cheqdGetResource?: (args: Record<string, unknown>) => Promise<{ data: string }>;
      keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
    };

    mockPool = {
      query: vi.fn(),
    } as Pool;

    service = new CredentialAuditService(mockAgent, mockPool);
  });

  describe('computeAuditHash (privacy-preserving)', () => {
    it('should compute hash excluding credentialSubject (PII)', () => {
      const hash1 = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      
      // Hash should be same if only credentialSubject changes (privacy-preserving)
      const credWithDifferentSubject: W3CVerifiableCredential = {
        ...mockCredential,
        credentialSubject: {
          id: 'did:logto:different-user',
          tenantId: 'different-tenant',
        },
      } as W3CVerifiableCredential;
      const hash2 = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(credWithDifferentSubject);

      // Privacy: Hash should be same (excludes credentialSubject)
      // Only includes: id, issuer, issuanceDate, type
      expect(hash1).toBe(hash2);
    });

    it('should include credential ID, issuer, issuance date, and type in hash', () => {
      const hash1 = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      
      // Change credential ID (should change hash)
      const credWithDifferentId: W3CVerifiableCredential = {
        ...mockCredential,
        id: 'urn:uuid:different-id',
      } as W3CVerifiableCredential;
      const hash2 = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(credWithDifferentId);

      expect(hash1).not.toBe(hash2);

      // Change issuer (should change hash)
      const credWithDifferentIssuer: W3CVerifiableCredential = {
        ...mockCredential,
        issuer: 'did:cheqd:different',
      } as W3CVerifiableCredential;
      const hash3 = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(credWithDifferentIssuer);

      expect(hash1).not.toBe(hash3);
    });

    it('should produce same hash for same credential metadata', () => {
      const hash1 = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const hash2 = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);

      expect(hash1).toBe(hash2);
    });
  });

  describe('logCredentialIssuance', () => {
    it('should store privacy-preserving audit record on Cheqd', async () => {
      const mockResourceId = 'resource-123';
      vi.mocked(mockAgent.cheqdCreateResource!).mockResolvedValue({
        resourceId: mockResourceId,
      });

      const result = await service.logCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon',
        { includeMetadata: false }
      );

      expect(mockAgent.cheqdCreateResource).toHaveBeenCalledWith(
        expect.objectContaining({
          collectionId: expect.stringContaining('audit'),
          resourceName: expect.stringContaining('audit-'),
          resourceType: 'application/json',
          data: expect.stringContaining('credentialHash'),
          kms: 'local',
          issuerDid: 'did:cheqd:patreon',
        })
      );

      // Verify stored data is privacy-preserving
      const callArgs = vi.mocked(mockAgent.cheqdCreateResource!).mock.calls[0][0];
      const storedData = JSON.parse(callArgs.data) as AuditRecord;
      
      expect(storedData.credentialHash).toBeDefined();
      expect(storedData.issuedAt).toBeDefined();
      expect(storedData.status).toBe('active');
      
      // Privacy: Should NOT include PII
      const storedDataObj = storedData as Record<string, unknown>;
      expect(storedDataObj.userId).toBeUndefined();
      expect(storedDataObj.tenantId).toBeUndefined();
      expect(storedDataObj.email).toBeUndefined();

      expect(result.resourceId).toBe(mockResourceId);
      expect(result.auditHash).toBeDefined();
    });

    it('should cache pointer in DB (not duplicate data)', async () => {
      const mockResourceId = 'resource-123';
      vi.mocked(mockAgent.cheqdCreateResource!).mockResolvedValue({
        resourceId: mockResourceId,
      });

      await service.logCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      // Verify DB only stores pointer, not credential data
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO credential_audit_cache'),
        expect.arrayContaining([
          expect.any(String), // audit_hash
          mockResourceId, // cheqd_resource_id (pointer)
          'did:cheqd:patreon', // issuer_did
        ])
      );
    });

    it('should include metadata only if explicitly requested', async () => {
      vi.mocked(mockAgent.cheqdCreateResource!).mockResolvedValue({
        resourceId: 'resource-123',
      });

      await service.logCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon',
        {
          includeMetadata: true,
          metadata: { customField: 'value' },
        }
      );

      const callArgs = vi.mocked(mockAgent.cheqdCreateResource!).mock.calls[0][0];
      const storedData = JSON.parse(callArgs.data);
      
      expect(storedData.metadata).toEqual({ customField: 'value' });
    });
  });

  describe('verifyCredentialIssuance', () => {
    it('should verify credential against Cheqd audit log', async () => {
      const auditHash = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const mockAuditRecord: AuditRecord = {
        credentialHash: auditHash,
        issuedAt: '2025-01-15T00:00:00Z',
        status: 'active',
      };

      // Mock cache lookup (returns null - not cached)
      vi.mocked(mockPool.query).mockResolvedValueOnce({ rows: [] } as { rows: unknown[] });

      // Mock Cheqd lookup
      vi.mocked(mockAgent.cheqdGetResource!).mockResolvedValue({
        data: JSON.stringify(mockAuditRecord),
      });

      const result = await service.verifyCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      expect(result.verified).toBe(true);
      expect(result.auditRecord).toEqual(mockAuditRecord);
    });

    it('should use cached pointer for fast lookup', async () => {
      const auditHash = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const mockResourceId = 'resource-123';
      const mockAuditRecord: AuditRecord = {
        credentialHash: auditHash,
        issuedAt: '2025-01-15T00:00:00Z',
        status: 'active',
        cheqdResourceId: mockResourceId,
      };

      // Mock cache lookup (returns cached resource ID)
      vi.mocked(mockPool.query).mockResolvedValueOnce({
        rows: [{
          cheqd_resource_id: mockResourceId,
          cached_at: new Date().toISOString(), // Recent cache
        }],
      } as VeramoAgent & {
        cheqdCreateResource?: (args: Record<string, unknown>) => Promise<{ resourceId: string }>;
        cheqdGetResource?: (args: Record<string, unknown>) => Promise<{ data: string }>;
        keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
      });

      // Mock Cheqd lookup using resource ID
      vi.mocked(mockAgent.cheqdGetResource!).mockResolvedValue({
        data: JSON.stringify(mockAuditRecord),
      });

      const result = await service.verifyCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      expect(mockAgent.cheqdGetResource).toHaveBeenCalledWith(
        expect.objectContaining({
          resourceId: mockResourceId,
        })
      );

      expect(result.verified).toBe(true);
    });

    it('should reject if hash mismatch', async () => {
      const auditHash = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const wrongAuditRecord: AuditRecord = {
        credentialHash: 'wrong-hash',
        issuedAt: '2025-01-15T00:00:00Z',
        status: 'active',
      };

      vi.mocked(mockPool.query).mockResolvedValueOnce({ rows: [] } as { rows: unknown[] });
      vi.mocked(mockAgent.cheqdGetResource!).mockResolvedValue({
        data: JSON.stringify(wrongAuditRecord),
      });

      const result = await service.verifyCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      expect(result.verified).toBe(false);
      expect(result.error).toContain('hash mismatch');
    });

    it('should reject if credential not found in audit log', async () => {
      vi.mocked(mockPool.query).mockResolvedValueOnce({ rows: [] } as { rows: unknown[] });
      vi.mocked(mockAgent.cheqdGetResource!).mockRejectedValue(
        new Error('Resource not found')
      );

      const result = await service.verifyCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      expect(result.verified).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should invalidate cache if older than 24 hours', async () => {
      const auditHash = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const mockAuditRecord: AuditRecord = {
        credentialHash: auditHash,
        issuedAt: '2025-01-15T00:00:00Z',
        status: 'active',
      };

      // Mock cache lookup (returns expired cache)
      const oldDate = new Date();
      oldDate.setHours(oldDate.getHours() - 25); // 25 hours ago
      
      vi.mocked(mockPool.query).mockResolvedValueOnce({
        rows: [{
          cheqd_resource_id: 'resource-123',
          cached_at: oldDate.toISOString(),
        }],
      } as VeramoAgent & {
        cheqdCreateResource?: (args: Record<string, unknown>) => Promise<{ resourceId: string }>;
        cheqdGetResource?: (args: Record<string, unknown>) => Promise<{ data: string }>;
        keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
      });

      // Should fetch fresh from Cheqd
      vi.mocked(mockAgent.cheqdGetResource!).mockResolvedValue({
        data: JSON.stringify(mockAuditRecord),
      });

      const result = await service.verifyCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      // Should use resourceName (not resourceId) since cache expired
      expect(mockAgent.cheqdGetResource).toHaveBeenCalledWith(
        expect.objectContaining({
          resourceName: expect.stringContaining('audit-'),
        })
      );

      expect(result.verified).toBe(true);
    });
  });

  describe('revokeCredential', () => {
    it('should create new revoked version on Cheqd', async () => {
      const auditHash = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const mockAuditRecord: AuditRecord = {
        credentialHash: auditHash,
        issuedAt: '2025-01-15T00:00:00Z',
        status: 'active',
      };

      // Mock verification (get existing record)
      vi.mocked(mockPool.query).mockResolvedValueOnce({ rows: [] } as { rows: unknown[] });
      vi.mocked(mockAgent.cheqdGetResource!).mockResolvedValueOnce({
        data: JSON.stringify(mockAuditRecord),
      });

      // Mock revocation (create new version)
      vi.mocked(mockAgent.cheqdCreateResource!).mockResolvedValue({
        resourceId: 'resource-revoked-123',
      });

      await service.revokeCredential(mockCredential, 'did:cheqd:patreon');

      // Should create new version with revoked status
      const callArgs = vi.mocked(mockAgent.cheqdCreateResource!).mock.calls[0][0];
      expect(callArgs.resourceName).toMatch(/audit-.*revoked/);
      
      const revokedData = JSON.parse(callArgs.data) as AuditRecord;
      
      expect(revokedData.status).toBe('revoked');
      expect(revokedData.credentialHash).toBe(auditHash);
    });

    it('should update cache pointer to revoked status', async () => {
      const auditHash = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const mockAuditRecord: AuditRecord = {
        credentialHash: auditHash,
        issuedAt: '2025-01-15T00:00:00Z',
        status: 'active',
      };

      vi.mocked(mockPool.query)
        .mockResolvedValueOnce({ rows: [] } as { rows: unknown[] }) // Verification lookup
        .mockResolvedValueOnce({ rowCount: 1 } as { rowCount: number }); // Cache update

      vi.mocked(mockAgent.cheqdGetResource!).mockResolvedValueOnce({
        data: JSON.stringify(mockAuditRecord),
      });

      vi.mocked(mockAgent.cheqdCreateResource!).mockResolvedValue({
        resourceId: 'resource-revoked-123',
      });

      await service.revokeCredential(mockCredential, 'did:cheqd:patreon');

      // Should update cache with revoked status
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE credential_audit_cache'),
        expect.arrayContaining(['revoked', auditHash, 'did:cheqd:patreon'])
      );
    });

    it('should throw if credential not found in audit log', async () => {
      vi.mocked(mockPool.query).mockResolvedValueOnce({ rows: [] } as { rows: unknown[] });
      vi.mocked(mockAgent.cheqdGetResource!).mockRejectedValue(
        new Error('Resource not found')
      );

      await expect(
        service.revokeCredential(mockCredential, 'did:cheqd:patreon')
      ).rejects.toThrow('Credential not found in audit log');
    });
  });

  describe('getCollectionId', () => {
    it('should extract collection ID from issuer DID', () => {
      const collectionId = (service as unknown as { getCollectionId: (did: string) => string }).getCollectionId('did:cheqd:testnet:patreon');
      expect(collectionId).toBe('patreon-audit-log');
    });

    it('should hash DID if format is unexpected', () => {
      const collectionId = (service as unknown as { getCollectionId: (did: string) => string }).getCollectionId('did:example:issuer');
      expect(collectionId).toContain('audit-');
      expect(collectionId.length).toBeGreaterThan(10);
    });
  });

  describe('Error Handling', () => {
    it('should throw if cheqdCreateResource not available when logging', async () => {
      const serviceWithoutCheqd = new CredentialAuditService(
        {} as VeramoAgent & {
          cheqdCreateResource?: (args: Record<string, unknown>) => Promise<{ resourceId: string }>;
          cheqdGetResource?: (args: Record<string, unknown>) => Promise<{ data: string }>;
          keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
        }, // No cheqdCreateResource
        mockPool
      );

      await expect(
        serviceWithoutCheqd.logCredentialIssuance(
          mockCredential,
          'did:cheqd:patreon'
        )
      ).rejects.toThrow('Cheqd resource creation not available');
    });

    it('should return error if cheqdGetResource not available when verifying', async () => {
      const serviceWithoutCheqd = new CredentialAuditService(
        {
          keyManagerGetKeyManagementSystems: vi.fn().mockResolvedValue(['local']),
        } as VeramoAgent & {
          cheqdCreateResource?: (args: Record<string, unknown>) => Promise<{ resourceId: string }>;
          cheqdGetResource?: (args: Record<string, unknown>) => Promise<{ data: string }>;
          keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
        }, // No cheqdGetResource
        mockPool
      );

      vi.mocked(mockPool.query).mockResolvedValueOnce({ rows: [] } as { rows: unknown[] });

      const result = await serviceWithoutCheqd.verifyCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      expect(result.verified).toBe(false);
      expect(result.error).toBe('Cheqd resource retrieval not available');
    });

    it('should throw if cheqdCreateResource not available when revoking', async () => {
      const auditHash = (service as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const mockAuditRecord: AuditRecord = {
        credentialHash: auditHash,
        issuedAt: '2025-01-15T00:00:00Z',
        status: 'active',
      };

      // Mock verification (get existing record)
      vi.mocked(mockPool.query).mockResolvedValueOnce({ rows: [] } as { rows: unknown[] });
      vi.mocked(mockAgent.cheqdGetResource!).mockResolvedValueOnce({
        data: JSON.stringify(mockAuditRecord),
      });

      // Service without cheqdCreateResource
      const serviceWithoutCheqd = new CredentialAuditService(
        {
          ...mockAgent,
          cheqdCreateResource: undefined, // Remove this method
        } as VeramoAgent & {
          cheqdCreateResource?: (args: Record<string, unknown>) => Promise<{ resourceId: string }>;
          cheqdGetResource?: (args: Record<string, unknown>) => Promise<{ data: string }>;
          keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
        },
        mockPool
      );

      await expect(
        serviceWithoutCheqd.revokeCredential(mockCredential, 'did:cheqd:patreon')
      ).rejects.toThrow('Cheqd resource creation not available');
    });

    it('should handle missing pool gracefully (no cache)', async () => {
      const serviceWithoutPool = new CredentialAuditService(mockAgent, undefined);

      vi.mocked(mockAgent.cheqdCreateResource!).mockResolvedValue({
        resourceId: 'resource-123',
      });

      // Should work without pool (no caching)
      const result = await serviceWithoutPool.logCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      expect(result.resourceId).toBe('resource-123');
      expect(mockPool.query).not.toHaveBeenCalled();
    });

    it('should handle missing pool when verifying (no cache lookup)', async () => {
      const serviceWithoutPool = new CredentialAuditService(mockAgent, undefined);
      const auditHash = (serviceWithoutPool as unknown as { computeAuditHash: (cred: W3CVerifiableCredential) => string }).computeAuditHash(mockCredential);
      const mockAuditRecord: AuditRecord = {
        credentialHash: auditHash,
        issuedAt: '2025-01-15T00:00:00Z',
        status: 'active',
      };

      vi.mocked(mockAgent.cheqdGetResource!).mockResolvedValue({
        data: JSON.stringify(mockAuditRecord),
      });

      // Should work without pool (no cache, uses resourceName)
      const result = await serviceWithoutPool.verifyCredentialIssuance(
        mockCredential,
        'did:cheqd:patreon'
      );

      expect(result.verified).toBe(true);
      expect(mockAgent.cheqdGetResource).toHaveBeenCalledWith(
        expect.objectContaining({
          resourceName: expect.stringContaining('audit-'),
        })
      );
    });
  });
});

