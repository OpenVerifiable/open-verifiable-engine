/**
 * Generated from C2PAManifestStore.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A C2PA Manifest Store containing one or more manifests with provenance data
 */
export interface C2PAManifestStore {
  /**
   * The URN of the most recent manifest in the store
   */
  active_manifest: string;
  /**
   * Collection of manifests keyed by their URN
   */
  manifests: {
    [k: string]: Manifest;
  };
  /**
   * Validation results for the manifest store
   */
  validation_results?: {
    activeManifest?: ValidationStatus;
    ingredientDeltas?: IngredientDelta[];
  };
  /**
   * Overall validation state of the manifest store
   */
  validation_state?: "Valid" | "Invalid" | "Unknown";
}
/**
 * A C2PA manifest containing claim and assertions
 */
export interface Manifest {
  /**
   * The manifest label/URN
   */
  label?: string;
  /**
   * Title of the asset
   */
  title?: string;
  /**
   * MIME type or format identifier
   */
  format?: string;
  /**
   * Unique instance identifier (XMP IID)
   */
  instance_id?: string;
  /**
   * Information about the claim generator
   */
  claim_generator_info?: {
    name?: string;
    version?: string;
  }[];
  /**
   * List of ingredient manifests
   */
  ingredients?: Ingredient[];
  /**
   * List of assertions in the manifest
   */
  assertions?: Assertion[];
  signature_info?: SignatureInfo;
  /**
   * The claim structure (legacy format)
   */
  claim?: {
    alg?: string;
    assertions?: {
      hash?: string;
      url?: string;
    }[];
    claim_generator?: string;
    "dc:format"?: string;
    "dc:title"?: string;
    instanceID?: string;
  };
  /**
   * Assertion store (legacy format)
   */
  assertion_store?: {
    [k: string]: unknown;
  };
  signature?: SignatureInfo;
}
/**
 * An ingredient reference to another manifest
 */
export interface Ingredient {
  /**
   * Title of the ingredient
   */
  title?: string;
  /**
   * Format of the ingredient
   */
  format?: string;
  /**
   * Instance identifier
   */
  instance_id?: string;
  thumbnail?: {
    format?: string;
    identifier?: string;
  };
  /**
   * Relationship to the parent manifest
   */
  relationship?: "parentOf" | "componentOf" | "siblingOf";
  /**
   * URN of the active manifest for this ingredient
   */
  active_manifest?: string;
  validation_results?: ValidationStatus;
  label?: string;
}
/**
 * Validation status with success/failure lists
 */
export interface ValidationStatus {
  success?: ValidationItem[];
  informational?: ValidationItem[];
  failure?: ValidationItem[];
}
/**
 * A single validation result
 */
export interface ValidationItem {
  /**
   * Validation code (e.g., 'claimSignature.validated')
   */
  code: string;
  /**
   * Human-readable explanation
   */
  explanation?: string;
  /**
   * Reference URL to the validated element
   */
  url?: string;
}
/**
 * An assertion within a manifest
 */
export interface Assertion {
  /**
   * Assertion label (e.g., 'c2pa.actions.v2')
   */
  label: string;
  /**
   * Assertion data (structure varies by assertion type)
   */
  data?: {
    [k: string]: unknown;
  };
}
/**
 * Signature information
 */
export interface SignatureInfo {
  /**
   * Signature algorithm (e.g., 'Es256', 'ps256')
   */
  alg?: string;
  /**
   * Certificate issuer
   */
  issuer?: string;
  /**
   * Signature timestamp
   */
  time?: string;
  /**
   * Common name from certificate
   */
  common_name?: string;
  /**
   * Certificate serial number
   */
  cert_serial_number?: string;
}
/**
 * Validation delta for an ingredient
 */
export interface IngredientDelta {
  ingredientAssertionURI?: string;
  validationDeltas?: ValidationStatus;
}
