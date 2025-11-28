/**
 * Generated from Action.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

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
