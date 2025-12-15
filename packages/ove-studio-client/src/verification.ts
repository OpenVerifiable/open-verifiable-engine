/**
 * Hash and SRI verification utilities per REG-0001
 * Renderer Security & Trust Model
 */

import { sha256 } from './proofSuites.js';
import { Snapshot, SnapshotResourceEntry } from './snapshot.js';
import { ResourceResolver } from './resolver.js';

export interface VerificationResult {
  success: boolean;
  error?: string;
  details?: Record<string, unknown>;
}

/**
 * Verify SRI (Subresource Integrity) hash
 */
export async function verifySri(url: string, expectedIntegrity: string): Promise<boolean> {
  try {
    // Fetch the resource
    const response = await fetch(url);
    if (!response.ok) {
      return false;
    }

    const data = await response.arrayBuffer();
    
    // Parse SRI format: "sha256-<base64hash>"
    const parts = expectedIntegrity.split('-');
    if (parts.length !== 2 || parts[0] !== 'sha256') {
      return false;
    }

    const expectedHash = parts[1];
    
    // Calculate SHA-256 hash
    const actualHash = await sha256(data);
    
    // Convert to base64 for comparison
    const actualHashBase64 = btoa(
      actualHash.match(/.{2}/g)!
        .map(byte => String.fromCharCode(parseInt(byte, 16)))
        .join('')
    );

    return actualHashBase64 === expectedHash;
  } catch (error) {
    return false;
  }
}

/**
 * Verify content hash against expected value
 */
export async function verifyContentHash(
  data: ArrayBuffer | string,
  expectedHash: string
): Promise<boolean> {
  try {
    let buffer: ArrayBuffer;
    
    if (typeof data === 'string') {
      // Convert string to UTF-8 bytes
      const encoder = new TextEncoder();
      buffer = encoder.encode(data).buffer;
    } else {
      buffer = data;
    }

    const actualHash = await sha256(buffer);
    return actualHash === expectedHash.toLowerCase();
  } catch (error) {
    return false;
  }
}

/**
 * Verify resource integrity using hash or SRI
 */
export async function verifyResourceIntegrity(
  resource: SnapshotResourceEntry,
  data: ArrayBuffer | string,
  url?: string
): Promise<VerificationResult> {
  const errors: string[] = [];

  // Verify hash if present
  if (resource.hash) {
    const hashValid = await verifyContentHash(data, resource.hash);
    if (!hashValid) {
      errors.push(`Hash mismatch for resource ${resource.id}`);
    }
  }

  // Verify SRI if present and URL is available
  if (resource.sri && url) {
    const sriValid = await verifySri(url, resource.sri);
    if (!sriValid) {
      errors.push(`SRI mismatch for resource ${resource.id}`);
    }
  }

  // At least one integrity check must be present
  if (!resource.hash && !resource.sri) {
    errors.push(`Resource ${resource.id} must have either hash or sri`);
  }

  return {
    success: errors.length === 0,
    error: errors.length > 0 ? errors.join('; ') : undefined,
    details: {
      resourceId: resource.id,
      hasHash: !!resource.hash,
      hasSri: !!resource.sri,
      errors
    }
  };
}

/**
 * Verify all resource hashes in a snapshot
 */
export async function verifySnapshotHashes(
  snapshot: Snapshot,
  resolver: ResourceResolver
): Promise<VerificationResult[]> {
  const results: VerificationResult[] = [];

  for (const resource of snapshot.resources) {
    try {
      // Resolve the resource
      const resolved = await resolver.resolve(resource.ref);
      
      // Verify integrity
      const result = await verifyResourceIntegrity(
        resource,
        resolved.data as ArrayBuffer | string,
        resource.ref.startsWith('http') ? resource.ref : undefined
      );
      
      results.push(result);
    } catch (error) {
      results.push({
        success: false,
        error: `Failed to resolve resource ${resource.id}: ${error}`,
        details: {
          resourceId: resource.id,
          resourceRef: resource.ref,
          error: String(error)
        }
      });
    }
  }

  return results;
}

/**
 * Verify snapshot proof using a proof suite
 */
export async function verifySnapshotProof(
  snapshot: Snapshot,
  siteDid: string,
  proofSuite: import('./proofSuites.js').ProofSuite
): Promise<VerificationResult> {
  try {
    if (!snapshot.proof) {
      return {
        success: false,
        error: 'Snapshot has no proof',
        details: { snapshotId: snapshot.snapshotId }
      };
    }

    // Create a VP-like structure for verification
    const vp = {
      type: ['VerifiablePresentation'],
      verifiableCredential: [snapshot],
      proof: snapshot.proof
    };

    const isValid = await proofSuite.verifyVp(vp, siteDid);
    
    return {
      success: isValid,
      error: isValid ? undefined : 'Proof verification failed',
      details: {
        snapshotId: snapshot.snapshotId,
        siteDid,
        proofType: (snapshot.proof as Record<string, unknown>)?.type as string | undefined
      }
    };
  } catch (error) {
    return {
      success: false,
      error: `Proof verification error: ${error}`,
      details: {
        snapshotId: snapshot.snapshotId,
        siteDid,
        error: String(error)
      }
    };
  }
}

/**
 * Check status list entry
 */
export async function checkStatusListEntry(
  statusListRef: string | undefined,
  entryId: string,
  resolver: ResourceResolver
): Promise<'active' | 'revoked'> {
  if (!statusListRef) {
    return 'active'; // No status list means active
  }

  try {
    const resolved = await resolver.resolve(statusListRef);
    const statusList = resolved.data as Record<string, unknown>;

    // Basic status list validation
    const credentialSubject = statusList.credentialSubject as Record<string, unknown> | undefined;
    if (!statusList || !credentialSubject || typeof credentialSubject.encodedList !== 'string') {
      throw new Error('Invalid status list format');
    }

    // Decode the bit array
    const encodedList = credentialSubject.encodedList;
    const bits = new Uint8Array(
      atob(encodedList)
        .split('')
        .map(char => char.charCodeAt(0))
    );

    // Parse entry ID as index (this is a simplified approach)
    const index = parseInt(entryId, 10);
    if (isNaN(index)) {
      throw new Error(`Invalid entry ID: ${entryId}`);
    }

    // Check if bit is set (revoked) or not (active)
    const byteIndex = Math.floor(index / 8);
    const bitIndex = index % 8;
    
    if (byteIndex >= bits.length) {
      return 'active'; // Index out of range is considered active
    }

    const mask = 1 << (7 - bitIndex);
    const isRevoked = (bits[byteIndex] & mask) !== 0;
    
    return isRevoked ? 'revoked' : 'active';
  } catch (error) {
    // On error, assume active to avoid false positives
    console.warn(`Status list check failed for ${entryId}:`, error);
    return 'active';
  }
}
