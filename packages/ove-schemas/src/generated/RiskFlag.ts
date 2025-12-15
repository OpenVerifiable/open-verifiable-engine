/**
 * Generated from RiskFlag.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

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
