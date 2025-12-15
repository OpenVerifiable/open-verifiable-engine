import { describe, it, expect, beforeEach } from 'vitest';
import {
  AccessCredentialBuilder,
  type AccessCredential,
} from '../access-credential-builder.js';

describe('AccessCredentialBuilder', () => {
  let builder: AccessCredentialBuilder;

  beforeEach(() => {
    builder = new AccessCredentialBuilder();
  });

  describe('createAccessCredential', () => {
    const userDid = 'did:logto:user123';
    const tenantId = 'patreon';
    const issuerDid = 'did:cheqd:patreon';
    const roles: Array<'admin' | 'editor' | 'viewer' | 'uploader'> = ['admin'];
    const capabilities: Array<'upload' | 'verify' | 'delete' | 'sign' | 'manage' | 'read'> = ['upload', 'verify'];

    it('should create access credential with all required fields', () => {
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );

      expect(credential).toBeDefined();
      expect(credential.type).toEqual(['VerifiableCredential', 'AccessCredential']);
      expect(credential.issuer).toBe(issuerDid);
      expect(credential.credentialSubject.id).toBe(userDid);
      expect(credential.credentialSubject.tenantId).toBe(tenantId);
      expect(credential.credentialSubject.roles).toEqual(roles);
      expect(credential.credentialSubject.capabilities).toEqual(capabilities);
    });

    it('should generate unique credential IDs', () => {
      const credential1 = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );
      const credential2 = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );

      expect(credential1.id).toBeDefined();
      expect(credential2.id).toBeDefined();
      expect(credential1.id).not.toBe(credential2.id);
      expect(credential1.id).toMatch(/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
      expect(credential2.id).toMatch(/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });

    it('should include proper @context', () => {
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );

      expect(credential['@context']).toEqual(['https://www.w3.org/2018/credentials/v1']);
    });

    it('should set issuanceDate and validFrom', () => {
      const beforeCreation = new Date().toISOString();
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );
      const afterCreation = new Date().toISOString();

      expect(credential.issuanceDate).toBeDefined();
      expect(credential.validFrom).toBeDefined();
      expect(credential.issuanceDate).toBe(credential.validFrom);
      expect(credential.issuanceDate >= beforeCreation).toBe(true);
      expect(credential.issuanceDate <= afterCreation).toBe(true);
    });

    it('should handle expiration dates correctly', () => {
      const expiresAt = '2025-12-31T23:59:59Z';
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid,
        expiresAt
      );

      expect(credential.credentialSubject.expiresAt).toBe(expiresAt);
    });

    it('should not include expiresAt when not provided', () => {
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );

      expect(credential.credentialSubject.expiresAt).toBeUndefined();
    });

    it('should validate all role types', () => {
      const allRoles: Array<'admin' | 'editor' | 'viewer' | 'uploader'> = [
        'admin',
        'editor',
        'viewer',
        'uploader',
      ];

      for (const role of allRoles) {
        const credential = builder.createAccessCredential(
          userDid,
          tenantId,
          [role],
          capabilities,
          issuerDid
        );

        expect(credential.credentialSubject.roles).toContain(role);
      }
    });

    it('should support multiple roles', () => {
      const multipleRoles: Array<'admin' | 'editor' | 'viewer' | 'uploader'> = [
        'admin',
        'editor',
      ];
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        multipleRoles,
        capabilities,
        issuerDid
      );

      expect(credential.credentialSubject.roles).toEqual(multipleRoles);
      expect(credential.credentialSubject.roles.length).toBe(2);
    });

    it('should validate all capability types', () => {
      const allCapabilities: Array<'upload' | 'verify' | 'delete' | 'sign' | 'manage' | 'read'> = [
        'upload',
        'verify',
        'delete',
        'sign',
        'manage',
        'read',
      ];

      for (const capability of allCapabilities) {
        const credential = builder.createAccessCredential(
          userDid,
          tenantId,
          roles,
          [capability],
          issuerDid
        );

        expect(credential.credentialSubject.capabilities).toContain(capability);
      }
    });

    it('should support multiple capabilities', () => {
      const multipleCapabilities: Array<'upload' | 'verify' | 'delete' | 'sign' | 'manage' | 'read'> = [
        'upload',
        'verify',
        'delete',
      ];
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        multipleCapabilities,
        issuerDid
      );

      expect(credential.credentialSubject.capabilities).toEqual(multipleCapabilities);
      expect(credential.credentialSubject.capabilities.length).toBe(3);
    });

    it('should create credentials with pending signature proof', () => {
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );

      expect(credential.proof).toBeDefined();
      const proof = credential.proof as { type: string; created: string };
      expect(proof.type).toBe('PendingSignature');
      expect(proof.created).toBeDefined();
      expect(proof.created).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });

    it('should set proof created timestamp', () => {
      const beforeCreation = new Date().toISOString();
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );
      const afterCreation = new Date().toISOString();

      const proof = credential.proof as { created: string };
      expect(proof.created).toBeDefined();
      expect(proof.created >= beforeCreation).toBe(true);
      expect(proof.created <= afterCreation).toBe(true);
    });

    it('should handle empty roles array', () => {
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        [],
        capabilities,
        issuerDid
      );

      expect(credential.credentialSubject.roles).toEqual([]);
    });

    it('should handle empty capabilities array', () => {
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        [],
        issuerDid
      );

      expect(credential.credentialSubject.capabilities).toEqual([]);
    });

    it('should handle different tenant IDs', () => {
      const tenant1 = 'patreon';
      const tenant2 = 'substack';

      const credential1 = builder.createAccessCredential(
        userDid,
        tenant1,
        roles,
        capabilities,
        issuerDid
      );
      const credential2 = builder.createAccessCredential(
        userDid,
        tenant2,
        roles,
        capabilities,
        issuerDid
      );

      expect(credential1.credentialSubject.tenantId).toBe(tenant1);
      expect(credential2.credentialSubject.tenantId).toBe(tenant2);
    });

    it('should handle different user DIDs', () => {
      const user1 = 'did:logto:user1';
      const user2 = 'did:logto:user2';

      const credential1 = builder.createAccessCredential(
        user1,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );
      const credential2 = builder.createAccessCredential(
        user2,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );

      expect(credential1.credentialSubject.id).toBe(user1);
      expect(credential2.credentialSubject.id).toBe(user2);
    });

    it('should handle different issuer DIDs', () => {
      const issuer1 = 'did:cheqd:issuer1';
      const issuer2 = 'did:cheqd:issuer2';

      const credential1 = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuer1
      );
      const credential2 = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuer2
      );

      expect(credential1.issuer).toBe(issuer1);
      expect(credential2.issuer).toBe(issuer2);
    });

    it('should create valid AccessCredential type', () => {
      const credential = builder.createAccessCredential(
        userDid,
        tenantId,
        roles,
        capabilities,
        issuerDid
      );

      // Type check - should match AccessCredential interface
      const typedCredential: AccessCredential = credential;
      expect(typedCredential.type).toEqual(['VerifiableCredential', 'AccessCredential']);
      expect(typedCredential.credentialSubject.tenantId).toBeDefined();
      expect(Array.isArray(typedCredential.credentialSubject.roles)).toBe(true);
      expect(Array.isArray(typedCredential.credentialSubject.capabilities)).toBe(true);
    });

    it('should handle ISO 8601 expiration dates', () => {
      const expirationDates = [
        '2025-12-31T23:59:59Z',
        '2025-12-31T23:59:59.000Z',
        '2025-12-31T23:59:59+00:00',
      ];

      for (const expiresAt of expirationDates) {
        const credential = builder.createAccessCredential(
          userDid,
          tenantId,
          roles,
          capabilities,
          issuerDid,
          expiresAt
        );

        expect(credential.credentialSubject.expiresAt).toBe(expiresAt);
      }
    });
  });
});




