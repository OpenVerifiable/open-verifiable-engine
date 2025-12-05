/**
 * Snowflake ID Generation Utility
 * 
 * Generates unique, time-ordered IDs using the Snowflake algorithm.
 * Based on OriginVault implementation for consistency.
 */

import FlakeId from 'flake-idgen';
import crypto from 'crypto';

/**
 * Derive worker ID from DID for deterministic snowflake generation
 */
function deriveWorkerIdFromDid(did: string): number {
  // Extract a numeric value from the DID
  const didUUID = did.split(':').pop() || '';

  // Create a deterministic hash of the DID UUID
  const didHash = crypto.createHash('sha256').update(didUUID).digest('hex');
  
  // Use first 12 characters of the hash (48 bits) for entropy
  // while staying within safe integer limits
  const hashPrefix = didHash.substring(0, 12);
  const workerId = parseInt(hashPrefix, 16) % 4096;
  return workerId;
}

/**
 * Generate a Snowflake ID
 * 
 * @param did - Optional DID to use for deterministic worker ID generation.
 *              If not provided, uses SNOWFLAKE_DID environment variable.
 * @returns Snowflake ID as a string
 * 
 * @throws Error if SNOWFLAKE_DID is not set and no DID is provided
 */
export function generateSnowflakeId(did?: string): string {
  const snowflakeDID = process.env.SNOWFLAKE_DID;
  const effectiveDid = did || snowflakeDID;
  
  if (!effectiveDid) {
    throw new Error('SNOWFLAKE_DID environment variable is required but not set, or provide a DID parameter');
  }

  const workerId = parseInt(
    process.env.SNOWFLAKE_WORKER_ID || String(deriveWorkerIdFromDid(effectiveDid)),
    10
  );
  const datacenterId = parseInt(process.env.SNOWFLAKE_DATACENTER_ID || '1', 10);
  const epoch = parseInt(process.env.SNOWFLAKE_EPOCH || '1735689600000', 10);

  const flakeIdGen = new FlakeId({
    epoch,
    datacenter: datacenterId,
    worker: workerId,
  });

  const id = flakeIdGen.next();
  return BigInt('0x' + id.toString('hex')).toString();
}

