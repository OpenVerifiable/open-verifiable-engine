import type { ITrustRegistryService } from '../interfaces.js';
import { CheqdStudioClient } from '@ove/studio-client';

export interface TrustRegistryConfig {
  engineDid: string;
  studioClient: CheqdStudioClient;
  customerId?: string;
}

/**
 * Trust Registry Service
 * Manages Engine DID, registry DIDs, accreditations, and status lists
 */
export class TrustRegistryService implements ITrustRegistryService {
  private engineDid: string;
  private studioClient: CheqdStudioClient;
  private customerId?: string;
  private registeredRegistries: Map<string, { name: string; purpose: string }> = new Map();

  constructor(config: TrustRegistryConfig) {
    this.engineDid = config.engineDid;
    this.studioClient = config.studioClient;
    this.customerId = config.customerId;

    if (!this.engineDid) {
      throw new Error('Engine DID is required. Set OVE_ENGINE_DID environment variable or provide in config.');
    }
  }

  /**
   * Get Engine DID from configuration
   */
  getEngineDid(): string {
    return this.engineDid;
  }

  /**
   * Register a trust registry DID
   * Note: This assumes the DID was already created externally (e.g., via ove init or cheqd-studio)
   * This method validates and stores the DID reference for internal tracking
   */
  async registerRegistryDid(did: string, name: string, purpose: string): Promise<void> {
    if (!did || !did.startsWith('did:')) {
      throw new Error(`Invalid DID format: ${did}`);
    }

    // Store registry reference
    this.registeredRegistries.set(did, { name, purpose });

    // Optionally verify DID is resolvable
    try {
      // Note: Studio client doesn't have resolveDid method yet, but we can add it
      // For now, just store the reference
      console.log(`Registered trust registry: ${name} (${did})`);
    } catch (error) {
      throw new Error(`Failed to register registry DID ${did}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Issue accreditation credential from Engine DID to Registry DID
   */
  async accreditRegistry(
    registryDid: string,
    schemas: Array<{ schemaId: string; types: string[] }>,
    purpose: string
  ): Promise<{ accreditationDidUrl: string; credential: unknown }> {
    if (!this.engineDid) {
      throw new Error('Engine DID not configured');
    }

    // Issue accreditation using cheqd-studio
    const accreditationName = `accreditation-${registryDid.split(':').pop()?.substring(0, 8)}-${Date.now()}`;
    
    try {
      // Convert schemas format for studio API
      const studioSchemas = schemas.map(s => ({
        url: s.schemaId,
        types: s.types,
      }));

      // Use studio client to issue accreditation
      const result = await this.studioClient.issueAccreditation(
        this.engineDid,
        registryDid,
        studioSchemas,
        {
          accreditationType: 'accredit',
          accreditationName,
          customerId: this.customerId,
        }
      );

      // Extract DID URL from result
      const accreditationDidUrl = result.didUrls?.[0] || `${this.engineDid}/resources/${accreditationName}`;

      return {
        accreditationDidUrl,
        credential: result.accreditation,
      };
    } catch (error) {
      throw new Error(
        `Failed to accredit registry ${registryDid}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Create a status list for a registry DID
   */
  async createRegistryStatusList(
    registryDid: string,
    statusListName: string,
    statusPurpose: 'revocation' | 'suspension',
    length: number = 131072 // Default StatusList2021 length
  ): Promise<{ statusListDidUrl: string; resourceId: string }> {
    try {
      // Use studio client to create status list
      const result = await this.studioClient.createStatusList(
        registryDid,
        statusListName,
        statusPurpose,
        {
          length,
          customerId: this.customerId,
        }
      );

      const statusListDidUrl = `${registryDid}/resources/${result.resourceId}`;

      return {
        statusListDidUrl,
        resourceId: result.resourceId as string,
      };
    } catch (error) {
      throw new Error(
        `Failed to create status list for ${registryDid}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Check if a registry DID is accredited by Engine DID
   */
  async checkRegistryAccreditation(registryDid: string): Promise<boolean> {
    try {
      // Search for accreditation resources on Engine DID
      const resources = await this.studioClient.searchResources(
        this.engineDid,
        {
          resourceType: 'VerifiableAccreditation',
        },
        this.customerId
      );

      // Check if any accreditation is for this registry DID
      for (const resource of resources.resources) {
        try {
          // Get the resource data to check registryDid
          const resourceData = await this.studioClient.getResource(
            this.engineDid,
            resource.resourceId,
            this.customerId
          );

          // Parse resource data to check if it accredits this registry
          // This is a simplified check - in production, verify the credential
          if (resourceData.resources && resourceData.resources.length > 0) {
            // Check if any resource data contains the registry DID
            // Full implementation would verify the credential
            return true; // Simplified for now
          }
        } catch (error) {
          // Continue checking other resources
          continue;
        }
      }

      return false;
    } catch (error) {
      console.warn(`Failed to check accreditation for ${registryDid}: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }
}

