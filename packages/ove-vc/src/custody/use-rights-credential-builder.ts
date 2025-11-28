import { randomUUID } from 'crypto';
import type { VerifiableCredential } from '@veramo/core';

/**
 * Use Rights Credential Builder
 * 
 * Builds UseRightsCredentials that express control rights over entities.
 * Replaces "license" or "ownership" with use rights semantics.
 */
export class UseRightsCredentialBuilder {
  /**
   * Create UseRightsCredential
   * 
   * Expresses what an entity is allowed to do with another entity.
   */
  createUseRightsCredential(
    issuerDid: string,
    holderDid: string,
    asset: {
      id: string;  // DID or hash of the asset
      hash?: string;  // Optional hash for content entities
    },
    rights: {
      canViewPrivate?: boolean;
      canView?: boolean;
      canRedistribute?: boolean;
      canCommercialize?: boolean;
      canDelegate?: boolean;
      expiresAt?: string;  // ISO timestamp
    },
    custodyRelation: {
      kind: 'non-custodial_viewer' | 'licensed_user' | 'delegated_controller';
      grantedBy: string;  // DID of the entity granting these rights
    }
  ): Omit<VerifiableCredential, 'proof'> {
    const actions: string[] = [];
    if (rights.canView) actions.push('display');
    if (rights.canViewPrivate) actions.push('read');
    if (rights.canRedistribute) actions.push('distribute');
    if (rights.canCommercialize) actions.push('commercialUse');
    if (rights.canDelegate) actions.push('grantUse');

    const constraints: Array<{ leftOperand: string; operator: string; rightOperand: string }> = [];
    if (rights.expiresAt) {
      constraints.push({
        leftOperand: 'dateTime',
        operator: 'lte',
        rightOperand: rights.expiresAt
      });
    }

    return {
      '@context': [
        'https://www.w3.org/2018/credentials/v1',
        'http://www.w3.org/ns/odrl.jsonld'
      ],
      id: `urn:uuid:${randomUUID()}`,
      type: ['VerifiableCredential', 'UseRightsCredential'],
      issuer: issuerDid,
      validFrom: new Date().toISOString(),
      issuanceDate: new Date().toISOString(),
      credentialSubject: {
        id: holderDid,
        policy: {
          '@type': 'Agreement',
          uid: `urn:uuid:${randomUUID()}`,
          profile: 'http://www.w3.org/ns/odrl/2/ODRL22',
          permission: [{
            target: asset.id,
            action: actions.length === 1 ? actions[0] : actions,
            assigner: custodyRelation.grantedBy,
            assignee: holderDid,
            ...(constraints.length > 0 && { constraint: constraints })
          }]
        },
        // Legacy fields
        asset: {
          id: asset.id,
          ...(asset.hash && { hash: asset.hash }),
        },
        rights: {
          ...(rights.canViewPrivate !== undefined && { canViewPrivate: rights.canViewPrivate }),
          ...(rights.canView !== undefined && { canView: rights.canView }),
          ...(rights.canRedistribute !== undefined && { canRedistribute: rights.canRedistribute }),
          ...(rights.canCommercialize !== undefined && { canCommercialize: rights.canCommercialize }),
          ...(rights.canDelegate !== undefined && { canDelegate: rights.canDelegate }),
          ...(rights.expiresAt && { expiresAt: rights.expiresAt }),
        },
        custodyRelation: {
          kind: custodyRelation.kind,
          grantedBy: custodyRelation.grantedBy,
        },
      },
    };
  }
}

