/**
 * Generated from Persona.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A self-asserted profile linking a DID to human-readable attributes and roles.
 */
export interface Persona {
  /**
   * The DID associated with this persona (e.g., did:key:..., did:cheqd:...)
   */
  id: string;
  /**
   * Display name for this persona (e.g., 'Luke - Creative')
   */
  name: string;
  /**
   * Short bio or description
   */
  description?: string;
  /**
   * URI to an avatar image
   */
  avatar?: string;
  /**
   * List of roles or attributes this persona represents (e.g., 'Photographer', 'Engineer')
   */
  roles?: string[];
  /**
   * Linked accounts relevant to this persona
   */
  accounts?: {
    service: string;
    identifier: string;
    url?: string;
  }[];
  /**
   * Payment address (e.g. Lightning, Cheqd) for royalties/payments
   */
  paymentAddress?: string;
  /**
   * UI theme preferences for this persona
   */
  theme?: {
    color?: string;
    icon?: string;
  };
}
