/**
 * Generated from OpenVerifiable Payment Receipt Credential.json
 * DO NOT EDIT MANUALLY - regenerate with pnpm generate-types
 */

/**
 * A verifiable credential that proves payment was made for a specific service in the OpenVerifiable ecosystem
 */
export interface OpenVerifiablePaymentReceiptCredential {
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
     * DID of the payer
     */
    id: string;
    /**
     * Unique identifier for this payment transaction
     */
    paymentId: string;
    /**
     * Identifier of the service that was paid for (e.g., 'ai-analysis', 'c2pa-signing', 'premium-storage')
     */
    service: string;
    amount: {
      value: number;
      currency: "USD" | "EUR" | "CHEQ" | "BTC" | "SAT";
    };
    /**
     * DID of the service provider who received the payment
     */
    providerDid: string;
    /**
     * Payment method used
     */
    paymentMethod: "lightning" | "stripe" | "cheqd" | "bitcoin";
    /**
     * When the payment was completed
     */
    paidAt: string;
    /**
     * Optional: Hash of the resource this payment was for (e.g., asset hash)
     */
    resourceHash?: string;
  };
  /**
   * DID of the issuer (the payment processor or service provider)
   */
  issuer: string;
  /**
   * When this receipt credential was issued
   */
  issuanceDate: string;
  /**
   * When this credential becomes valid (W3C VC 2.0)
   */
  validFrom?: string;
}
