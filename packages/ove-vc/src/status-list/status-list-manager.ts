import type { TAgent } from '@veramo/core';
import type { W3CVerifiableCredential } from '@veramo/core';
import type {
  ICheqdCreateStatusList2021Args,
  ICheqdRevokeBulkCredentialsWithStatusListArgs,
  ICheqdSuspendBulkCredentialsWithStatusListArgs,
  ICheqdUnsuspendBulkCredentialsWithStatusListArgs,
  ICheqdCheckCredentialStatusWithStatusListArgs,
  ICheqdBroadcastStatusListArgs,
} from '@cheqd/did-provider-cheqd';

export interface StatusListResult {
  resourceId: string;
  statusListCredential: W3CVerifiableCredential;
  statusListIndex?: number;
}

export interface CredentialStatus {
  revoked: boolean;
  suspended: boolean;
  checked: boolean;
}

/**
 * StatusList2021 Manager
 * 
 * Manages credential revocation and suspension using cheqd StatusList2021.
 * Uses Veramo's cheqd provider directly for status list operations.
 */
export class StatusListManager {
  constructor(
    private agent: TAgent<any> & {
      cheqdCreateStatusList2021?: (args: ICheqdCreateStatusList2021Args) => Promise<StatusListResult>;
      cheqdRevokeBulkCredentialsWithStatusList?: (args: ICheqdRevokeBulkCredentialsWithStatusListArgs) => Promise<Record<string, unknown>>;
      cheqdSuspendBulkCredentialsWithStatusList?: (args: ICheqdSuspendBulkCredentialsWithStatusListArgs) => Promise<Record<string, unknown>>;
      cheqdUnsuspendBulkCredentialsWithStatusList?: (args: ICheqdUnsuspendBulkCredentialsWithStatusListArgs) => Promise<Record<string, unknown>>;
      cheqdCheckCredentialStatus?: (args: ICheqdCheckCredentialStatusWithStatusListArgs) => Promise<{ revoked?: boolean; suspended?: boolean }>;
      cheqdBroadcastStatusList2021?: (args: ICheqdBroadcastStatusListArgs) => Promise<{ transactionHash?: string }>;
      keyManagerGetKeyManagementSystems?: () => Promise<string[]>;
    }
  ) {}

  /**
   * Create unencrypted StatusList2021
   * 
   * @param issuerDid - DID of the issuer
   * @param name - Name of the status list
   * @param purpose - 'revocation' or 'suspension'
   * @param length - Number of credentials the list can track (default: 140000)
   * @returns Status list result with resource ID
   */
  async createStatusList(
    issuerDid: string,
    name: string,
    purpose: 'revocation' | 'suspension',
    length = 140000
  ): Promise<StatusListResult> {
    if (!this.agent.cheqdCreateStatusList2021) {
      throw new Error('Cheqd StatusList2021 plugin not available in Veramo agent');
    }

    const [kms] = await (this.agent.keyManagerGetKeyManagementSystems?.() || Promise.resolve(['local']));

    const result = await this.agent.cheqdCreateStatusList2021({
      kms,
      issuerDid,
      statusListName: name,
      statusPurpose: purpose,
      statusListEncoding: 'base64url',
      statusListLength: length,
      resourceVersion: '1.0',
      encrypted: false,
    } satisfies ICheqdCreateStatusList2021Args);

    return {
      resourceId: result.resourceId,
      statusListCredential: result.statusListCredential as W3CVerifiableCredential,
    };
  }

  /**
   * Create encrypted StatusList2021
   * 
   * For sensitive revocation lists that need encryption.
   */
  async createEncryptedStatusList(
    issuerDid: string,
    name: string,
    purpose: 'revocation' | 'suspension',
    length = 140000,
    symmetricKey: string
  ): Promise<StatusListResult> {
    if (!this.agent.cheqdCreateStatusList2021) {
      throw new Error('Cheqd StatusList2021 plugin not available in Veramo agent');
    }

    const [kms] = await (this.agent.keyManagerGetKeyManagementSystems?.() || Promise.resolve(['local']));

    const result = await this.agent.cheqdCreateStatusList2021({
      kms,
      issuerDid,
      statusListName: name,
      statusPurpose: purpose,
      statusListEncoding: 'base64url',
      statusListLength: length,
      resourceVersion: '1.0',
      encrypted: true,
      symmetricKey,
    } as ICheqdCreateStatusList2021Args);

    return {
      resourceId: result.resourceId,
      statusListCredential: result.statusListCredential as W3CVerifiableCredential,
    };
  }

