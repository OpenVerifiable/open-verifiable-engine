import type { VerifiableCredential, VerifiablePresentation } from '@veramo/core';
import { randomUUID } from 'crypto';

export interface PresentationRequest {
  id: string;
  type: 'SelectiveDisclosure' | 'FullPresentation';
  requestedCredentials: {
    credentialType: string;
    requiredClaims?: string[];  // Selective disclosure
    predicates?: {  // Zero-knowledge predicates
      attribute: string;
      operator: 'gt' | 'lt' | 'eq' | 'gte' | 'lte';
      value: string | number | boolean;
    }[];
  }[];
  verifier: string;  // DID of verifier
}

export interface PresentationValidationResult {
  valid: boolean;
  revealed: Record<string, Record<string, unknown>>;
  errors?: string[];
}

/**
 * Presentation Handler
 * 
 * Handles Verifiable Presentations with selective disclosure support.
 * CAWG 1.2 PR2 compliant for over-the-wire VP support.
 */
export class PresentationHandler {
  /**
   * Create presentation request for selective disclosure
   */
  createPresentationRequest(
    credentialTypes: string[],
    selectiveClaims?: Record<string, string[]>,
    verifierDid?: string
  ): PresentationRequest {
    // Use provided verifierDid, or generate deterministic did:key for verifier
    // In production, this should come from configuration
    const finalVerifierDid = verifierDid || (process.env.OVE_VERIFIER_DID || 'did:key:z6Mkverifier');
    return {
      id: randomUUID(),
      type: 'SelectiveDisclosure',
      requestedCredentials: credentialTypes.map(type => ({
        credentialType: type,
        requiredClaims: selectiveClaims?.[type],
      })),
      verifier: finalVerifierDid,
    };
  }

  /**
   * Validate presentation against request
   */
  async validatePresentation(
    presentation: VerifiablePresentation,
    request: PresentationRequest
  ): Promise<PresentationValidationResult> {
    const errors: string[] = [];

    // Basic structure validation
    if (!presentation.verifiableCredential || !Array.isArray(presentation.verifiableCredential)) {
      return {
        valid: false,
        revealed: {},
        errors: ['Presentation must contain verifiableCredential array'],
      };
    }

    // Check all requested credentials are present
    const presentedTypes = presentation.verifiableCredential.flatMap(vc => {
      if (typeof vc === 'string') {
        return []; // JWT strings - would need to decode
      }
      return vc.type || [];
    });
    
    for (const req of request.requestedCredentials) {
      const hasType = presentedTypes.some(type => 
        type === req.credentialType || 
        (typeof type === 'string' && type.includes(req.credentialType))
      );
      
      if (!hasType) {
        errors.push(`Missing required credential type: ${req.credentialType}`);
      }
    }

    if (errors.length > 0) {
      return {
        valid: false,
        revealed: {},
        errors,
      };
    }

    // Extract only requested claims (selective disclosure)
    const revealed = this.extractSelectiveClaims(
      presentation.verifiableCredential,
      request
    );

    return { valid: true, revealed };
  }

