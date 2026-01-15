/**
 * DID Resolution Service
 * Resolves DIDs to get DID documents and extract service endpoints
 */

export interface DIDDocument {
  '@context'?: string | string[];
  id: string;
  service?: ServiceEndpoint[];
  verificationMethod?: unknown[];
  [key: string]: unknown;
}

export interface ServiceEndpoint {
  id: string;
  type: string;
  serviceEndpoint: string | string[];
  [key: string]: unknown;
}

export interface DIDResolutionResult {
  didDocument: DIDDocument | null;
  error?: string;
}

export interface DIDResolutionConfig {
  resolverUrl?: string; // Default DID resolver URL (e.g., https://resolver.originvault.box/1.0/identifiers/)
}

/**
 * DID Resolution Service
 * Resolves DIDs using universal resolver or method-specific resolvers
 */
export class DIDResolutionService {
  private resolverUrl: string;

  constructor(config: DIDResolutionConfig = {}) {
    // Default to universal resolver pattern
    // Can be overridden with environment variable or config
    this.resolverUrl =
      config.resolverUrl ||
      process.env.OVE_DID_RESOLVER_URL ||
      'https://resolver.originvault.box/1.0/identifiers/';
  }

  /**
   * Resolve a DID to get its DID document
   */
  async resolveDID(did: string): Promise<DIDResolutionResult> {
    if (!did || !did.startsWith('did:')) {
      return {
        didDocument: null,
        error: `Invalid DID format: ${did}`,
      };
    }

    try {
      // Use universal resolver pattern
      const resolverEndpoint = `${this.resolverUrl}${encodeURIComponent(did)}`;
      const response = await fetch(resolverEndpoint, {
        headers: {
          Accept: 'application/did+ld+json,application/did+json',
        },
      });

      if (!response.ok) {
        return {
          didDocument: null,
          error: `DID resolution failed: ${response.status} ${response.statusText}`,
        };
      }

      const body = await response.json() as Record<string, unknown>;
      const didDocument = (body.didDocument || body) as { id?: string };

      // Validate that the resolved document has the correct ID
      if (didDocument.id !== did) {
        return {
          didDocument: null,
          error: `DID document ID mismatch: expected ${did}, got ${didDocument.id || 'undefined'}`,
        };
      }

      return {
        didDocument: didDocument as DIDDocument,
      };
    } catch (error) {
      return {
        didDocument: null,
        error: `Failed to resolve DID: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Extract service endpoints from a DID document
   */
  extractServiceEndpoints(didDocument: DIDDocument | null): ServiceEndpoint[] {
    if (!didDocument || !didDocument.service) {
      return [];
    }

    // Handle both array and single service endpoint
    if (Array.isArray(didDocument.service)) {
      return didDocument.service as ServiceEndpoint[];
    }

    return [didDocument.service] as ServiceEndpoint[];
  }

  /**
   * Extract storage service endpoints (for content retrieval)
   * Looks for service endpoints with type 'LinkedResource' or 'Storage'
   */
  extractStorageServiceEndpoints(didDocument: DIDDocument | null): ServiceEndpoint[] {
    const allEndpoints = this.extractServiceEndpoints(didDocument);
    return allEndpoints.filter(
      (endpoint) =>
        endpoint.type === 'LinkedResource' ||
        endpoint.type === 'Storage' ||
        endpoint.type === 'ContentStorage' ||
        endpoint.type?.toString().toLowerCase().includes('storage')
    );
  }

  /**
   * Construct content retrieval URL from DID and resource ID
   * Uses service endpoints to build the URL
   */
  async constructContentUrl(did: string, resourceId: string): Promise<string | null> {
    const resolution = await this.resolveDID(did);
    if (!resolution.didDocument) {
      return null;
    }

    const storageEndpoints = this.extractStorageServiceEndpoints(resolution.didDocument);

    if (storageEndpoints.length === 0) {
      return null;
    }

    // Use the first storage endpoint
    const endpoint = storageEndpoints[0];
    const serviceUrl = Array.isArray(endpoint.serviceEndpoint)
      ? endpoint.serviceEndpoint[0]
      : endpoint.serviceEndpoint;

    if (typeof serviceUrl !== 'string') {
      return null;
    }

    // Construct URL: serviceEndpoint/resourceId
    // Remove trailing slash if present
    const baseUrl = serviceUrl.replace(/\/$/, '');
    return `${baseUrl}/${resourceId}`;
  }

  /**
   * Resolve multiple DIDs in parallel
   */
  async resolveDIDs(dids: string[]): Promise<Map<string, DIDResolutionResult>> {
    const results = new Map<string, DIDResolutionResult>();

    const resolutionPromises = dids.map(async (did) => {
      const result = await this.resolveDID(did);
      return { did, result };
    });

    const resolutionResults = await Promise.all(resolutionPromises);

    for (const { did, result } of resolutionResults) {
      results.set(did, result);
    }

    return results;
  }
}




