import { describe, it, expect, beforeEach } from 'vitest';
import { EnvelopeBuilder } from '../services/envelope-builder.js';
import type { OVEEnvelope } from '../interfaces.js';

describe('EnvelopeBuilder', () => {
  let builder: EnvelopeBuilder;
  const engineDid = 'did:cheqd:testnet:engine-root';

  beforeEach(() => {
    builder = new EnvelopeBuilder({
      engineDid,
      schemaUri: 'https://schemas.ove.dev/content-registration/v1',
      schemaVersion: '1.0.0',
    });
  });

  it('should build envelope from credential', () => {
    const credential = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'ContentRegistrationCredential'],
      credentialSubject: {
        id: 'did:cheqd:testnet:creator123',
        'schema:identifier': {
          'schema:propertyID': 'contentHash',
          'schema:value': 'sha256-abc123',
        },
        'schema:dateCreated': '2025-01-14T10:00:00Z',
      },
      issuer: 'did:cheqd:testnet:issuer',
      issuanceDate: '2025-01-14T10:00:00Z',
    };

    const envelope = builder.buildEnvelope(credential, 'did:cheqd:testnet:creator123');

    expect(envelope).toBeDefined();
    expect(envelope.entity_id).toBe('did:cheqd:testnet:creator123');
    expect(envelope.custodian_id).toBe(engineDid);
    expect(envelope.content_hash).toBe('sha256-abc123');
    expect(envelope.schema_uri).toBe('https://schemas.ove.dev/content-registration/v1');
    expect(envelope.status).toBe('active');
    expect(envelope.payload_b64).toBeDefined();
    expect(envelope.crypto.enc_alg).toBe('none');
  });

  it('should use provided custodian ID', () => {
    const credential = {
      credentialSubject: {
        id: 'did:cheqd:testnet:creator123',
        'schema:identifier': {
          'schema:value': 'sha256-abc123',
        },
      },
    };

    const customCustodian = 'did:cheqd:testnet:custom-custodian';
    const envelope = builder.buildEnvelope(credential, 'did:cheqd:testnet:creator123', customCustodian);

    expect(envelope.custodian_id).toBe(customCustodian);
  });

  it('should extract metadata from credential', () => {
    const credential = {
      credentialSubject: {
        id: 'did:cheqd:testnet:creator123',
        'schema:identifier': {
          'schema:value': 'sha256-abc123',
        },
        'ov:softPerceptualHash': 'soft_hash',
        'ov:mediumPerceptualHash': 'medium_hash',
        'schema:url': 'https://example.com/content.jpg',
        'ov:status': 'published',
      },
    };

    const metadata = builder.extractMetadata(credential);

    expect(metadata.content_hash).toBe('sha256-abc123');
    expect(metadata.perceptual_hash_soft).toBe('soft_hash');
    expect(metadata.perceptual_hash_medium).toBe('medium_hash');
    expect(metadata.is_publicly_accessible).toBe(true);
    expect(metadata.public_url).toBe('https://example.com/content.jpg');
    expect(metadata.registration_status).toBe('published');
  });

  it('should throw error if content hash is missing', () => {
    const credential = {
      credentialSubject: {
        id: 'did:cheqd:testnet:creator123',
      },
    };

    expect(() => {
      builder.buildEnvelope(credential, 'did:cheqd:testnet:creator123');
    }).toThrow('Credential missing content hash');
  });

  it('should handle string credential input', () => {
    const credential = JSON.stringify({
      credentialSubject: {
        id: 'did:cheqd:testnet:creator123',
        'schema:identifier': {
          'schema:value': 'sha256-abc123',
        },
      },
    });

    const envelope = builder.buildEnvelope(credential, 'did:cheqd:testnet:creator123');

    expect(envelope.content_hash).toBe('sha256-abc123');
  });
});




