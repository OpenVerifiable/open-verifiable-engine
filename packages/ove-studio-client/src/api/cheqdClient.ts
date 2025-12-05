/**
 * Generated Cheqd Studio API Client
 * Generated from: OriginVault's Cheqd Studio API for cheqd network v2.0.0
 * Generated on: 2025-09-10T20:48:22.372Z
 */

import { customInstance } from './mutator.js';

// Types based on the swagger spec
export interface CreateResourceRequest {
  name: string;
  type: string;
  data: string;
  encoding?: 'base64' | 'hex';
  network?: 'mainnet' | 'testnet';
  version?: string;
  versionTime?: string;
  checksum?: string;
  resourceMetadata?: any;
}

export interface ResourceMetadata {
  resourceId: string;
  resourceName: string;
  resourceType: string;
  resourceVersion?: string;
  resourceVersionTime?: string;
  checksum: string;
  created: string;
  updated: string;
  network: string;
  did: string;
}

export interface CreateBulkResourceRequest {
  resources: Array<{
    name: string;
    type: string;
    data: string;
    encoding?: 'base64' | 'hex';
    version?: string;
    versionTime?: string;
    checksum?: string;
    resourceMetadata?: any;
  }>;
  network?: 'mainnet' | 'testnet';
}

export interface CreateBulkResourceResponse {
  resources: ResourceMetadata[];
  errors?: Array<{
    index: number;
    error: string;
  }>;
}

export interface ResourceSearchParams {
  resourceId?: string;
  resourceName?: string;
  resourceType?: string;
  resourceVersion?: string;
  resourceVersionTime?: string;
  checksum?: string;
  resourceMetadata?: boolean;
}

export interface ResourceSearchResponse {
  resources: Array<{
    resourceId: string;
    resourceName: string;
    resourceType: string;
    resourceVersion?: string;
    resourceVersionTime?: string;
    checksum: string;
    created: string;
    updated: string;
    network: string;
    did: string;
    data?: string;
  }>;
}

// Generated API Client (deprecated - use CheqdStudioClient from index.ts instead)
// This is kept for backward compatibility only
export class GeneratedCheqdStudioClient {
  private baseURL: string;
  private apiKey: string;

  constructor(baseURL?: string, apiKey?: string) {
    this.baseURL = baseURL || process.env.CHEQD_STUDIO_API_URL || 'https://api.cheqd.io';
    this.apiKey = apiKey || process.env.CHEQD_STUDIO_API_KEY || '';
  }

  /**
   * Create a DID-Linked Resource
   * Generated from: POST /resource/create/{did}
   */
  async createResource(
    did: string,
    request: CreateResourceRequest
  ): Promise<ResourceMetadata> {
    return customInstance<ResourceMetadata>({
      method: 'POST',
      url: `/resource/create/${encodeURIComponent(did)}`,
      headers: {
        'x-api-key': this.apiKey,
      },
      data: request,
    });
  }

  /**
   * Search for DID-Linked Resources
   * Generated from: GET /resource/search/{did}
   */
  async searchResources(
    did: string,
    params: ResourceSearchParams = {}
  ): Promise<ResourceSearchResponse> {
    return customInstance<ResourceSearchResponse>({
      method: 'GET',
      url: `/resource/search/${encodeURIComponent(did)}`,
      headers: {
        'x-api-key': this.apiKey,
      },
      params,
    });
  }

  /**
   * Create multiple DID-Linked Resources in bulk
   * Generated from: POST /resource/create/bulk/{did}
   */
  async createBulkResources(
    did: string,
    request: CreateBulkResourceRequest
  ): Promise<CreateBulkResourceResponse> {
    return customInstance<CreateBulkResourceResponse>({
      method: 'POST',
      url: `/resource/create/bulk/${encodeURIComponent(did)}`,
      headers: {
        'x-api-key': this.apiKey,
      },
      data: request,
    });
  }

  /**
   * Get a specific resource by ID
   */
  async getResource(did: string, resourceId: string): Promise<ResourceSearchResponse> {
    return this.searchResources(did, { resourceId });
  }

  /**
   * Get resources by name and type
   */
  async getResourceByNameAndType(
    did: string,
    resourceName: string,
    resourceType: string
  ): Promise<ResourceSearchResponse> {
    return this.searchResources(did, { resourceName, resourceType });
  }
}

// Default export (deprecated)
export default GeneratedCheqdStudioClient;

// Convenience functions for backward compatibility
export async function createResource(
  did: string,
  request: CreateResourceRequest,
  apiKey?: string,
  baseURL?: string
): Promise<ResourceMetadata> {
  const client = new GeneratedCheqdStudioClient(baseURL, apiKey);
  return client.createResource(did, request);
}

export async function searchResources(
  did: string,
  params: ResourceSearchParams = {},
  apiKey?: string,
  baseURL?: string
): Promise<ResourceSearchResponse> {
  const client = new GeneratedCheqdStudioClient(baseURL, apiKey);
  return client.searchResources(did, params);
}

export async function createBulkResources(
  did: string,
  request: CreateBulkResourceRequest,
  apiKey?: string,
  baseURL?: string
): Promise<CreateBulkResourceResponse> {
  const client = new GeneratedCheqdStudioClient(baseURL, apiKey);
  return client.createBulkResources(did, request);
}

// Generated from swagger spec endpoints:
// - /resource/create/{did}
// - /resource/search/{did}
// - /resource/create/bulk/{did}
