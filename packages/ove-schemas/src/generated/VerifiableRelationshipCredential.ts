/**
 * Generated from VerifiableRelationshipCredential.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A credential asserting a relationship between two entities (VRC).
 */
export interface VerifiableRelationshipCredential {
  credentialSubject?: {
    /**
     * Pairwise DID or relationship ID
     */
    id?: string;
    from: {
      did: string;
      name?: string;
      alsoKnownAs?: string[];
    };
    to: {
      did: string;
      name?: string;
      alsoKnownAs?: string[];
    };
    /**
     * URI or term defining the relationship (e.g. 'Coworker', 'Friend')
     */
    relationshipType: string;
    startDate?: string;
    endDate?: string;
  };
}
