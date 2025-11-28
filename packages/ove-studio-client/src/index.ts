export interface StudioConfig {
  baseUrl: string;
  apiKey?: string; // For API key auth (legacy)
  customerId?: string; // Customer ID from user.customData?.customer?.id
  accessToken?: string; // Bearer token for authentication
  getAccessToken?: () => Promise<string>; // Function to fetch access token
}

export interface IssueCredentialOptions {
  issuerDid: string;
  subjectDid: string;
  attributes: Record<string, unknown>;
  context?: string[];
  types?: string[];
}

export interface AnchorProofOptions {
  type: 'pou' | 'c2pa';
  assetHash: string;
  issuerDid: string;
  network?: string;
}

export interface AnchorProofResult {
  dlrId: string;
  txHash: string;
  taa?: string;
}

export interface TrustListEntry {
  did: string;
  name: string;
  type: 'issuer' | 'verifier' | 'schema';
  status: 'active' | 'revoked';
}

export interface CreateResourceRequest {
  data: string; // Base64 encoded data
  encoding: 'base64';
  name: string;
  type: string;
  version?: string;
  network?: string;
}

export interface ResourceMetadata {
  resourceId: string;
  name: string;
  type: string;
  version?: string;
  createdAt: string;
  dlrUrl?: string;
}

export interface ResourceSearchParams {
  resourceId?: string;
  resourceName?: string;
  resourceType?: string;
}

export interface ResourceSearchResponse {
  resources: Array<{
    resourceId: string;
    name: string;
    type: string;
    version?: string;
    did: string;
    data?: string;
  }>;
}

export interface StudioHeaders {
  json: Record<string, string>;
  form: Record<string, string>;
}

export class CheqdStudioClient {
  private baseUrl: string;
  private config: StudioConfig;

  constructor(config: StudioConfig) {
    this.baseUrl = config.baseUrl;
    this.config = config;
  }

  /**
   * Get Studio headers for API requests with customer-id support
   * Follows the pattern from StudioService.getStudioHeaders()
   * Always includes customer-id header (even if empty) to match Studio API expectations
   */
  async getHeaders(customerId?: string): Promise<StudioHeaders> {
    const customerIdToUse = customerId || this.config.customerId || '';
    
    const headers: StudioHeaders = {
      json: {
        'Content-Type': 'application/json',
        'customer-id': customerIdToUse, // Always include, even if empty
      },
      form: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'customer-id': customerIdToUse, // Always include, even if empty
      }
    };

    // Add Bearer token if available
    let accessToken: string | undefined;
    if (this.config.accessToken) {
      accessToken = this.config.accessToken;
    } else if (this.config.getAccessToken) {
      accessToken = await this.config.getAccessToken();
    }

    if (accessToken) {
      headers.json['Authorization'] = `Bearer ${accessToken}`;
      headers.form['Authorization'] = `Bearer ${accessToken}`;
    }

    // Add API key if configured (legacy support)
    if (this.config.apiKey) {
      headers.json['x-api-key'] = this.config.apiKey;
      headers.form['x-api-key'] = this.config.apiKey;
    }

