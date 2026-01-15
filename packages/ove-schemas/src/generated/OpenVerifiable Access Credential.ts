/**
 * Generated from OpenVerifiable Access Credential.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A verifiable credential that grants access rights to a specific tenant in the OpenVerifiable Engine
 */
export interface OpenVerifiableAccessCredential {
  /**
   * @minItems 1
   */
  "@context": [string, ...string[]];
  /**
   * @minItems 2
   */
  type: [string, string, ...string[]];
  credentialSubject: {
    /**
     * DID of the subject (user) who holds this access credential
     */
    id: string;
    /**
     * Identifier of the tenant this credential grants access to
     */
    tenantId: string;
    /**
     * Roles assigned to the subject within the tenant
     *
     * @minItems 1
     */
    roles: [
      "admin" | "editor" | "viewer" | "uploader",
      ...("admin" | "editor" | "viewer" | "uploader")[]
    ];
    /**
     * Specific capabilities granted to the subject
     *
     * @minItems 1
     */
    capabilities: [
      "upload" | "verify" | "delete" | "sign" | "manage" | "read",
      ...("upload" | "verify" | "delete" | "sign" | "manage" | "read")[]
    ];
    /**
     * Optional expiration date for this access credential
     */
    expiresAt?: string;
  };
  /**
   * DID of the issuer (the OpenVerifiable Engine)
   */
  issuer: string;
  /**
   * When this credential was issued
   */
  issuanceDate: string;
  /**
   * When this credential becomes valid (W3C VC 2.0)
   */
  validFrom?: string;
  /**
   * Optional revocation status (StatusList2021)
   */
  credentialStatus?: {
    id?: string;
    type?: "StatusList2021Entry";
  };
}
