/**
 * Duplicate Detection API Client
 * Interfaces with the backend duplicate search endpoint
 */

export interface ContentRegistrationMatch {
  did: string;
  resourceId: string;
  assetHash: string;
  perceptualHashes?: {
    soft?: string;
    medium?: string;
    precise?: string;
  };
  evidenceType: 'hash.match' | 'phash.similarity';
  similarity: number; // 0-1
  dlrVerified?: boolean;
  dlrMetadata?: unknown;
  serviceEndpoints?: string[];
  contentUrl?: string;
  registeredAt: string; // ISO string
  isPubliclyAccessible: boolean;
  publicUrl?: string;
  storageUri?: string;
}

export interface DuplicateSearchRequest {
  assetHash?: string;
  perceptualHash?: string;
  threshold?: number;
  verifyDLR?: boolean;
  resolveDIDs?: boolean;
}

export interface DuplicateSearchResponse {
  matches: ContentRegistrationMatch[];
  count: number;
}

/**
 * Search for duplicate content registrations
 */
export async function searchDuplicates(
  request: DuplicateSearchRequest
): Promise<DuplicateSearchResponse> {
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
  
  const response = await fetch(`${baseUrl}/api/v1/duplicates/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `Failed to search duplicates: ${response.statusText}`);
  }

  return await response.json();
}