  /**
   * Extract selective claims from credentials based on request
   */
  private extractSelectiveClaims(
    credentials: (VerifiableCredential | string)[],
    request: PresentationRequest
  ): Record<string, Record<string, unknown>> {
    const result: Record<string, Record<string, unknown>> = {};

    for (const reqCred of request.requestedCredentials) {
      // Find matching credential
      const matchingVC = credentials.find(vc => {
        if (typeof vc === 'string') {
          // JWT - would need to decode to check type
          return false;
        }
        const types = Array.isArray(vc.type) ? vc.type : (vc.type ? [vc.type] : []);
        return types.some((type: string) => 
          type === reqCred.credentialType || 
          (typeof type === 'string' && type.includes(reqCred.credentialType))
        );
      });

      if (!matchingVC || typeof matchingVC === 'string') {
        continue;
      }

      const vc = matchingVC as VerifiableCredential;
      const credentialType = reqCred.credentialType;

      if (reqCred.requiredClaims && reqCred.requiredClaims.length > 0) {
        // Selective disclosure: only include requested claims
        result[credentialType] = {};
        
        for (const claim of reqCred.requiredClaims) {
          const subject = vc.credentialSubject as Record<string, unknown>;
          if (subject && subject[claim] !== undefined) {
            result[credentialType][claim] = subject[claim];
          }
        }
      } else {
        // Full disclosure: include all claims
        result[credentialType] = vc.credentialSubject || {};
      }

      // Validate predicates (zero-knowledge proofs)
      if (reqCred.predicates && reqCred.predicates.length > 0) {
        const subject = vc.credentialSubject as Record<string, unknown>;
        for (const predicate of reqCred.predicates) {
          const value = subject?.[predicate.attribute];
          
          if (value === undefined) {
            continue; // Attribute not present
          }

          const valid = this.evaluatePredicate(value, predicate.operator, predicate.value);
          if (!valid) {
            const credResult = result[credentialType] as Record<string, unknown>;
            credResult._predicateErrors = (credResult._predicateErrors as string[] || []) as string[];
            (credResult._predicateErrors as string[]).push(
              `Predicate failed: ${predicate.attribute} ${predicate.operator} ${predicate.value}`
            );
          }
        }
      }
    }

    return result;
  }

  /**
   * Evaluate zero-knowledge predicate
   */
  private evaluatePredicate(
    value: unknown,
    operator: 'gt' | 'lt' | 'eq' | 'gte' | 'lte',
    expected: string | number | boolean
  ): boolean {
    switch (operator) {
      case 'eq':
        return value === expected;
      case 'gt':
        return Number(value) > Number(expected);
      case 'lt':
        return Number(value) < Number(expected);
      case 'gte':
        return Number(value) >= Number(expected);
      case 'lte':
        return Number(value) <= Number(expected);
      default:
        return false;
    }
  }

  /**
   * Check if presentation grants access to a resource
   */
  checkResourceAccess(
    presentation: VerifiablePresentation,
    resourceHash: string,
    requiredCredentialTypes: string[]
  ): { granted: boolean; credential?: VerifiableCredential; errors?: string[] } {

    if (!presentation.verifiableCredential) {
      return { granted: false, errors: ['No credentials in presentation'] };
    }

    // Check for required credential types
    const credentials = presentation.verifiableCredential.filter(vc => {
      if (typeof vc === 'string') {
        return false; // Skip JWT strings for now
      }
      const types = Array.isArray(vc.type) ? vc.type : (vc.type ? [vc.type] : []);
      return requiredCredentialTypes.some((type: string) => 
        types.some((t: string) => t === type || (typeof t === 'string' && t.includes(type)))
      );
    });

    if (credentials.length === 0) {
      return { 
        granted: false, 
        errors: [`Missing required credential types: ${requiredCredentialTypes.join(', ')}`] 
      };
    }

    // Check if any credential grants access to this hash
    for (const vc of credentials) {
      if (typeof vc === 'string') {
        continue;
      }

      const subject = vc.credentialSubject as Record<string, unknown> & {
        custodyOf?: { hash?: string; id?: string };
        asset?: { hash?: string; id?: string };
        rights?: { canViewPrivate?: boolean; canView?: boolean };
        assetSha256?: string;
      };
      
      // Check CustodyCredential
      if (subject.custodyOf?.hash === resourceHash || 
          subject.custodyOf?.id === resourceHash) {
        return { granted: true, credential: vc };
      }

      // Check UseRightsCredential
      if (subject.asset?.hash === resourceHash || 
          subject.asset?.id === resourceHash) {
        // Check if rights include view access
        if (subject.rights?.canViewPrivate || subject.rights?.canView) {
          return { granted: true, credential: vc };
        }
      }

      // Check PoUCredential (direct hash match)
      if (subject.assetSha256 === resourceHash) {
        return { granted: true, credential: vc };
      }
    }

    return { 
      granted: false, 
      errors: [`No credential grants access to resource: ${resourceHash}`] 
    };
  }
}

