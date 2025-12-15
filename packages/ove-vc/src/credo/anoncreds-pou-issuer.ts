import { PoUCredential } from '@ove/schemas';
import { Agent } from '@credo-ts/core';

export class AnonCredsPoUIssuer {
  constructor(
    private agent: Agent,
    private credentialDefinitionId: string
  ) {}

  /**
   * Creates a Credential Offer for a PoU credential
   * This allows the user to download the offer and redeem it for a credential
   * in their own agent/wallet.
   */
  async createOffer(vc: PoUCredential) {
    const attributes = [
      { name: 'assetSha256', value: vc.credentialSubject.assetSha256 },
      { name: 'mediaType', value: vc.credentialSubject.mediaType },
      { name: 'size', value: String(vc.credentialSubject.size) },
      { name: 'timestamp', value: vc.credentialSubject.timestamp },
      { name: 'trustPoints', value: String(vc.credentialSubject.trustPoints || 0) },
      { name: 'evidenceRef', value: vc.credentialSubject.evidenceRef || '' },
      { name: 'riskFlags', value: JSON.stringify(vc.credentialSubject.riskFlags || []) }
    ];

    // Create credential offer using Credo
    // We use the AnonCreds module directly to create the offer object
    // Note: We are creating an "out-of-band" offer that isn't tied to a specific connection yet
    // This allows it to be "downloadable" (e.g. QR code or JSON blob)
    
    // In Credo 0.5.x, createCredentialOffer is not exposed on the main module API
    // We need to access the protocol directly or use the issuer service
    // However, looking at available methods: 'anonCredsIssuerService' is available
    
    // Let's try to use the service directly if available
    if (this.agent.modules.anoncreds.anonCredsIssuerService) {
      try {
        console.log(`🔄 Creating AnonCreds offer with cred def: ${this.credentialDefinitionId}`);
        // The service usually has createCredentialOffer
        const offer = await (this.agent.modules.anoncreds as Record<string, unknown> & { anonCredsIssuerService?: { createCredentialOffer: (context: unknown, args: unknown) => Promise<unknown> } }).anonCredsIssuerService?.createCredentialOffer(
          this.agent.context,
          {
            credentialDefinitionId: this.credentialDefinitionId,
            attributes,
          }
        );
        console.log(`✅ AnonCreds offer created: ${JSON.stringify(offer).substring(0, 100)}...`);
        return offer;
      } catch (error: unknown) {
        // If the record is not found, it means the server hasn't been provisioned with this Cred Def ID
        // We should not crash the request, but log a warning
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorName = error instanceof Error && 'name' in error ? String(error.name) : '';
        if (errorName === 'RecordNotFoundError' || errorMessage?.includes('No record found') || errorMessage?.includes('not found')) {
          console.warn(`⚠️ PoU Credential Offer skipped: Credential Definition ${this.credentialDefinitionId} not found in wallet.`);
          console.warn('   Run "pnpm generate-cred-def" to provision a new one and update your .env');
          console.warn(`   Error details: ${errorMessage}`);
          return undefined;
        }
        console.error(`❌ Error creating AnonCreds offer: ${errorMessage}`);
        if (error instanceof Error) {
          console.error(`   Stack: ${error.stack}`);
        }
        throw error;
      }
    } else {
      console.warn('⚠️ AnonCreds issuer service not available on agent');
      return undefined;
    } 
    
    // Fallback: try legacy legacy API or check if it's just not typed
    // But based on the error "is not a function", it's definitely not on the module instance
    
    throw new Error("AnonCreds module does not support createCredentialOffer directly. Check Credo version compatibility.");
  }
}

