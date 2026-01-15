/**
 * Generated from PendingCredential.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A credential request pending issuance
 */
export interface PendingCredential {
  /**
   * Unique request identifier
   */
  requestId: string;
  /**
   * Credo credential request structure
   */
  credentialRequest?: {
    [k: string]: unknown;
  };
  /**
   * Request status
   */
  status: "pending" | "issued" | "failed";
  /**
   * When the request was created
   */
  createdAt: string;
  /**
   * Error message if request failed
   */
  error?: string;
}
