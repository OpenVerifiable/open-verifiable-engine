import { describe, it, expect, beforeEach } from 'vitest';
import { UseRightsCredentialBuilder } from '../use-rights-credential-builder.js';

describe('UseRightsCredentialBuilder', () => {
  let builder: UseRightsCredentialBuilder;

  beforeEach(() => {
    builder = new UseRightsCredentialBuilder();
  });

  it('should create a use rights credential with all rights', () => {
    const credential = builder.createUseRightsCredential(
      'did:web:issuer.com',
      'did:web:holder.com',
      {
        id: 'did:web:asset.com',
        hash: 'def456',
      },
      {
        canViewPrivate: true,
        canView: true,
        canRedistribute: false,
        canCommercialize: true,
        canDelegate: false,
        expiresAt: '2025-01-01T00:00:00Z',
      },
      {
        kind: 'licensed_user',
        grantedBy: 'did:web:grantor.com',
      }
    );

    expect(credential.type).toContain('UseRightsCredential');
    expect(credential.issuer).toBe('did:web:issuer.com');
    const subject = credential.credentialSubject as { 
      rights?: { canViewPrivate?: boolean; canCommercialize?: boolean };
      custodyRelation?: { kind?: string };
      policy?: { 
        '@type': string;
        permission: Array<{
          action: string | string[];
          constraint?: Array<{ leftOperand: string; rightOperand: string }>;
        }>;
      };
    };
    expect(subject.rights?.canViewPrivate).toBe(true);
    expect(subject.rights?.canCommercialize).toBe(true);
    expect(subject.custodyRelation?.kind).toBe('licensed_user');

    // ODRL checks
    expect(subject.policy?.['@type']).toBe('Agreement');
    const actions = subject.policy?.permission[0].action;
    expect(Array.isArray(actions)).toBe(true);
    expect(actions).toContain('read'); // canViewPrivate
    expect(actions).toContain('display'); // canView
    expect(actions).toContain('commercialUse'); // canCommercialize
    expect(subject.policy?.permission[0].constraint).toBeDefined();
    expect(subject.policy?.permission[0].constraint?.[0].rightOperand).toBe('2025-01-01T00:00:00Z');
  });

  it('should create credential with partial rights', () => {
    const credential = builder.createUseRightsCredential(
      'did:web:issuer.com',
      'did:web:holder.com',
      {
        id: 'did:web:asset.com',
      },
      {
        canView: true,
      },
      {
        kind: 'non-custodial_viewer',
        grantedBy: 'did:web:grantor.com',
      }
    );

    const subject = credential.credentialSubject as { 
      rights?: { canView?: boolean; canViewPrivate?: boolean };
      policy?: { permission: Array<{ action: string | string[] }> };
    };
    expect(subject.rights?.canView).toBe(true);
    expect(subject.rights).not.toHaveProperty('canViewPrivate');

    // ODRL checks
    expect(subject.policy?.permission[0].action).toBe('display'); // Single action
  });

  it('should support all custody relation kinds', () => {
    const kinds = ['non-custodial_viewer', 'licensed_user', 'delegated_controller'] as const;

    for (const kind of kinds) {
      const credential = builder.createUseRightsCredential(
        'did:web:issuer.com',
        'did:web:holder.com',
        { id: 'did:web:asset.com' },
        { canView: true },
        { kind, grantedBy: 'did:web:grantor.com' }
      );

      const subject = credential.credentialSubject as { custodyRelation?: { kind?: string } };
      expect(subject.custodyRelation?.kind).toBe(kind);
    }
  });
});

