/**
 * Generated from SigningProfile.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * Configuration linking a Persona to specific signing keys and templates.
 */
export interface SigningProfile {
  id: string;
  /**
   * Profile name
   */
  name?: string;
  /**
   * Link to a Persona
   */
  personaId: string;
  /**
   * Which DID/Key to use for signing
   */
  signingKeyId: string;
  /**
   * List of AssertionTemplate IDs valid for this profile
   */
  allowedTemplates?: string[];
}
