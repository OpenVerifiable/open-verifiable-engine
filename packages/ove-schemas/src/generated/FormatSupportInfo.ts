/**
 * Generated from FormatSupportInfo.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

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
