/**
 * Generated from RiskFlag.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A risk assessment flag
 */
export interface RiskFlag {
  /**
   * Risk severity level
   */
  severity: "low" | "medium" | "high" | "critical";
  /**
   * Risk category
   */
  category: "editing" | "tool" | "signature" | "ingredient" | "validation";
  /**
   * Human-readable risk message
   */
  message: string;
  /**
   * Risk code identifier
   */
  code?: string;
}
