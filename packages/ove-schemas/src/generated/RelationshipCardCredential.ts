/**
 * Generated from RelationshipCardCredential.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A digital business card wrapped in a VC, referencing a VRC (r-card).
 */
export interface RelationshipCardCredential {
  credentialSubject?: {
    /**
     * Subject DID
     */
    id?: string;
    relationshipCredential: {
      id: string;
      digest?: string;
    };
    /**
     * jCard (RFC 7095) data array
     */
    jcard: unknown[];
  };
}
