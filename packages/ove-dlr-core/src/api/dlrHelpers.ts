/**
 * DLR (DID-Linked Resource) helper functions for cheqd Studio API
 * Per DEV-0003: Cheqd API Client & DLR Publish
 */

import { CheqdStudioClient } from './cheqdClient.js';
import { Snapshot } from '../snapshot.js';
import { sha256 } from '../proofSuites.js';

export interface DLRPublishOptions {
  apiKey: string;
  baseUrl?: string;
  network?: 'mainnet' | 'testnet';
}

export interface DLRPublishResult {
  success: boolean;
  resourceId?: string;
  resourceUrl?: string;
  error?: string;
}

export interface DLRVerifyResult {
  success: boolean;
  resource?: any;
  error?: string;
}

/**
 * Publish a resource to cheqd network via Studio API
 */
export async function publishResource(
  did: string,
  resourceName: string,
  resourceType: string,
  data: string | ArrayBuffer,
  options: DLRPublishOptions
): Promise<DLRPublishResult> {
  try {
    // Convert data to base64 if it's an ArrayBuffer
    let encodedData: string;
    let encoding: 'base64' | 'hex' = 'base64';
    
    if (data instanceof ArrayBuffer) {
      const bytes = new Uint8Array(data);
      encodedData = btoa(String.fromCharCode(...bytes));
    } else {
      encodedData = data;
    }

    const client = new CheqdStudioClient(options.baseUrl, options.apiKey);
    const response = await client.createResource(did, {
      name: resourceName,
      type: resourceType,
      data: encodedData,
      encoding,
      network: options.network || 'testnet',
    });

    return {
      success: true,
      resourceId: response.resourceId,
      resourceUrl: `did:cheqd:${options.network || 'testnet'}:${did}?resourceName=${resourceName}&resourceType=${resourceType}`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

/**
 * Verify a resource exists and matches expected content
 */
export async function verifyResource(
  did: string,
  resourceName: string,
  resourceType: string,
  expectedHash?: string,
  options?: Partial<DLRPublishOptions>
): Promise<DLRVerifyResult> {
  try {
    const client = new CheqdStudioClient(options?.baseUrl, options?.apiKey);
    const response = await client.searchResources(did, {
      resourceName,
      resourceType,
    });

    if (!response || !response.resources || response.resources.length === 0) {
      return {
        success: false,
        error: 'Resource not found',
      };
    }

    const resource = response.resources[0];
    
    // If expected hash is provided, verify content integrity
    if (expectedHash && resource.data) {
      const actualHash = await sha256(new TextEncoder().encode(resource.data).buffer);
      if (actualHash !== expectedHash.toLowerCase()) {
        return {
          success: false,
          error: 'Resource content hash mismatch',
        };
      }
    }

    return {
      success: true,
      resource,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

/**
 * Publish a snapshot as a DID-Linked Resource
 */
export async function publishSnapshot(
  snapshot: Snapshot,
  options: DLRPublishOptions
): Promise<DLRPublishResult> {
  const snapshotJson = JSON.stringify(snapshot, null, 2);
  const snapshotHash = await sha256(new TextEncoder().encode(snapshotJson).buffer);
  
  return publishResource(
    snapshot.siteDid,
    `snapshot-${snapshot.snapshotNumber}`,
    'Snapshot',
    snapshotJson,
    options
  );
}

/**
 * Verify a snapshot resource exists and is valid
 */
export async function verifySnapshotResource(
  siteDid: string,
  snapshotNumber: number,
  expectedHash?: string,
  options?: Partial<DLRPublishOptions>
): Promise<DLRVerifyResult> {
  return verifyResource(
    siteDid,
    `snapshot-${snapshotNumber}`,
    'Snapshot',
    expectedHash,
    options
  );
}

/**
 * Publish multiple resources in bulk
 */
export async function publishBulkResources(
  did: string,
  resources: Array<{
    name: string;
    type: string;
    data: string | ArrayBuffer;
  }>,
  options: DLRPublishOptions
): Promise<DLRPublishResult[]> {
  try {
    const bulkData = await Promise.all(
      resources.map(async (resource) => {
        let encodedData: string;
        let encoding: 'base64' | 'hex' = 'base64';
        
        if (resource.data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(resource.data);
          encodedData = btoa(String.fromCharCode(...bytes));
        } else {
          encodedData = resource.data;
        }

        return {
          name: resource.name,
          type: resource.type,
          data: encodedData,
          encoding,
        };
      })
    );

    const client = new CheqdStudioClient(options.baseUrl, options.apiKey);
    const response = await client.createBulkResources(did, {
      resources: bulkData,
      network: options.network || 'testnet',
    });

    return response.resources.map((resource, index) => ({
      success: true,
      resourceId: resource.resourceId,
      resourceUrl: `did:cheqd:${options.network || 'testnet'}:${did}?resourceName=${resources[index].name}&resourceType=${resources[index].type}`,
    }));
  } catch (error) {
    return resources.map(() => ({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    }));
  }
}
