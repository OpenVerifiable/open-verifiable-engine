/**
 * Generated from SigningInstruction.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A generic C2PA assertion wrapper.
 */
export type C2PAAssertion =
  | Action
  | Ingredient
  | ValidationStatus
  | {
      label: string;
      data: {
        [k: string]: unknown;
      };
    };

/**
 * Request payload sent to the signing service to create a C2PA manifest.
 */
export interface SigningInstruction {
  /**
   * Path or reference to the file to be signed
   */
  targetFile: string;
  manifest: ManifestDefinition;
  /**
   * Paths to ingredient files referenced in the manifest
   */
  ingredientPaths?: string[];
  signerInfo: {
    alg: "es256" | "ps256" | "ed25519";
    /**
     * ID of the key to sign with
     */
    keyId?: string;
    /**
     * Issuer name
     */
    issuer?: string;
    /**
     * The Persona DID this signature represents
     */
    personaId?: string;
  };
  /**
   * Optional ID of the SigningProfile used
   */
  profileId?: string;
  /**
   * Desired output format (e.g. 'image/jpeg')
   */
  outputFormat?: string;
  /**
   * Optional path to save the signed file
   */
  outputPath?: string;
}
/**
 * The manifest definition to apply
 */
export interface ManifestDefinition {
  /**
   * Vendor identifier (e.g. 'open-verifiable')
   */
  vendor?: string;
  /**
   * Claim generator string (e.g. 'OpenVerifiable/1.0')
   */
  claim_generator?: string;
  /**
   * Title of the asset
   */
  title?: string;
  /**
   * MIME type of the asset
   */
  format?: string;
  /**
   * Unique instance identifier
   */
  instance_id?: string;
  /**
   * List of assertions to include
   */
  assertions: C2PAAssertion[];
  /**
   * List of ingredients to include
   */
  ingredients?: Ingredient[];
  /**
   * Thumbnail configuration
   */
  thumbnail?: {
    format?: string;
    identifier?: string;
  };
}
/**
 * Defines a single action taken on an asset, mirroring c2pa-rs Action struct.
 */
export interface Action {
  /**
   * The label associated with this action (e.g. 'c2pa.created', 'c2pa.edited').
   */
  action: string;
  /**
   * Timestamp of when the action occurred (ISO-8601).
   */
  when?: string;
  /**
   * The software agent that performed the action.
   */
  softwareAgent?:
    | string
    | {
        name: string;
        version?: string;
        icon?: string;
        operatingSystem?: string;
      };
  /**
   * URI defined at https://cv.iptc.org/newscodes/digitalsourcetype/
   */
  digitalSourceType?: string;
  /**
   * Additional description of the action (v2).
   */
  description?: string;
  /**
   * The reason why this action was performed (required for c2pa.redacted).
   */
  reason?: string;
  /**
   * Additional parameters of the action.
   */
  parameters?: {
    ingredient?: {
      url?: string;
      alg?: string;
      hash?: string;
    };
    description?: string;
    redacted?: string;
    ingredients?: {
      url?: string;
      alg?: string;
      hash?: string;
    }[];
    [k: string]: unknown;
  };
  changes?: {
    region?: {
      type?: "temporal" | "spatial" | "coordinate";
      name?: string;
    }[];
  }[];
}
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
