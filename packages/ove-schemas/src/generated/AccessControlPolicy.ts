/**
 * Generated from AccessControlPolicy.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * Defines access control rules for OVE resources
 */
export interface AccessControlPolicy {
  /**
   * The resource (asset hash, collection ID) this policy applies to
   */
  resourceId: string;
  rules: {
    /**
     * The action being controlled
     */
    action: "read" | "write" | "sign" | "delete" | "admin";
    subject: {
      type: "did" | "role" | "group" | "any";
      /**
       * The DID or role name
       */
      id: string;
    };
    effect: "allow" | "deny";
    /**
     * Optional conditions (e.g. time range, payment required)
     */
    conditions?: {
      [k: string]: unknown;
    };
  }[];
}
