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
    console.log(`[StudioClient] getHeaders called with customerId: ${customerId || 'undefined'}`);
    console.log(`[StudioClient] Using customerId: ${customerIdToUse || 'EMPTY (will cause 401 if Studio requires auth)'}`);
    console.log(`[StudioClient] Config customerId: ${this.config.customerId || 'NOT SET'}`);
    
    // Get Bearer token first (to determine if we should send customer-id)
    let accessToken: string | undefined;
    if (this.config.accessToken) {
      accessToken = this.config.accessToken;
    } else if (this.config.getAccessToken) {
      accessToken = await this.config.getAccessToken();
    }
    
    const headers: StudioHeaders = {
      json: {
        'Content-Type': 'application/json',
      },
      form: {
        'Content-Type': 'application/x-www-form-urlencoded',
      }
    };
    
    // WORKAROUND: Studio staging image has a bug where it passes customer-id value (UUID) 
    // as the token to M2MCredsTokenUserInfoFetcher instead of the Bearer token.
    // Only include customer-id header if we don't have a Bearer token (to avoid the bug).
    if (!accessToken && customerIdToUse) {
      headers.json['customer-id'] = customerIdToUse;
      headers.form['customer-id'] = customerIdToUse;
      console.log(`[StudioClient] Including customer-id header (no Bearer token): ${customerIdToUse}`);
    } else if (accessToken) {
      // Don't send customer-id when using Bearer token due to Studio auth guard bug
      console.log(`[StudioClient] Using Bearer token auth (not sending customer-id to avoid Studio bug)`);
    }

    if (accessToken) {
      headers.json['Authorization'] = `Bearer ${accessToken}`;
      headers.form['Authorization'] = `Bearer ${accessToken}`;
    }

    // Add API key if configured - Studio expects it in Authorization header
    // Only use API key if we don't have an access token (API key is fallback)
    if (this.config.apiKey && !accessToken) {
      // Studio's APITokenUserInfoFetcher expects Bearer token format
      headers.json['Authorization'] = `Bearer ${this.config.apiKey}`;
      headers.form['Authorization'] = `Bearer ${this.config.apiKey}`;
      // Also keep x-api-key for backward compatibility
      headers.json['x-api-key'] = this.config.apiKey;
      headers.form['x-api-key'] = this.config.apiKey;
    }

    return headers;
  }

  /**
   * Helper method to handle API errors consistently
   * Detects HTML error pages (e.g., from ngrok) and provides better error messages
   */
  private handleApiError(response: Response, text: string, context: string): never {
    const contentType = response.headers.get('content-type') || '';
    
    // Check if response is HTML (e.g., ngrok error page)
    const isHtml = contentType.includes('text/html') || text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html');
    
    if (isHtml) {
      // Extract error message from HTML if possible (e.g., ngrok errors)
      let errorMessage = `Service unavailable (${response.status})`;
      
      // Try to extract ngrok error message
      const ngrokErrorMatch = text.match(/data-payload="([^"]+)"/);
      if (ngrokErrorMatch) {
        try {
          const payload = JSON.parse(Buffer.from(ngrokErrorMatch[1], 'base64').toString());
          errorMessage = payload.message || payload.title || errorMessage;
        } catch {
          // Ignore parsing errors
        }
      }
      
      // Check for common ngrok error patterns
      if (text.includes('ERR_NGROK_3004')) {
        errorMessage = 'The server returned an invalid or incomplete HTTP response. This may indicate the backend service is down or misconfigured.';
      } else if (text.includes('ngrok gateway error')) {
        const match = text.match(/ngrok gateway error\s+([^\n<]+)/i);
        if (match) {
          errorMessage = `ngrok gateway error: ${match[1].trim()}`;
        }
      }
      
      console.error(`[StudioClient] ❌ ${context} (${response.status}): Received HTML error page`);
      console.error(`[StudioClient] Error message: ${errorMessage}`);
      console.error(`[StudioClient] URL: ${response.url}`);
      
      throw new Error(`${context} (${response.status}): ${errorMessage}. The server returned an HTML error page, which suggests the backend service may be unavailable or misconfigured. Please check that the Studio API server is running and accessible.`);
    }
    
    // Try to parse as JSON for structured error messages
    let errorDetails = text;
    try {
      const errorJson = JSON.parse(text);
      errorDetails = errorJson.error || errorJson.message || errorJson.details || JSON.stringify(errorJson);
    } catch {
      // Keep original text if not JSON
    }
    
    console.error(`[StudioClient] ❌ ${context} (${response.status}): ${errorDetails}`);
    console.error(`[StudioClient] URL: ${response.url}`);
    throw new Error(`${context} (${response.status}): ${errorDetails}`);
  }

  async issueCredential(options: IssueCredentialOptions & { customerId?: string }): Promise<unknown> {
    const url = `${this.baseUrl}/credential/issue`;
    console.log(`[StudioClient] issueCredential called`);
    console.log(`[StudioClient] URL: ${url}`);
    console.log(`[StudioClient] issuerDid from options: ${options.issuerDid}`);
    console.log(`[StudioClient] issuerDid type: ${typeof options.issuerDid}`);
    console.log(`[StudioClient] issuerDid length: ${options.issuerDid?.length || 0}`);
    console.log(`[StudioClient] subjectDid: ${options.subjectDid}`);
    console.log(`[StudioClient] customerId from options: ${options.customerId || 'NOT PROVIDED'}`);
    console.log(`[StudioClient] customerId type: ${typeof options.customerId}`);
    
    const headers = await this.getHeaders(options.customerId);
    console.log(`[StudioClient] Headers customer-id: ${headers.json['customer-id'] || 'NOT SET'}`);
    console.log(`[StudioClient] Headers keys: ${Object.keys(headers.json).join(', ')}`);
    
    const payload = {
      issuerDid: options.issuerDid,
      subjectDid: options.subjectDid,
      attributes: options.attributes,
      '@context': options.context || ['https://www.w3.org/2018/credentials/v1'],
      type: options.types || ['VerifiableCredential']
    };
    
    console.log(`[StudioClient] Payload issuerDid: ${payload.issuerDid}`);
    console.log(`[StudioClient] Payload keys: ${Object.keys(payload).join(', ')}`);
    console.log(`[StudioClient] Sending request to Studio API...`);

    const response = await fetch(url, {
      method: 'POST',
      headers: headers.json,
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(`[StudioClient] Request payload was: ${JSON.stringify(payload, null, 2)}`);
      this.handleApiError(response, text, 'Studio API error');
    }

    const result = await response.json();
    console.log(`[StudioClient] ✅ Studio API call successful`);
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
        console.error(`[StudioClient] Request payload was: ${JSON.stringify(payload, null, 2)}`);
        this.handleApiError(response, text, 'Studio API anchor error');
      }

      // Studio returns { resource: LinkedResourceMetadataResolutionResult } structure
      const result = await response.json() as { resource: Record<string, unknown> };
      
      // Map Studio resource response to AnchorProofResult
      // The resource object contains metadata from DID resolution
      if (!result.resource) {
        throw new Error(`Invalid anchor response: missing resource. Got: ${JSON.stringify(result)}`);
      }

      // Extract resource metadata
      // Studio returns LinkedResourceMetadataResolutionResult which has resourceId, resourceURI, etc.
      const resource = result.resource;
      
      // The resource URI is the full DLR ID (e.g., did:cheqd:testnet:collectionId/resourceId)
      const dlrId = (resource.resourceURI || resource.resourceId) as string | undefined;
      if (!dlrId || typeof dlrId !== 'string') {
        throw new Error(`Invalid anchor response: missing resourceURI or resourceId. Got: ${JSON.stringify(result)}`);
      }

      // Transaction hash is not included in the resource metadata from DID resolution
      // It would be in the blockchain transaction, but Studio doesn't return it in the response
      // We'll use the resource creation timestamp as an identifier, or mark as pending
      // The DLR ID is sufficient for verification purposes
      const txHash = ((resource.created || resource.resourceVersionTime) as string | undefined) || 'pending';
      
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
      this.handleApiError(response, text, 'Studio API resource creation error');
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
      this.handleApiError(response, text, 'Studio API resource search error');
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

  /**
   * Create a StatusList2021 credential status list
   */
  async createStatusList(
    did: string,
    statusListName: string,
    statusPurpose: 'revocation' | 'suspension',
    options?: {
      length?: number;
      encoding?: 'base64' | 'base64url' | 'hex';
      alsoKnownAs?: Array<{ description: string; uri: string }>;
      version?: string;
      customerId?: string;
    }
  ): Promise<{
    resourceId: string;
    resourceMetadata: unknown;
    statusList: unknown;
  }> {
    const url = `${this.baseUrl}/credential-status/create/unencrypted?statusPurpose=${statusPurpose}`;
    const headers = await this.getHeaders(options?.customerId);

    const payload: Record<string, unknown> = {
      did,
      statusListName,
      statusPurpose,
    };

    if (options?.length) {
      payload.length = options.length;
    }
    if (options?.encoding) {
      payload.encoding = options.encoding;
    }
    if (options?.alsoKnownAs) {
      payload.alsoKnownAs = options.alsoKnownAs;
    }
    if (options?.version) {
      payload.statusListVersion = options.version;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: headers.json,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text();
      this.handleApiError(response, text, 'Studio API status list creation error');
    }

    return await response.json();
  }

  /**
   * Update a StatusList2021 credential status list
   */
  async updateStatusList(
    did: string,
    statusListName: string,
    statusAction: 'revoke' | 'suspend' | 'reinstate',
    indices: number | number[],
    options?: {
      version?: string;
      customerId?: string;
    }
  ): Promise<{
    updated: boolean;
    revoked?: number[];
    suspended?: number[];
    unsuspended?: number[];
    resource: unknown;
    resourceMetadata: unknown;
  }> {
    const url = `${this.baseUrl}/credential-status/update/unencrypted?statusAction=${statusAction}`;
    const headers = await this.getHeaders(options?.customerId);

    const payload: Record<string, unknown> = {
      did,
      statusListName,
      indices: Array.isArray(indices) ? indices : [indices],
    };

    if (options?.version) {
      payload.statusListVersion = options.version;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: headers.json,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text();
      this.handleApiError(response, text, 'Studio API status list update error');
    }

    return await response.json();
  }

  /**
   * Issue an accreditation credential
   */
  async issueAccreditation(
    issuerDid: string,
    subjectDid: string,
    schemas: Array<{ url: string; types: string | string[] }>,
    options?: {
      accreditationType?: 'authorise' | 'accredit' | 'attest';
      accreditationName?: string;
      parentAccreditation?: string;
      rootAuthorisation?: string;
      trustFramework?: string;
      trustFrameworkId?: string;
      customerId?: string;
    }
  ): Promise<{
    didUrls: string[];
    accreditation: unknown;
  }> {
    const accreditationType = options?.accreditationType || 'accredit';
    const url = `${this.baseUrl}/trust-registry/accreditation/issue?accreditationType=${accreditationType}`;
    const headers = await this.getHeaders(options?.customerId);

    const payload: Record<string, unknown> = {
      issuerDid,
      subjectDid,
      schemas,
      accreditationName: options?.accreditationName || `accreditation-${subjectDid.split(':').pop()?.substring(0, 8)}`,
    };

    if (options?.parentAccreditation) {
      payload.parentAccreditation = options.parentAccreditation;
    }
    if (options?.rootAuthorisation) {
      payload.rootAuthorisation = options.rootAuthorisation;
    }
    if (options?.trustFramework) {
      payload.trustFramework = options.trustFramework;
    }
    if (options?.trustFrameworkId) {
      payload.trustFrameworkId = options.trustFrameworkId;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: headers.json,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text();
      this.handleApiError(response, text, 'Studio API accreditation issue error');
    }

    return await response.json();
  }
}

// Core DLR functionality exports
// Note: CheqdStudioClient is already exported above as a class export
export * from './resolver.js';
export * from './statusList.js';
export * from './slugRegistry.js';
export * from './pageBundle.js';

// Snapshot verification system
export * from './snapshot.js';
export * from './proofSuites.js';
export * from './verification.js';
export * from './snapshotValidator.js';

// API exports
export * from './api/dlrHelpers.js';
// Note: mutator.ts and cheqdClient.ts are kept for backward compatibility but not exported
// The main CheqdStudioClient from index.ts uses fetch instead of axios

// OCA (Overlays Capture Architecture) exports
export * from './oca/index.js';