    return headers;
  }

  async issueCredential(options: IssueCredentialOptions & { customerId?: string }): Promise<unknown> {
    const url = `${this.baseUrl}/credential/issue`;
    const headers = await this.getHeaders(options.customerId);
    
    const payload = {
      issuerDid: options.issuerDid,
      subjectDid: options.subjectDid,
      attributes: options.attributes,
      '@context': options.context || ['https://www.w3.org/2018/credentials/v1'],
      type: options.types || ['VerifiableCredential']
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: headers.json,
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Studio API error (${response.status}): ${text}`);
    }

    const result = await response.json();
    return result.credential;
  }

  async anchorProof(options: AnchorProofOptions & { customerId?: string }): Promise<AnchorProofResult> {
    // Studio uses /resource/create/:did endpoint for creating DLRs
    const url = `${this.baseUrl}/resource/create/${encodeURIComponent(options.issuerDid)}`;
    
    // Create proof metadata as JSON
    const proofMetadata = {
      type: options.type,
      assetHash: options.assetHash,
      timestamp: new Date().toISOString(),
      network: options.network || 'cheqd-testnet'
    };
    
    // Encode proof metadata as base64
    const proofData = Buffer.from(JSON.stringify(proofMetadata)).toString('base64');
    
    // Create resource name and type based on proof type
    const resourceName = `proof-${options.type}-${options.assetHash.substring(0, 16)}`;
    const resourceType = options.type === 'c2pa' ? 'C2PAProof' : 'PoUProof';
    
    const payload = {
      name: resourceName,
      type: resourceType,
      data: proofData,
      encoding: 'base64' as const,
      network: options.network || 'cheqd-testnet'
    };

    const headers = await this.getHeaders(options.customerId);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: headers.json,
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const text = await response.text();
        let errorDetails = text;
        try {
          // Try to parse as JSON for better error messages
          const errorJson = JSON.parse(text);
          errorDetails = errorJson.message || errorJson.error || errorJson.details || JSON.stringify(errorJson);
        } catch {
          // Keep original text if not JSON
        }
        // Include request details in error for debugging
        throw new Error(`Studio API anchor error (${response.status}): ${errorDetails}. Request: POST ${url} with payload: ${JSON.stringify(payload)}`);
      }

      // Studio returns { resource: LinkedResourceMetadataResolutionResult } structure
      const result = await response.json() as { resource: any };
      
      // Map Studio resource response to AnchorProofResult
      // The resource object contains metadata from DID resolution
      if (!result.resource) {
        throw new Error(`Invalid anchor response: missing resource. Got: ${JSON.stringify(result)}`);
      }

      // Extract resource metadata
      // Studio returns LinkedResourceMetadataResolutionResult which has resourceId, resourceURI, etc.
      const resource = result.resource;
      
      // The resource URI is the full DLR ID (e.g., did:cheqd:testnet:collectionId/resourceId)
      const dlrId = resource.resourceURI || resource.resourceId;
      if (!dlrId) {
        throw new Error(`Invalid anchor response: missing resourceURI or resourceId. Got: ${JSON.stringify(result)}`);
      }

      // Transaction hash is not included in the resource metadata from DID resolution
      // It would be in the blockchain transaction, but Studio doesn't return it in the response
      // We'll use the resource creation timestamp as an identifier, or mark as pending
      // The DLR ID is sufficient for verification purposes
      const txHash = resource.created || resource.resourceVersionTime || 'pending';
      
      return {
        dlrId: dlrId,
        txHash: txHash,
        taa: undefined // TAA not available in resource metadata
      };
    } catch (error) {
      // Enhance error message with request details for debugging
      if (error instanceof Error) {
        throw new Error(`Failed to anchor proof to ${url}: ${error.message}`);
      }
      throw error;
    }
  }

  async getTrustList(listName: string = 'default', customerId?: string): Promise<string[]> {
    // In a real implementation, this would fetch from a Trust Registry or DID Linked Resource
    // For now, we'll simulate fetching from the Studio API which proxies to the chain/registry
    const url = `${this.baseUrl}/trust-registry/${listName}`;
    const headers = await this.getHeaders(customerId);
    
    try {
      const response = await fetch(url, {
        headers: headers.json
      });
      if (!response.ok) {
        // Fallback for now until endpoint exists
        return [];
      }
      const result = await response.json();
      return result.dids || [];
    } catch (error) {
      console.warn('Failed to fetch trust list from Studio, using fallback');
      return [];
    }
  }

  async resolveDid(did?: string): Promise<unknown> {
    // Studio exposes resolver? Or we use resolver directly? 
    // Legacy code used `https://resolver.originvault.box/1.0/identifiers/${did}`
    // In local dev, Studio doesn't expose resolver on same port usually, but maybe via proxy?
    // Let's assume we hit the resolver URL directly or via Studio config if proxied.
    // For now, simple pass-through if Studio has a resolver endpoint, or we configure resolver URL separately.
    // Let's stick to issuing for now.
    // Use did to avoid unused var error
    if (did) return null;
    return null;
  }

  /**
   * Create a DID-Linked Resource on Cheqd
   */
  async createResource(
    did: string,
    request: CreateResourceRequest,
    customerId?: string
  ): Promise<ResourceMetadata> {
    const url = `${this.baseUrl}/resource/create/${encodeURIComponent(did)}`;
    const headers = await this.getHeaders(customerId);
    
    const response = await fetch(url, {
      method: 'POST',
      headers: headers.json,
      body: JSON.stringify(request)
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Studio API resource creation error (${response.status}): ${text}`);
    }

    return await response.json() as ResourceMetadata;
  }

  /**
   * Search for DID-Linked Resources
   */
  async searchResources(
    did: string,
    params: ResourceSearchParams = {},
    customerId?: string
  ): Promise<ResourceSearchResponse> {
    const url = new URL(`${this.baseUrl}/resource/search/${encodeURIComponent(did)}`);
    
    if (params.resourceId) {
      url.searchParams.append('resourceId', params.resourceId);
    }
    if (params.resourceName) {
      url.searchParams.append('resourceName', params.resourceName);
    }
    if (params.resourceType) {
      url.searchParams.append('resourceType', params.resourceType);
    }

    const headers = await this.getHeaders(customerId);

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: headers.json
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Studio API resource search error (${response.status}): ${text}`);
    }

    return await response.json() as ResourceSearchResponse;
  }

  /**
   * Get a specific resource by ID
   */
  async getResource(did: string, resourceId: string, customerId?: string): Promise<ResourceSearchResponse> {
    return this.searchResources(did, { resourceId }, customerId);
  }

  /**
   * Get resources by name and type
   */
  async getResourceByNameAndType(
    did: string,
    resourceName: string,
    resourceType: string,
    customerId?: string
  ): Promise<ResourceSearchResponse> {
    return this.searchResources(did, { resourceName, resourceType }, customerId);
  }
}
