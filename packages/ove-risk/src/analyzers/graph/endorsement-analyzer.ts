import { RiskFlag } from '@ove/schemas';

/**
 * Endorsement credential (VEC) result
 */
export interface EndorsementResult {
  hasEndorsement: boolean;
  endorserDid?: string;
  endorserTier?: 'Tier1' | 'Tier2' | 'Tier3';
  endorsementDate?: string;
  verified: boolean;
}

/**
 * Endorsement Analyzer
 * Story 4.5: Endorsement Verification
 * 
 * Checks if the uploader has valid endorsements (VECs) from trusted issuers.
 * Queries Cheqd/Veramo for EndorsementCredential.
 */
export class EndorsementAnalyzer {
  /**
   * Query Veramo agent for EndorsementCredentials
   * This is a stub that should be integrated with actual Veramo agent
   */
  private async queryEndorsements(
    subjectDid: string,
    veramoAgent?: unknown  // VeramoAgent type - injected from server-cloud
  ): Promise<EndorsementResult[]> {
    if (!veramoAgent) {
      // In analyzer context, we can't query directly
      // This should be called from server-cloud with Veramo agent
      return [];
    }

    try {
      // Query for EndorsementCredential type
      // Using Veramo's DataStoreORM to query credentials
      // Type assertion needed because veramoAgent is unknown
      const agent = veramoAgent as { dataStoreORMGetVerifiableCredentials?: (query: unknown) => Promise<unknown[]> };
      if (!agent.dataStoreORMGetVerifiableCredentials) {
        return [];
      }
      const credentials = await agent.dataStoreORMGetVerifiableCredentials({
        where: [
          {
            column: 'subject',
            value: [subjectDid]
          },
          {
            column: 'type',
            value: ['EndorsementCredential']
          }
        ]
      });

      return credentials.map((cred: unknown) => {
        const credential = cred as { 
          credentialSubject?: unknown; 
          issuer?: { id?: string } | string;
          issuanceDate?: string;
        };
        const issuer = credential.issuer;
        if (!issuer) {
          return {
            hasEndorsement: false,
            verified: false
          };
        }
        
        const issuerId = typeof issuer === 'string' ? issuer : issuer.id || '';
        // Determine tier based on issuer (Tier 1 TAOs are configured)
        const tier = this.determineEndorserTier(issuerId);
        
        return {
          hasEndorsement: true,
          endorserDid: issuerId,
          endorserTier: tier,
          endorsementDate: credential.issuanceDate,
          verified: true  // Credential is already verified if returned from Veramo
        };
      });
    } catch (error) {
      console.error('Error querying endorsements:', error);
      return [];
    }
  }

  /**
   * Determine endorser tier based on DID
   * Tier 1 TAOs are configured in policy
   */
  private determineEndorserTier(endorserDid: string): 'Tier1' | 'Tier2' | 'Tier3' {
    // TODO: Load from TrustPolicyEngine configuration
    // For now, hardcode some known Tier 1 TAOs
    const tier1TAOs = new Set<string>([
      // Add known Tier 1 TAO DIDs here
    ]);

    if (tier1TAOs.has(endorserDid)) {
      return 'Tier1';
    }

    // Default to Tier 2 if not configured
    return 'Tier2';
  }

  /**
   * Analyze endorsements and generate flags/trust boost
   */
  async analyze(
    subjectDid: string,
    veramoAgent?: unknown
  ): Promise<{ flags: RiskFlag[]; trustBoost: number }> {
    const flags: RiskFlag[] = [];
    let trustBoost = 0;

    const endorsements = await this.queryEndorsements(subjectDid, veramoAgent);

    if (endorsements.length === 0) {
      flags.push({
        flagId: 'no_endorsements',
        severity: 'info',
        category: 'identity',
        scope: 'public',
        details: 'No endorsement credentials found for this entity',
        metadata: {
          subjectDid: subjectDid,
          credentialCount: 0,
          queried: true
        }
      });
      return { flags, trustBoost };
    }

    // Check for Tier 1 endorsements (highest trust)
    const tier1Endorsements = endorsements.filter(e => e.endorserTier === 'Tier1');
    if (tier1Endorsements.length > 0) {
      trustBoost += 15; // Tier 1 TAO endorsement boost
      flags.push({
        flagId: 'tier1_endorsement',
        severity: 'pass',
        category: 'identity',
        scope: 'public',
        details: `Endorsed by Tier 1 TAO: ${tier1Endorsements[0].endorserDid}`,
        metadata: {
          endorserDid: tier1Endorsements[0].endorserDid,
          tier: 'Tier1',
          credentialId: tier1Endorsements[0].endorsementDate || 'unknown'
        }
      });
    } else {
      // Tier 2/3 endorsements
      trustBoost += 5;
      flags.push({
        flagId: 'endorsement_verified',
        severity: 'info',
        category: 'identity',
        scope: 'public',
        details: `Endorsed by ${endorsements[0].endorserDid}`,
        metadata: {
          endorserDid: endorsements[0].endorserDid,
          tier: endorsements[0].endorserTier || 'Tier2',
          credentialId: endorsements[0].endorsementDate || 'unknown'
        }
      });
    }

    return { flags, trustBoost };
  }
}

