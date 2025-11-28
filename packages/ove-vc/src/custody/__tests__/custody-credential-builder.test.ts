import { describe, it, expect } from 'vitest';
import { CustodyCredentialBuilder } from '../custody-credential-builder.js';

describe('CustodyCredentialBuilder', () => {
  let builder: CustodyCredentialBuilder;

  beforeEach(() => {
    builder = new CustodyCredentialBuilder();
  });

  it('should create a custody credential with all fields', () => {
    const credential = builder.createCustodyCredential(
      'did:web:issuer.com',
      'did:web:holder.com',
      {
        id: 'did:web:content.com',
        hash: 'abc123',
        startedAt: '2024-01-01T00:00:00Z',
        custodyKind: 'original_creator',
      }
    );

    expect(credential.type).toContain('CustodyCredential');
    expect(credential.issuer).toBe('did:web:issuer.com');
    expect(credential.credentialSubject).toHaveProperty('custodyOf');
    expect(credential.credentialSubject).toHaveProperty('policy');
    const subject = credential.credentialSubject as { 
      custodyOf?: { hash?: string; custodyKind?: string };
      policy?: { 
        '@type': string; 
        permission: Array<{ 
          target: string; 
          action: string; 
          constraint: Array<{ leftOperand: string; operator: string; rightOperand: string }> 
        }> 
      } 
    };
    expect(subject.custodyOf?.hash).toBe('abc123');
    expect(subject.custodyOf?.custodyKind).toBe('original_creator');
    
    // ODRL checks
    expect(subject.policy?.['@type']).toBe('Agreement');
    expect(subject.policy?.permission[0].target).toBe('did:web:content.com');
    expect(subject.policy?.permission[0].action).toBe('use');
    expect(subject.policy?.permission[0].constraint[0].rightOperand).toBe('2024-01-01T00:00:00Z');
  });

  it('should create custody credential without hash', () => {
    const credential = builder.createCustodyCredential(
      'did:web:issuer.com',
      'did:web:holder.com',
      {
        id: 'did:web:content.com',
        startedAt: '2024-01-01T00:00:00Z',
        custodyKind: 'licensed_holder',
      }
    );

    const subject = credential.credentialSubject as { custodyOf?: { hash?: string; custodyKind?: string } };
    expect(subject.custodyOf).not.toHaveProperty('hash');
    expect(subject.custodyOf?.custodyKind).toBe('licensed_holder');
  });

  it('should include all custody kinds', () => {
    const kinds = ['original_creator', 'licensed_holder', 'delegated', 'transferred'] as const;

    for (const kind of kinds) {
      const credential = builder.createCustodyCredential(
        'did:web:issuer.com',
        'did:web:holder.com',
        {
          id: 'did:web:content.com',
          startedAt: '2024-01-01T00:00:00Z',
          custodyKind: kind,
        }
      );

      const subject = credential.credentialSubject as { custodyOf?: { custodyKind?: string } };
      expect(subject.custodyOf?.custodyKind).toBe(kind);
    }
  });
});

