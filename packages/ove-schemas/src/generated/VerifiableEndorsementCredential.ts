/**
 * Generated from VerifiableEndorsementCredential.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A credential asserting an endorsement of one entity by another in the context of a relationship (VEC).
 */
export interface VerifiableEndorsementCredential {
  credentialSubject?: {
    id?: string;
    relationshipCredential: {
      id: string;
      digest?: string;
    };
    endorser: {
      did: string;
      name?: string;
    };
    endorsed: {
      did: string;
      name?: string;
    };
    endorsementClaims: {
      type: "FormalClaim" | "FreeForm";
      claimType: string;
      value: string | number | boolean | Record<string, unknown> | unknown[];
    }[];
  };
}
