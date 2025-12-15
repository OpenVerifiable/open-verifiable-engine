import { describe, it, expect, beforeEach } from 'vitest';
import { TenantMembershipBuilder, type TenantMembershipCredential } from '../tenant-membership-builder.js';

describe('TenantMembershipBuilder', () => {
  let builder: TenantMembershipBuilder;

  beforeEach(() => {
    builder = new TenantMembershipBuilder();
  });

  describe('createTenantMembership', () => {
    it('should create a tenant membership credential with all required fields', () => {
      const credential = builder.createTenantMembership(
        'did:logto:user123',
        'patreon',
        'creator',
        'did:cheqd:patreon'
      );

      expect(credential.type).toEqual(['VerifiableCredential', 'TenantMembershipCredential']);
      expect(credential.issuer).toBe('did:cheqd:patreon');
      expect(credential.credentialSubject.id).toBe('did:logto:user123');
      expect(credential.credentialSubject.tenantId).toBe('patreon');
      expect(credential.credentialSubject.role).toBe('creator');
      expect(credential.credentialSubject.joinedAt).toBeDefined();
      expect(credential.id).toBeDefined();
      expect(credential.issuanceDate).toBeDefined();
    });

    it('should support all role types', () => {
      const roles: Array<'creator' | 'admin' | 'viewer'> = ['creator', 'admin', 'viewer'];
      
      for (const role of roles) {
        const credential = builder.createTenantMembership(
          'did:logto:user123',
          'patreon',
          role,
          'did:cheqd:patreon'
        );
        
        expect(credential.credentialSubject.role).toBe(role);
      }
    });

    it('should generate unique IDs for each credential', () => {
      const cred1 = builder.createTenantMembership(
        'did:logto:user1',
        'patreon',
        'creator',
        'did:cheqd:patreon'
      );
      
      const cred2 = builder.createTenantMembership(
        'did:logto:user2',
        'linkedin',
        'admin',
        'did:cheqd:linkedin'
      );

      expect(cred1.id).not.toBe(cred2.id);
    });

    it('should include proper context', () => {
      const credential = builder.createTenantMembership(
        'did:logto:user123',
        'patreon',
        'creator',
        'did:cheqd:patreon'
      );

      expect(credential['@context']).toContain('https://www.w3.org/2018/credentials/v1');
    });

    it('should include timestamp in joinedAt', () => {
      const before = new Date().toISOString();
      const credential = builder.createTenantMembership(
        'did:logto:user123',
        'patreon',
        'creator',
        'did:cheqd:patreon'
      );
      const after = new Date().toISOString();

      const joinedAt = credential.credentialSubject.joinedAt;
      expect(joinedAt).toBeDefined();
      expect(joinedAt >= before).toBe(true);
      expect(joinedAt <= after).toBe(true);
    });

    it('should be privacy-preserving (no PII beyond user DID)', () => {
      const credential = builder.createTenantMembership(
        'did:logto:user123',
        'patreon',
        'creator',
        'did:cheqd:patreon'
      );

      // Should only include minimal necessary fields
      const subject = credential.credentialSubject;
      expect(subject.id).toBeDefined(); // User DID (public identifier)
      expect(subject.tenantId).toBeDefined(); // Tenant ID (namespace identifier)
      expect(subject.role).toBeDefined(); // Role (permission level)
      expect(subject.joinedAt).toBeDefined(); // Timestamp

      // Should NOT include PII
      const subjectObj = subject as Record<string, unknown>;
      expect(subjectObj.email).toBeUndefined();
      expect(subjectObj.name).toBeUndefined();
      expect(subjectObj.phone).toBeUndefined();
      expect(subjectObj.address).toBeUndefined();
    });
  });
});