  /**
   * Revoke credentials by updating status list
   * 
   * @param issuerDid - DID of the issuer
   * @param statusListName - Name of the status list
   * @param indices - Array of credential indices to revoke
   */
  async revokeCredentials(
    issuerDid: string,
    statusListName: string,
    indices: number[]
  ): Promise<void> {
    if (!this.agent.cheqdRevokeBulkCredentialsWithStatusList) {
      throw new Error('Cheqd revocation plugin not available in Veramo agent');
    }

    const [kms] = await (this.agent.keyManagerGetKeyManagementSystems?.() || Promise.resolve(['local']));

    await this.agent.cheqdRevokeBulkCredentialsWithStatusList({
      kms,
      issuerDid,
      statusListName,
      statusListIndices: indices,
    } as ICheqdRevokeBulkCredentialsWithStatusListArgs);
  }

  /**
   * Suspend credentials (temporary revocation)
   */
  async suspendCredentials(
    issuerDid: string,
    statusListName: string,
    indices: number[]
  ): Promise<void> {
    if (!this.agent.cheqdSuspendBulkCredentialsWithStatusList) {
      throw new Error('Cheqd suspension plugin not available in Veramo agent');
    }

    const [kms] = await (this.agent.keyManagerGetKeyManagementSystems?.() || Promise.resolve(['local']));

    await this.agent.cheqdSuspendBulkCredentialsWithStatusList({
      kms,
      issuerDid,
      statusListName,
      statusListIndices: indices,
    } as ICheqdSuspendBulkCredentialsWithStatusListArgs);
  }

  /**
   * Unsuspend credentials (restore from suspension)
   */
  async unsuspendCredentials(
    issuerDid: string,
    statusListName: string,
    indices: number[]
  ): Promise<void> {
    if (!this.agent.cheqdUnsuspendBulkCredentialsWithStatusList) {
      throw new Error('Cheqd unsuspension plugin not available in Veramo agent');
    }

    const [kms] = await (this.agent.keyManagerGetKeyManagementSystems?.() || Promise.resolve(['local']));

    await this.agent.cheqdUnsuspendBulkCredentialsWithStatusList({
      kms,
      issuerDid,
      statusListName,
      statusListIndices: indices,
    } as ICheqdUnsuspendBulkCredentialsWithStatusListArgs);
  }

  /**
   * Check credential status
   * 
   * @param credential - Verifiable credential to check
   * @returns Status check result
   */
  async checkStatus(credential: W3CVerifiableCredential): Promise<CredentialStatus> {
    // Extract status information from credential
    // W3CVerifiableCredential can be a string or object, handle both
    const cred = typeof credential === 'string' ? JSON.parse(credential) : credential;
    const credentialStatus = (cred as Record<string, unknown>).credentialStatus;

    if (!credentialStatus) {
      return {
        revoked: false,
        suspended: false,
        checked: false,
      };
    }

    // Extract issuer DID and status list name from credential status
    const issuer = (cred as Record<string, unknown>).issuer;
    const issuerDid = typeof issuer === 'string' 
      ? issuer 
      : (issuer as { id?: string })?.id;

    if (!issuerDid) {
      throw new Error('Credential issuer DID not found');
    }

    // Parse status list name from credential status ID
    // Format: did:cheqd:...?resourceName=...&resourceType=...
    const statusId = (credentialStatus as { id?: string }).id as string;
    const url = new URL(statusId);
    const statusListName = url.searchParams.get('resourceName');

    if (!statusListName) {
      throw new Error('Status list name not found in credential status');
    }

    const statusListIndex = parseInt((credentialStatus as { statusListIndex?: string }).statusListIndex as string, 10);
    const statusPurpose = (credentialStatus as { statusPurpose?: string }).statusPurpose || 'revocation';

    if (!this.agent.cheqdCheckCredentialStatus) {
      throw new Error('Cheqd status check plugin not available in Veramo agent');
    }

    const result = await this.agent.cheqdCheckCredentialStatus({
      statusOptions: {
        issuerDid,
        statusListName,
        statusListIndex,
        statusPurpose,
      },
      fetchList: true,
    } as ICheqdCheckCredentialStatusWithStatusListArgs);

    return {
      revoked: result.revoked || false,
      suspended: result.suspended || false,
      checked: true,
    };
  }

  /**
   * Broadcast status list to cheqd blockchain
   * 
   * Publishes the status list as a DID-Linked Resource on cheqd.
   */
  async broadcastStatusList(
    issuerDid: string,
    statusListName: string,
    purpose: 'revocation' | 'suspension'
  ): Promise<{ transactionHash: string }> {
    if (!this.agent.cheqdBroadcastStatusList2021) {
      throw new Error('Cheqd broadcast plugin not available in Veramo agent');
    }

    const [kms] = await (this.agent.keyManagerGetKeyManagementSystems?.() || Promise.resolve(['local']));

    const result = await this.agent.cheqdBroadcastStatusList2021({
      kms,
      issuerDid,
      statusListName,
      statusPurpose: purpose,
    } as unknown as ICheqdBroadcastStatusListArgs);

    return {
      transactionHash: result.transactionHash || '',
    };
  }
}

