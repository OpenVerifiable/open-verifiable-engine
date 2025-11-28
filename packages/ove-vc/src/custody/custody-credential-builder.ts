import { randomUUID } from 'crypto';
import type { VerifiableCredential } from '@veramo/core';

/**
 * Custody Credential Builder
 * 
 * Builds CustodyCredentials that express ongoing custody relationships.
 * Replaces "ownership" with custody semantics.
 */
export class CustodyCredentialBuilder {
  /**
   * Create CustodyCredential
   * 
   * Expresses that an entity has custody of another entity (content, vault, etc.)
   */
  createCustodyCredential(
    issuerDid: string,
    custodianDid: string,
    custodyOf: {
      id: string;  // DID or hash of the entity in custody
      hash?: string;  // Optional hash for content entities
      startedAt: string;  // ISO timestamp
      custodyKind: 'original_creator' | 'licensed_holder' | 'delegated' | 'transferred';
    }
  ): Omit<VerifiableCredential, 'proof'> {
    return {
      '@context': [
        'https://www.w3.org/2018/credentials/v1',
        'http://www.w3.org/ns/odrl.jsonld'
      ],
      id: `urn:uuid:${randomUUID()}`,
      type: ['VerifiableCredential', 'CustodyCredential'],
      issuer: issuerDid,
      validFrom: new Date().toISOString(),
      issuanceDate: new Date().toISOString(),
      credentialSubject: {
        id: custodianDid,
        policy: {
          '@type': 'Agreement',
          uid: `urn:uuid:${randomUUID()}`,
          profile: 'http://www.w3.org/ns/odrl/2/ODRL22',
          permission: [{
            target: custodyOf.id,
            action: 'use',
            assigner: issuerDid,
            assignee: custodianDid,
            constraint: [{
              leftOperand: 'dateTime',
              operator: 'gte',
              rightOperand: custodyOf.startedAt
            }]
          }]
        },
        // Legacy support for internal logic until fully migrated
        custodyOf: {
          id: custodyOf.id,
          ...(custodyOf.hash && { hash: custodyOf.hash }),
          startedAt: custodyOf.startedAt,
          custodyKind: custodyOf.custodyKind,
        },
      },
    };
  }
}

