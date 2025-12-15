import FlakeId from 'flake-idgen';
import crypto from 'crypto';

// Function to derive worker ID from DID
function deriveWorkerIdFromDid(did: string): number {
  // Extract a numeric value from the DID
  const didUUID = did.split(':').pop() || '';

  // Create a deterministic hash of the DID UUID
  const didHash = crypto.createHash('sha256').update(didUUID).digest('hex');
  
  // Use a more deterministic approach - take first 12 characters of the hash
  const hashPrefix = didHash.substring(0, 12);
  
  // Convert hex to number using a more direct method
  // This will use the first 12 hex characters (48 bits) which is enough for entropy
  // while staying within safe integer limits
  const workerId = parseInt(hashPrefix, 16) % 4096;
  return workerId;
}

// Generate a Snowflake ID
export function generateSnowflakeId(did?: string): string {
  const effectiveDid = did || process.env.SNOWFLAKE_DID;
  if (!effectiveDid) {
    throw new Error('SNOWFLAKE_DID environment variable is required');
  }

  const workerId = parseInt(process.env.SNOWFLAKE_WORKER_ID || String(deriveWorkerIdFromDid(effectiveDid)), 10);
  const datacenterId = parseInt(process.env.SNOWFLAKE_DATACENTER_ID || '1', 10);

  const flakeIdGen = new FlakeId({
    epoch: parseInt(process.env.SNOWFLAKE_EPOCH || '1735689600000', 10),
    datacenter: datacenterId,
    worker: workerId,
  });

  const id = flakeIdGen.next();
  return BigInt('0x' + id.toString('hex')).toString();
}

