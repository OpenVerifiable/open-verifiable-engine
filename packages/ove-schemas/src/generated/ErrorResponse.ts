/**
 * Generated from ErrorResponse.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * Standard error response structure
 */
export interface ErrorResponse {
  /**
   * Error message
   */
  error: string;
  /**
   * Error code
   */
  code?: string;
  /**
   * Additional error details
   */
  details?: {
    [k: string]: unknown;
  };
  /**
   * Stack trace (development only)
   */
  stack?: string;
}
