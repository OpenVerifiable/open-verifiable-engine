/**
 * Generated from UploadResult.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * Result of a file upload operation
 */
export interface UploadResult {
  /**
   * SHA-256 hash of the uploaded file
   */
  hash?: string;
  /**
   * Whether C2PA manifest was detected
   */
  c2paPresent?: boolean;
  /**
   * Hash of the C2PA manifest
   */
  c2paHash?: string;
  /**
   * Whether C2PA hash matches file hash
   */
  c2paHashMatch?: boolean;
  /**
   * Risk assessment flags
   */
  flags?: RiskFlag[];
  /**
   * Error message if upload failed
   */
  error?: string;
  /**
   * URL for file preview
   */
  previewUrl?: string;
  formatSupport?: FormatSupportInfo;
  /**
   * Detected MIME type
   */
  mimeType?: string;
  /**
   * Detailed C2PA validation results
   */
  validationStatus?: ValidationStatus[];
}
/**
 * A risk assessment flag
 */
export interface RiskFlag {
  /**
   * Flag identifier
   */
  flagId: string;
  /**
   * Risk severity level
   */
  severity: "low" | "medium" | "high" | "critical" | "warning" | "info" | "pass";
  /**
   * Risk category
   */
  category:
    | "editing"
    | "tool"
    | "signature"
    | "ingredient"
    | "validation"
    | "identity"
    | "integrity"
    | "provenance"
    | "graph";
  /**
   * Human-readable risk message (deprecated, use details instead)
   */
  message?: string;
  /**
   * Risk code identifier
   */
  code?: string;
  /**
   * Evidence metadata
   */
  metadata?: {
    [k: string]: unknown;
  };
  /**
   * Visibility scope of the risk flag
   */
  scope?: "public" | "private";
  /**
   * Detailed description of the risk flag
   */
  details?: string;
}
/**
 * Information about format support status
 */
export interface FormatSupportInfo {
  /**
   * Support level
   */
  status: "full" | "spec_only" | "unsupported";
  /**
   * Additional information about support
   */
  message?: string;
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
