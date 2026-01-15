/**
 * Generated from DomainLinkageCredential.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * Verifiable Credential that links a DID to a domain name (Well-Known DID Configuration).
 */
export interface DomainLinkageCredential {
  credentialSubject?: {
    /**
     * The DID being linked
     */
    id: string;
    /**
     * The domain origin (e.g. https://example.com)
     */
    origin: string;
  };
}
