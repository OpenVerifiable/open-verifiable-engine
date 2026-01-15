/**
 * Generated from PersonhoodCredential.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A credential asserting that the subject is a unique natural person within the issuer's context (PHC).
 */
export interface PersonhoodCredential {
  credentialSubject?: {
    /**
     * The DID of the person
     */
    id: string;
    /**
     * A privacy-preserving hash ensuring this person has only one PHC.
     */
    uniquenessHash: string;
    /**
     * The context in which uniqueness is asserted
     */
    issuerContext: string;
    levelOfAssurance?: "low" | "medium" | "high" | "very-high";
    /**
     * A privacy-preserving link to a DIF Verified Person credential.
     */
    verifiedPerson?: {
      /**
       * The ID of the referenced Verified Person credential.
       */
      id: string;
      /**
       * Cryptographic digest of the verified person data.
       */
      digest?: string;
      /**
       * List of claim keys verified (e.g. 'birthDate', 'nationality') without revealing values.
       */
      claims?: string[];
    };
  };
}
