/**
 * Generated from AssertionTemplate.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A pre-configured set of C2PA assertions for common signing tasks.
 */
export interface AssertionTemplate {
  id: string;
  /**
   * Display name (e.g., 'AI Art Creation')
   */
  name: string;
  /**
   * Emoji or icon URL
   */
  icon?: string;
  description?: string;
  /**
   * Default values for assertions
   */
  defaults?: {
    action?: string;
    digitalSourceType?: string;
    softwareAgent?: string;
  };
  /**
   * Fields to prompt the user for at signing time
   */
  prompts?: {
    field: string;
    label: string;
    type?: "text" | "select" | "boolean";
    options?: string[];
  }[];
}
