/**
 * Generated from ValidationStatus.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * Describes the validation status of a specific part of a C2PA manifest. Maps to c2pa-rs ValidationStatus.
 */
export interface ValidationStatus {
  /**
   * The validation status code (e.g. 'claim.missing', 'claimSignature.validated').
   */
  code: string;
  /**
   * The internal JUMBF reference to the entity that was validated.
   */
  url?: string;
  /**
   * A human-readable description of the validation that was performed.
   */
  explanation?: string;
  /**
   * Deprecated: Indicates if the validation was successful.
   */
  success?: boolean;
  /**
   * The kind of validation result, mapping to log severity.
   */
  kind?: "Success" | "Failure" | "Informational";
  /**
   * The internal JUMBF reference to the Ingredient that was validated.
   */
  ingredient_uri?: string;
}
