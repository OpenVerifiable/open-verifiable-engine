
import { PoUCredential } from '@ove/schemas';
import { Agent } from '@credo-ts/core';

export interface ISigner {
  sign(vc: PoUCredential): Promise<PoUCredential>;
}

export class AnonCredsSigner implements ISigner {
  constructor(
    private agent: Agent,
    private credentialDefinitionId: string
  ) {}

  async sign(vc: PoUCredential): Promise<PoUCredential> {
    // 1. Map VC fields to AnonCreds attributes
    const attributes = {
      assetSha256: vc.credentialSubject.assetSha256,
      mediaType: vc.credentialSubject.mediaType,
      size: String(vc.credentialSubject.size),
      timestamp: vc.credentialSubject.timestamp,
      trustPoints: String(vc.credentialSubject.trustPoints || 0),
      evidenceRef: vc.credentialSubject.evidenceRef || '',
      riskFlags: JSON.stringify(vc.credentialSubject.riskFlags || [])
    };

    // 2. Create credential offer
    // In a real flow, we would create an offer, send it to the holder, receive a request, and then issue.
    // For this discrete download flow, we are acting as both issuer and holder (or just issuing a "connectionless" credential if possible, 
    // but AnonCreds usually requires a connection or at least a full exchange).
    
    // HOWEVER, the user asked for a "downloadable proof of upload cred". 
    // AnonCreds credentials are essentially a signature on a set of attributes stored in a wallet.
    // They are not typically "downloadable" as a single file like a JWT or JSON-LD VC unless we wrap them.
    
    // If the goal is to let users "use anoncreds to discretely secure their upload data", 
    // they probably want the *credential* issued to their agent.
    
    // But if we just want a "downloadable" file, maybe we return a file that *contains* the necessary info 
    // to import into an agent, OR we stick to JSON-LD VCs for the "downloadable" part 
    // and use AnonCreds for the "discrete" part (using ZKP).
    
    // Let's assume for now we want to ISSUE an AnonCreds credential to a local wallet (our server agent acting as a holder for now? 
    // or just generating the object?).
    
    // Actually, standard AnonCreds flow is:
    // 1. Issuer creates Offer
    // 2. Holder creates Request (from Offer)
    // 3. Issuer creates Credential (from Request)
    // 4. Holder processes Credential
    
    // Since we don't have the user's agent connection here in the ingestion flow (it's just a file upload),
    // we can't issue *to them* directly via DIDComm in this HTTP request.
    // We could generate an "Offer" that they can scan/import.
    
    // BUT, the prompt says "issue a downloadable proof of upload cred... so users can use anoncreds".
    // This might mean returning the *Credential* (step 3) directly if we can simulate the Request? 
    // Or more likely, returning an *Offer* (step 1) that they can redeem.
    
    // Let's check if we can return a serialized credential that can be imported.
    // AnonCreds credentials depend on a Link Secret (Master Secret) held by the holder. 
    // So the Issuer CANNOT create the full credential without a Request from the Holder (which proves possession of the Link Secret).
    
    // THEREFORE: We cannot "issue" a completed AnonCreds credential without interaction.
    // We CAN return an **Offer** (or an Out-of-Band Invitation containing an Offer).
    
    // So, "signing" in this context for AnonCreds might mean "preparing an offer".
    // But `ISigner` expects to return a `PoUCredential` (which is JSON-LD).
    
    // Hybrid approach:
    // 1. We still issue the JSON-LD VC (signed by Local/Studio signer) as the "downloadable" receipt.
    // 2. WE ALSO generate an AnonCreds **Credential Offer** for the same data.
    // 3. We attach this Offer to the response.
    
    // So this `AnonCredsSigner` might not fit the `ISigner` interface directly if `ISigner` is strictly for JSON-LD.
    // We should probably keep `LocalSigner` for the JSON-LD VC, and ADD a step to generate the AnonCreds Offer.
    
    return vc; // Pass-through for now, logic should be in Engine
  }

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
    const offer = await this.agent.modules.anoncreds.createCredentialOffer({
      credentialDefinitionId: this.credentialDefinitionId,
      attributes,
    });

    return offer;
  }
}












