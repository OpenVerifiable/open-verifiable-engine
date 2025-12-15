import { describe, it, expect, beforeEach } from 'vitest';
import { PresentationHandler } from '../presentation-handler.js';
import { CustodyCredentialBuilder } from '../../custody/custody-credential-builder.js';
import { UseRightsCredentialBuilder } from '../../custody/use-rights-credential-builder.js';
import { VcBuilder } from '../../vc-builder.js';
import type { VerifiablePresentation, VerifiableCredential } from '@veramo/core';

describe('PresentationHandler', () => {
  let handler: PresentationHandler;
  let custodyBuilder: CustodyCredentialBuilder;
  let rightsBuilder: UseRightsCredentialBuilder;
  let pouBuilder: VcBuilder;

  beforeEach(() => {
    handler = new PresentationHandler();
    custodyBuilder = new CustodyCredentialBuilder();
    rightsBuilder = new UseRightsCredentialBuilder();
    pouBuilder = new VcBuilder();
  });

  describe('createPresentationRequest', () => {
    it('should create a presentation request for selective disclosure', () => {
      const request = handler.createPresentationRequest(
        ['PoUCredential', 'CustodyCredential'],
        {
          PoUCredential: ['assetSha256', 'uploadedAt'],
        },
        'did:web:verifier.com'
      );

      expect(request.type).toBe('SelectiveDisclosure');
      expect(request.requestedCredentials).toHaveLength(2);
      expect(request.requestedCredentials[0].requiredClaims).toEqual(['assetSha256', 'uploadedAt']);
      expect(request.verifier).toBe('did:web:verifier.com');
    });
  });

  describe('validatePresentation', () => {
    it('should validate a presentation with required credentials', async () => {
      const pouVc = pouBuilder.createPoU('abc123', 'image/jpeg', 1024, 'did:web:issuer.com');
      // Mock subject ID for consistency with test
      pouVc.credentialSubject.id = 'did:example:user';
      
      const presentation: VerifiablePresentation = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiablePresentation'],
        holder: 'did:example:user',
        verifiableCredential: [pouVc as VerifiableCredential],
        proof: {
          type: 'Ed25519Signature2018',
          created: new Date().toISOString(),
          verificationMethod: 'did:example:user#key-1',
          proofPurpose: 'authentication',
        },
      };

      const request = handler.createPresentationRequest(['PoUCredential']);

      const result = await handler.validatePresentation(presentation, request);

      expect(result.valid).toBe(true);
    });

    it('should fail validation when required credentials are missing', async () => {
      const pouVc = pouBuilder.createPoU('abc123', 'image/jpeg', 1024, 'did:web:issuer.com');
      pouVc.credentialSubject.id = 'did:example:user';

      const presentation: VerifiablePresentation = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiablePresentation'],
        holder: 'did:example:user',
        verifiableCredential: [pouVc as VerifiableCredential],
        proof: {
          type: 'Ed25519Signature2018',
          created: new Date().toISOString(),
          verificationMethod: 'did:example:user#key-1',
          proofPurpose: 'authentication',
        },
      };

      const request = handler.createPresentationRequest(['CustodyCredential']);

      const result = await handler.validatePresentation(presentation, request);

      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors![0]).toContain('Missing required credential type');
    });

    it('should extract selective claims based on request', async () => {
      const pouVc = pouBuilder.createPoU('abc123', 'image/jpeg', 1024, 'did:web:issuer.com');
      pouVc.credentialSubject.id = 'did:example:user';
      (pouVc.credentialSubject as Record<string, unknown>).uploadedAt = '2024-01-01T00:00:00Z';
      // Add an extra field not in the builder type to test exclusion, using type assertion
      (pouVc.credentialSubject as Record<string, unknown>).internalId = 'internal-123';

      const presentation: VerifiablePresentation = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiablePresentation'],
        holder: 'did:example:user',
        verifiableCredential: [pouVc as VerifiableCredential],
        proof: {
          type: 'Ed25519Signature2018',
          created: new Date().toISOString(),
          verificationMethod: 'did:example:user#key-1',
          proofPurpose: 'authentication',
        },
      };

      const request = handler.createPresentationRequest(
        ['PoUCredential'],
        {
          PoUCredential: ['assetSha256', 'uploadedAt'],
        }
      );

      const result = await handler.validatePresentation(presentation, request);

      expect(result.valid).toBe(true);
      expect(result.revealed.PoUCredential).toHaveProperty('assetSha256');
      // uploadedAt isn't standard in PoUCredential interface from builder, checking if it passes through if present
      // Note: VcBuilder doesn't add uploadedAt by default, so we added it manually above.
      // However, validatePresentation extracts fields that exist.
      
      // Adjust expectation: 'uploadedAt' might not be extracted if not in the VC.
      // Since we added it, it should be there.
      expect(result.revealed.PoUCredential).toHaveProperty('uploadedAt');
      expect(result.revealed.PoUCredential).not.toHaveProperty('internalId');
    });
  });

  describe('checkResourceAccess', () => {
    it('should grant access when CustodyCredential matches resource hash', () => {
      const custodyVc = custodyBuilder.createCustodyCredential(
        'did:web:issuer.com',
        'did:example:user',
        {
          id: 'did:web:content.com',
          hash: 'resource-hash-123',
          startedAt: new Date().toISOString(),
          custodyKind: 'original_creator'
        }
      );

      const presentation: VerifiablePresentation = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiablePresentation'],
        holder: 'did:example:user',
        verifiableCredential: [custodyVc as unknown as VerifiableCredential],
        proof: {
          type: 'Ed25519Signature2018',
          created: new Date().toISOString(),
          verificationMethod: 'did:example:user#key-1',
          proofPurpose: 'authentication',
        },
      };

      const result = handler.checkResourceAccess(
        presentation,
        'resource-hash-123',
        ['CustodyCredential']
      );

      expect(result.granted).toBe(true);
      expect(result.credential).toBeDefined();
    });

    it('should grant access when UseRightsCredential has view permission', () => {
      const rightsVc = rightsBuilder.createUseRightsCredential(
        'did:web:issuer.com',
        'did:example:user',
        {
          id: 'did:web:content.com',
          hash: 'resource-hash-123'
        },
        {
          canViewPrivate: true
        },
        {
          kind: 'licensed_user',
          grantedBy: 'did:web:grantor.com'
        }
      );

      const presentation: VerifiablePresentation = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiablePresentation'],
        holder: 'did:example:user',
        verifiableCredential: [rightsVc as unknown as VerifiableCredential],
        proof: {
          type: 'Ed25519Signature2018',
          created: new Date().toISOString(),
          verificationMethod: 'did:example:user#key-1',
          proofPurpose: 'authentication',
        },
      };

      const result = handler.checkResourceAccess(
        presentation,
        'resource-hash-123',
        ['UseRightsCredential']
      );

      expect(result.granted).toBe(true);
    });

    it('should deny access when credential hash does not match', () => {
      const custodyVc = custodyBuilder.createCustodyCredential(
        'did:web:issuer.com',
        'did:example:user',
        {
          id: 'did:web:content.com',
          hash: 'different-hash', // Wrong hash
          startedAt: new Date().toISOString(),
          custodyKind: 'original_creator'
        }
      );

      const presentation: VerifiablePresentation = {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        type: ['VerifiablePresentation'],
        holder: 'did:example:user',
        verifiableCredential: [custodyVc as unknown as VerifiableCredential],
        proof: {
          type: 'Ed25519Signature2018',
          created: new Date().toISOString(),
          verificationMethod: 'did:example:user#key-1',
          proofPurpose: 'authentication',
        },
      };

      const result = handler.checkResourceAccess(
        presentation,
        'resource-hash-123',
        ['CustodyCredential']
      );

      expect(result.granted).toBe(false);
      // We provided the right type (CustodyCredential) but wrong hash, so it should pass type check but fail access check
      expect(result.errors).toBeDefined();
      expect(result.errors![0]).toContain('No credential grants access');
    });
  });
});

