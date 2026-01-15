import { describe, it, expect, beforeEach, vi } from 'vitest';
import { StatusListManager, type StatusListResult, type CredentialStatus } from '../status-list-manager.js';
import type { TAgent } from '@veramo/core';
import type { W3CVerifiableCredential } from '@veramo/core';

describe('StatusListManager', () => {
  let mockAgent: TAgent<any> & {
    cheqdCreateStatusList2021?: (args: Record<string, unknown>) => Promise<StatusListResult>;
    cheqdRevokeBulkCredentialsWithStatusList?: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    cheqdSuspendBulkCredentialsWithStatusList?: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    cheqdUnsuspendBulkCredentialsWithStatusList?: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    cheqdCheckCredentialStatus?: (args: Record<string, unknown>) => Promise<{ revoked?: boolean; suspended?: boolean }>;
    cheqdBroadcastStatusList2021?: (args: Record<string, unknown>) => Promise<{ transactionHash?: string }>;
    keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
  };
  let manager: StatusListManager;

  const mockStatusListCredential: W3CVerifiableCredential = {
    '@context': ['https://www.w3.org/2018/credentials/v1'],
    type: ['VerifiableCredential', 'StatusList2021Credential'],
    issuer: 'did:cheqd:test:issuer',
    issuanceDate: '2025-01-01T00:00:00Z',
    credentialSubject: {
      id: 'did:cheqd:test:issuer',
      type: 'StatusList2021',
      statusPurpose: 'revocation',
      encodedList: 'H4sIAAAAAAAAA-3BMQEAAADCoPVPbQwfoAAAAAC',
    },
    proof: {
      type: 'Ed25519Signature2020',
      created: '2025-01-01T00:00:00Z',
      proofPurpose: 'assertionMethod',
      verificationMethod: 'did:cheqd:test:issuer#key-1',
      proofValue: 'test-proof-value',
    },
  };

  beforeEach(() => {
    mockAgent = {
      keyManagerGetKeyManagementSystems: vi.fn().mockResolvedValue(['local']),
      cheqdCreateStatusList2021: vi.fn().mockResolvedValue({
        resourceId: 'test-resource-id',
        statusListCredential: mockStatusListCredential,
      }),
      cheqdRevokeBulkCredentialsWithStatusList: vi.fn().mockResolvedValue({ success: true }),
      cheqdSuspendBulkCredentialsWithStatusList: vi.fn().mockResolvedValue({ success: true }),
      cheqdUnsuspendBulkCredentialsWithStatusList: vi.fn().mockResolvedValue({ success: true }),
      cheqdCheckCredentialStatus: vi.fn().mockResolvedValue({ revoked: false, suspended: false }),
      cheqdBroadcastStatusList2021: vi.fn().mockResolvedValue({ transactionHash: '0x123abc' }),
    } as unknown as TAgent<any> & {
      cheqdCreateStatusList2021?: (args: Record<string, unknown>) => Promise<StatusListResult>;
      cheqdRevokeBulkCredentialsWithStatusList?: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
      cheqdSuspendBulkCredentialsWithStatusList?: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
      cheqdUnsuspendBulkCredentialsWithStatusList?: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
      cheqdCheckCredentialStatus?: (args: Record<string, unknown>) => Promise<{ revoked?: boolean; suspended?: boolean }>;
      cheqdBroadcastStatusList2021?: (args: Record<string, unknown>) => Promise<{ transactionHash?: string }>;
      keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
    };

    manager = new StatusListManager(mockAgent as any);
  });

  describe('createStatusList', () => {
    it('should create unencrypted status list', async () => {
      const result = await manager.createStatusList(
        'did:cheqd:test:issuer',
        'test-status-list',
        'revocation',
        100000
      );

      expect(result).toBeDefined();
      expect(result.resourceId).toBe('test-resource-id');
      expect(result.statusListCredential).toBe(mockStatusListCredential);
      expect(mockAgent.cheqdCreateStatusList2021).toHaveBeenCalledWith({
        kms: 'local',
        issuerDid: 'did:cheqd:test:issuer',
        statusListName: 'test-status-list',
        statusPurpose: 'revocation',
        statusListEncoding: 'base64url',
        statusListLength: 100000,
        resourceVersion: '1.0',
        encrypted: false,
      });
    });

    it('should create status list with default length', async () => {
      await manager.createStatusList('did:cheqd:test:issuer', 'test-list', 'revocation');

      expect(mockAgent.cheqdCreateStatusList2021).toHaveBeenCalledWith(
        expect.objectContaining({
          statusListLength: 140000,
        })
      );
    });

    it('should create suspension status list', async () => {
      await manager.createStatusList('did:cheqd:test:issuer', 'test-list', 'suspension');

      expect(mockAgent.cheqdCreateStatusList2021).toHaveBeenCalledWith(
        expect.objectContaining({
          statusPurpose: 'suspension',
        })
      );
    });

    it('should use KMS from agent configuration', async () => {
      mockAgent.keyManagerGetKeyManagementSystems = vi.fn().mockResolvedValue(['web3', 'local']);

      await manager.createStatusList('did:cheqd:test:issuer', 'test-list', 'revocation');

      expect(mockAgent.keyManagerGetKeyManagementSystems).toHaveBeenCalled();
      expect(mockAgent.cheqdCreateStatusList2021).toHaveBeenCalledWith(
        expect.objectContaining({
          kms: 'web3',
        })
      );
    });

    it('should fallback to local KMS when keyManagerGetKeyManagementSystems is not available', async () => {
      delete mockAgent.keyManagerGetKeyManagementSystems;

      await manager.createStatusList('did:cheqd:test:issuer', 'test-list', 'revocation');

      expect(mockAgent.cheqdCreateStatusList2021).toHaveBeenCalledWith(
        expect.objectContaining({
          kms: 'local',
        })
      );
    });

    it('should throw error when cheqdCreateStatusList2021 plugin is not available', async () => {
      delete mockAgent.cheqdCreateStatusList2021;

      await expect(
        manager.createStatusList('did:cheqd:test:issuer', 'test-list', 'revocation')
      ).rejects.toThrow('Cheqd StatusList2021 plugin not available in Veramo agent');
    });
  });

  describe('createEncryptedStatusList', () => {
    it('should create encrypted status list', async () => {
      const symmetricKey = 'a'.repeat(64);
      const result = await manager.createEncryptedStatusList(
        'did:cheqd:test:issuer',
        'encrypted-list',
        'revocation',
        50000,
        symmetricKey
      );

      expect(result).toBeDefined();
      expect(result.resourceId).toBe('test-resource-id');
      expect(mockAgent.cheqdCreateStatusList2021).toHaveBeenCalledWith({
        kms: 'local',
        issuerDid: 'did:cheqd:test:issuer',
        statusListName: 'encrypted-list',
        statusPurpose: 'revocation',
        statusListEncoding: 'base64url',
        statusListLength: 50000,
        resourceVersion: '1.0',
        encrypted: true,
        symmetricKey,
      });
    });

    it('should create encrypted status list with default length', async () => {
      const symmetricKey = 'b'.repeat(64);
      await manager.createEncryptedStatusList(
        'did:cheqd:test:issuer',
        'encrypted-list',
        'suspension',
        undefined,
        symmetricKey
      );

      expect(mockAgent.cheqdCreateStatusList2021).toHaveBeenCalledWith(
        expect.objectContaining({
          statusListLength: 140000,
          encrypted: true,
          symmetricKey,
        })
      );
    });

    it('should throw error when cheqdCreateStatusList2021 plugin is not available', async () => {
      delete mockAgent.cheqdCreateStatusList2021;

      await expect(
        manager.createEncryptedStatusList(
          'did:cheqd:test:issuer',
          'encrypted-list',
          'revocation',
          100000,
          'key'
        )
      ).rejects.toThrow('Cheqd StatusList2021 plugin not available in Veramo agent');
    });
  });

  describe('revokeCredentials', () => {
    it('should revoke credentials by indices', async () => {
      await manager.revokeCredentials('did:cheqd:test:issuer', 'test-list', [1, 5, 10]);

      expect(mockAgent.cheqdRevokeBulkCredentialsWithStatusList).toHaveBeenCalledWith({
        kms: 'local',
        issuerDid: 'did:cheqd:test:issuer',
        statusListName: 'test-list',
        statusListIndices: [1, 5, 10],
      });
    });

    it('should revoke single credential', async () => {
      await manager.revokeCredentials('did:cheqd:test:issuer', 'test-list', [42]);

      expect(mockAgent.cheqdRevokeBulkCredentialsWithStatusList).toHaveBeenCalledWith(
        expect.objectContaining({
          statusListIndices: [42],
        })
      );
    });

    it('should handle empty indices array', async () => {
      await manager.revokeCredentials('did:cheqd:test:issuer', 'test-list', []);

      expect(mockAgent.cheqdRevokeBulkCredentialsWithStatusList).toHaveBeenCalledWith(
        expect.objectContaining({
          statusListIndices: [],
        })
      );
    });

    it('should throw error when cheqdRevokeBulkCredentialsWithStatusList plugin is not available', async () => {
      delete mockAgent.cheqdRevokeBulkCredentialsWithStatusList;

      await expect(
        manager.revokeCredentials('did:cheqd:test:issuer', 'test-list', [1])
      ).rejects.toThrow('Cheqd revocation plugin not available in Veramo agent');
    });
  });

  describe('suspendCredentials', () => {
    it('should suspend credentials by indices', async () => {
      await manager.suspendCredentials('did:cheqd:test:issuer', 'test-list', [2, 3, 4]);

      expect(mockAgent.cheqdSuspendBulkCredentialsWithStatusList).toHaveBeenCalledWith({
        kms: 'local',
        issuerDid: 'did:cheqd:test:issuer',
        statusListName: 'test-list',
        statusListIndices: [2, 3, 4],
      });
    });

    it('should throw error when cheqdSuspendBulkCredentialsWithStatusList plugin is not available', async () => {
      delete mockAgent.cheqdSuspendBulkCredentialsWithStatusList;

      await expect(
        manager.suspendCredentials('did:cheqd:test:issuer', 'test-list', [1])
      ).rejects.toThrow('Cheqd suspension plugin not available in Veramo agent');
    });
  });

  describe('unsuspendCredentials', () => {
    it('should unsuspend credentials by indices', async () => {
      await manager.unsuspendCredentials('did:cheqd:test:issuer', 'test-list', [2, 3, 4]);

      expect(mockAgent.cheqdUnsuspendBulkCredentialsWithStatusList).toHaveBeenCalledWith({
        kms: 'local',
        issuerDid: 'did:cheqd:test:issuer',
        statusListName: 'test-list',
        statusListIndices: [2, 3, 4],
      });
    });

    it('should throw error when cheqdUnsuspendBulkCredentialsWithStatusList plugin is not available', async () => {
      delete mockAgent.cheqdUnsuspendBulkCredentialsWithStatusList;

      await expect(
        manager.unsuspendCredentials('did:cheqd:test:issuer', 'test-list', [1])
      ).rejects.toThrow('Cheqd unsuspension plugin not available in Veramo agent');
    });
  });

  describe('checkStatus', () => {
    it('should check credential status when credential has status', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '42',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      mockAgent.cheqdCheckCredentialStatus = vi.fn().mockResolvedValue({
        revoked: true,
        suspended: false,
      });

      const result = await manager.checkStatus(credential);

      expect(result).toEqual({
        revoked: true,
        suspended: false,
        checked: true,
      });

      expect(mockAgent.cheqdCheckCredentialStatus).toHaveBeenCalledWith({
        statusOptions: {
          issuerDid: 'did:cheqd:test:issuer',
          statusListName: 'test-list',
          statusListIndex: 42,
          statusPurpose: 'revocation',
        },
        fetchList: true,
      });
    });

    it('should return unchecked status when credential has no status', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      const result = await manager.checkStatus(credential);

      expect(result).toEqual({
        revoked: false,
        suspended: false,
        checked: false,
      });

      expect(mockAgent.cheqdCheckCredentialStatus).not.toHaveBeenCalled();
    });

    it('should handle issuer as object with id', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: {
          id: 'did:cheqd:test:issuer',
        },
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '10',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      await manager.checkStatus(credential);

      expect(mockAgent.cheqdCheckCredentialStatus).toHaveBeenCalledWith(
        expect.objectContaining({
          statusOptions: expect.objectContaining({
            issuerDid: 'did:cheqd:test:issuer',
          }),
        })
      );
    });

    it('should throw error when issuer DID is not found', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: {} as unknown as string, // Empty issuer object causes error
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '1',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      await expect(manager.checkStatus(credential)).rejects.toThrow(
        'Credential issuer DID not found'
      );
    });

    it('should throw error when status list name is not found in credential status', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '1',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      await expect(manager.checkStatus(credential)).rejects.toThrow(
        'Status list name not found in credential status'
      );
    });

    it('should handle suspended credentials', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=suspension-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'suspension',
          statusListIndex: '5',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      mockAgent.cheqdCheckCredentialStatus = vi.fn().mockResolvedValue({
        revoked: false,
        suspended: true,
      });

      const result = await manager.checkStatus(credential);

      expect(result).toEqual({
        revoked: false,
        suspended: true,
        checked: true,
      });
    });

    it('should handle credentials that are neither revoked nor suspended', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '100',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      mockAgent.cheqdCheckCredentialStatus = vi.fn().mockResolvedValue({
        revoked: false,
        suspended: false,
      });

      const result = await manager.checkStatus(credential);

      expect(result).toEqual({
        revoked: false,
        suspended: false,
        checked: true,
      });
    });

    it('should throw error when cheqdCheckCredentialStatus plugin is not available', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '1',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      delete mockAgent.cheqdCheckCredentialStatus;

      await expect(manager.checkStatus(credential)).rejects.toThrow(
        'Cheqd status check plugin not available in Veramo agent'
      );
    });

    it('should handle status check result with undefined revoked/suspended', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '1',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      mockAgent.cheqdCheckCredentialStatus = vi.fn().mockResolvedValue({});

      const result = await manager.checkStatus(credential);

      expect(result).toEqual({
        revoked: false,
        suspended: false,
        checked: true,
      });
    });
  });

  describe('broadcastStatusList', () => {
    it('should broadcast status list to cheqd', async () => {
      const result = await manager.broadcastStatusList(
        'did:cheqd:test:issuer',
        'test-list',
        'revocation'
      );

      expect(result).toEqual({
        transactionHash: '0x123abc',
      });

      expect(mockAgent.cheqdBroadcastStatusList2021).toHaveBeenCalledWith({
        kms: 'local',
        issuerDid: 'did:cheqd:test:issuer',
        statusListName: 'test-list',
        statusPurpose: 'revocation',
      });
    });

    it('should broadcast suspension status list', async () => {
      await manager.broadcastStatusList('did:cheqd:test:issuer', 'suspension-list', 'suspension');

      expect(mockAgent.cheqdBroadcastStatusList2021).toHaveBeenCalledWith(
        expect.objectContaining({
          statusPurpose: 'suspension',
        })
      );
    });

    it('should handle missing transaction hash', async () => {
      mockAgent.cheqdBroadcastStatusList2021 = vi.fn().mockResolvedValue({});

      const result = await manager.broadcastStatusList(
        'did:cheqd:test:issuer',
        'test-list',
        'revocation'
      );

      expect(result).toEqual({
        transactionHash: '',
      });
    });

    it('should throw error when cheqdBroadcastStatusList2021 plugin is not available', async () => {
      delete mockAgent.cheqdBroadcastStatusList2021;

      await expect(
        manager.broadcastStatusList('did:cheqd:test:issuer', 'test-list', 'revocation')
      ).rejects.toThrow('Cheqd broadcast plugin not available in Veramo agent');
    });

    it('should use KMS from agent configuration', async () => {
      mockAgent.keyManagerGetKeyManagementSystems = vi.fn().mockResolvedValue(['web3', 'local']);

      await manager.broadcastStatusList('did:cheqd:test:issuer', 'test-list', 'revocation');

      expect(mockAgent.keyManagerGetKeyManagementSystems).toHaveBeenCalled();
    });
  });

  describe('checkStatus edge cases', () => {
    it('should handle credential as JSON string', async () => {
      const credentialString = JSON.stringify({
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '1',
        },
      });

      mockAgent.cheqdCheckCredentialStatus = vi.fn().mockResolvedValue({
        revoked: false,
        suspended: false,
      });

      const result = await manager.checkStatus(credentialString as unknown as W3CVerifiableCredential);

      expect(result).toEqual({
        revoked: false,
        suspended: false,
        checked: true,
      });
    });

    it('should handle issuer as object with id property', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: {
          id: 'did:cheqd:test:issuer',
        } as unknown as string,
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '1',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      mockAgent.cheqdCheckCredentialStatus = vi.fn().mockResolvedValue({
        revoked: false,
        suspended: false,
      });

      const result = await manager.checkStatus(credential);

      expect(result).toEqual({
        revoked: false,
        suspended: false,
        checked: true,
      });
    });

    it('should handle invalid URL in credential status ID', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'not-a-valid-url',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: '1',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      await expect(manager.checkStatus(credential)).rejects.toThrow();
    });

    it('should handle default statusPurpose when not provided', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusListIndex: '1',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      mockAgent.cheqdCheckCredentialStatus = vi.fn().mockResolvedValue({
        revoked: false,
        suspended: false,
      });

      await manager.checkStatus(credential);

      expect(mockAgent.cheqdCheckCredentialStatus).toHaveBeenCalledWith(
        expect.objectContaining({
          statusOptions: expect.objectContaining({
            statusPurpose: 'revocation',
          }),
        })
      );
    });

    it('should handle non-numeric statusListIndex', async () => {
      const credential: W3CVerifiableCredential = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiableCredential'],
        issuer: 'did:cheqd:test:issuer',
        issuanceDate: '2025-01-01T00:00:00Z',
        credentialSubject: {
          id: 'did:example:subject',
        },
        credentialStatus: {
          id: 'did:cheqd:test:issuer?resourceName=test-list&resourceType=StatusList2021',
          type: 'StatusList2021Entry',
          statusPurpose: 'revocation',
          statusListIndex: 'invalid',
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2025-01-01T00:00:00Z',
          proofPurpose: 'assertionMethod',
          verificationMethod: 'did:cheqd:test:issuer#key-1',
          proofValue: 'test-proof-value',
        },
      };

      mockAgent.cheqdCheckCredentialStatus = vi.fn().mockResolvedValue({
        revoked: false,
        suspended: false,
      });

      await manager.checkStatus(credential);

      // Should parse as NaN but still call the agent
      expect(mockAgent.cheqdCheckCredentialStatus).toHaveBeenCalled();
    });
  });
});




