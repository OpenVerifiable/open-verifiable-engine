import type { CheqdStudioClient } from '@ove/studio-client';

export interface DLRVerificationResult {
  exists: boolean;
  metadata?: {
    resourceId: string;
    name?: string;
    type?: string;
    version?: string;
    createdAt?: string;
    data?: string;
  };
  error?: string;
}

export interface DLRVerificationConfig {
  studioClient: CheqdStudioClient;
  customerId?: string;
}

/**
 * DLR Verification Service
 * Verifies that DLRs exist on Cheqd and cross-references metadata with index
 */
export class DLRVerificationService {
  private studioClient: CheqdStudioClient;
  private customerId?: string;

  constructor(config: DLRVerificationConfig) {
    this.studioClient = config.studioClient;
    this.customerId = config.customerId;
  }

  /**
   * Parse DLR ID to extract DID and resource ID
   * DLR ID format: did:cheqd:network:collectionId/resourceId
   */
  private parseDLRId(dlrId: string): { did: string; resourceId: string } | null {
    // DLR ID can be in format: did:cheqd:network:collectionId/resourceId
    // or just the resource ID if it's already extracted
    if (dlrId.startsWith('did:cheqd:')) {
      const parts = dlrId.split('/');
      if (parts.length < 2) {
        return null;
      }
      const did = parts[0];
      const resourceId = parts.slice(1).join('/');
      return { did, resourceId };
    }
    
    // If it's not a full DLR ID, assume it's just a resource ID
    // In this case, we'd need the DID separately - return null to indicate we need more info
    return null;
  }

  /**
   * Verify a single DLR exists on Cheqd
   */
  async verifyDLR(dlrId: string): Promise<DLRVerificationResult> {
    try {
      const parsed = this.parseDLRId(dlrId);
      if (!parsed) {
        return {
          exists: false,
          error: `Invalid DLR ID format: ${dlrId}. Expected format: did:cheqd:network:collectionId/resourceId`,
        };
      }

      const { did, resourceId } = parsed;

      // Search for the resource on Cheqd
      const searchResult = await this.studioClient.getResource(did, resourceId, this.customerId);

      if (searchResult.resources && searchResult.resources.length > 0) {
        const resource = searchResult.resources[0];
        return {
          exists: true,
          metadata: {
            resourceId: resource.resourceId,
            name: resource.name,
            type: resource.type,
            version: resource.version,
            data: resource.data,
          },
        };
      }

      return {
        exists: false,
        error: `Resource not found: ${resourceId} on DID ${did}`,
      };
    } catch (error) {
      return {
        exists: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Verify multiple DLRs in batch
   * Returns a Map of DLR ID to verification result
   */
  async verifyDLRBatch(dlrIds: string[]): Promise<Map<string, DLRVerificationResult>> {
    const results = new Map<string, DLRVerificationResult>();

    // Verify all DLRs in parallel
    const verificationPromises = dlrIds.map(async (dlrId) => {
      const result = await this.verifyDLR(dlrId);
      return { dlrId, result };
    });

    const verificationResults = await Promise.all(verificationPromises);

    for (const { dlrId, result } of verificationResults) {
      results.set(dlrId, result);
    }

    return results;
  }

  /**
   * Verify DLR and cross-reference with index metadata
   * Checks that the DLR metadata matches what's stored in the index
   */
  async verifyDLRWithIndex(
    dlrId: string,
    indexMetadata: {
      content_hash?: string;
      entity_id?: string;
      storage_uri?: string;
    }
  ): Promise<DLRVerificationResult & { matches: boolean }> {
    const verification = await this.verifyDLR(dlrId);

    if (!verification.exists || !verification.metadata?.data) {
      return {
        ...verification,
        matches: false,
      };
    }

    // Parse DLR data to compare with index metadata
    try {
      const dlrData = JSON.parse(Buffer.from(verification.metadata.data, 'base64').toString('utf-8'));

      // Check if key fields match
      const matches =
        (!indexMetadata.content_hash || dlrData.content_hash === indexMetadata.content_hash) &&
        (!indexMetadata.entity_id || dlrData.entity_id === indexMetadata.entity_id) &&
        (!indexMetadata.storage_uri || dlrData.storage_uri === indexMetadata.storage_uri);

      return {
        ...verification,
        matches,
      };
    } catch (error) {
      return {
        ...verification,
        matches: false,
        error: `Failed to parse DLR data: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
}




