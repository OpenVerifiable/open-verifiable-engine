/**
 * Generated from Ingredient.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * An ingredient assertion based on C2PA V3 spec and c2pa-rs Ingredient struct.
 */
export interface Ingredient {
  /**
   * The relationship of the ingredient to the current asset.
   */
  relationship: "parentOf" | "componentOf" | "inputTo";
  /**
   * Name of the ingredient.
   */
  "dc:title"?: string;
  /**
   * Media Type of the ingredient.
   */
  "dc:format"?: string;
  /**
   * Unique identifier such as the value of the ingredient's xmpMM:InstanceID.
   */
  instanceID?: string;
  /**
   * Results from the claim generator performing full validation on the ingredient asset.
   */
  validationResults?: ValidationStatus[];
  /**
   * Hashed URI to the box corresponding to the active manifest of the ingredient.
   */
  activeManifest?: {
    url?: string;
    alg?: string;
    hash?: string;
  };
  /**
   * Hashed URI reference to a thumbnail in a data box.
   */
  thumbnail?: {
    url?: string;
    alg?: string;
    hash?: string;
  };
  /**
   * Additional description of the ingredient.
   */
  description?: string;
  /**
   * URI to an informational page about the ingredient or its data.
   */
  informationalURI?: string;
}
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
