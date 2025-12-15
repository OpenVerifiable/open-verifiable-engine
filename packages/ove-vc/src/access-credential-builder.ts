import type { W3CVerifiableCredential } from '@veramo/core';
import { randomUUID } from 'crypto';

/**
 * Access Credential Builder
 * 
 * Issues credentials that grant access rights to a specific tenant.
 * Used for Epic 2/3: Access as Credential pattern.
 */
export interface AccessCredential {
  '@context': string[];
  id: string;
  type: ['VerifiableCredential', 'AccessCredential'];
  issuer: string;
  issuanceDate: string;
  validFrom: string;
  validUntil?: string;
  credentialSubject: {
    id: string; // User DID
    tenantId: string;
    roles: Array<'admin' | 'editor' | 'viewer' | 'uploader'>;
    capabilities: Array<'upload' | 'verify' | 'delete' | 'sign' | 'manage' | 'read'>;
    expiresAt?: string;
  };
  proof?: unknown;
  [key: string]: unknown; // Allow additional properties for W3CVerifiableCredential compatibility
}

export class AccessCredentialBuilder {
  /**
   * Create Access Credential
   * 
   * @param userDid - DID of the user who will hold this credential
   * @param tenantId - Identifier of the tenant this credential grants access to
   * @param roles - Roles assigned to the user (e.g., ['admin', 'editor'])
   * @param capabilities - Specific capabilities granted (e.g., ['upload', 'verify'])
   * @param issuerDid - DID of the issuer (the OpenVerifiable Engine)
   * @param expiresAt - Optional expiration date
   * @returns AccessCredential with PendingSignature proof (to be signed by a signer)
   */
  createAccessCredential(
    userDid: string,
    tenantId: string,
    roles: Array<'admin' | 'editor' | 'viewer' | 'uploader'>,
    capabilities: Array<'upload' | 'verify' | 'delete' | 'sign' | 'manage' | 'read'>,
    issuerDid: string,
    expiresAt?: string
  ): AccessCredential {
    return {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      id: `urn:uuid:${randomUUID()}`,
      type: ['VerifiableCredential', 'AccessCredential'],
      issuer: issuerDid,
      issuanceDate: new Date().toISOString(),
      validFrom: new Date().toISOString(),
      credentialSubject: {
        id: userDid,
        tenantId,
        roles,
        capabilities,
        ...(expiresAt && { expiresAt }),
      },
      // Proof will be added by signer
      proof: {
        type: 'PendingSignature',
        created: new Date().toISOString(),
      } as Record<string, unknown>,
    };
  }
}

