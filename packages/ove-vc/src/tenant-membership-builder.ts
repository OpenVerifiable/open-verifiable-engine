import type { W3CVerifiableCredential } from '@veramo/core';
import { randomUUID } from 'crypto';

/**
 * Tenant Membership Credential Builder
 * 
 * Issues credentials that prove user membership in a tenant.
 * Privacy-preserving: Only includes minimal necessary claims.
 */
export interface TenantMembershipCredential extends W3CVerifiableCredential {
  type: ['VerifiableCredential', 'TenantMembershipCredential'];
  credentialSubject: {
    id: string; // User DID
    tenantId: string;
    role: 'creator' | 'admin' | 'viewer';
    joinedAt: string;
  };
}

export class TenantMembershipBuilder {
  /**
   * Create Tenant Membership Credential
   * 
   * Privacy-preserving: Only includes:
   * - User DID (public identifier)
   * - Tenant ID (namespace identifier)
   * - Role (permission level)
   * - Joined date (timestamp)
   * 
   * Does NOT include:
   * - User email
   * - User name
   * - Any other PII
   */
  createTenantMembership(
    userDid: string,
    tenantId: string,
    role: 'creator' | 'admin' | 'viewer',
    issuerDid: string
  ): TenantMembershipCredential {
    return {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      id: `urn:uuid:${randomUUID()}`,
      type: ['VerifiableCredential', 'TenantMembershipCredential'],
      issuer: issuerDid,
      issuanceDate: new Date().toISOString(),
      credentialSubject: {
        id: userDid,
        tenantId,
        role,
        joinedAt: new Date().toISOString(),
      },
      // Proof will be added by signer
      proof: {
        type: 'PendingSignature',
        created: new Date().toISOString(),
      } as any,
    };
  }
}












