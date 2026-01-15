import { randomBytes } from 'crypto';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';

/**
 * Generate a secure KMS encryption key
 * 
 * @returns 32-byte hex string
 */
export function generateKMSKey(): string {
  return randomBytes(32).toString('hex');
}

function getKeyPath(): string {
  return process.env.OVE_KMS_SECRET_FILE || resolve(process.cwd(), '.ove-kms-key');
}

/**
 * Resolve a stable KMS key for the local deployment.
 * 1. Respect OVE_KMS_SECRET_KEY if it is explicitly provided.
 * 2. Otherwise, reuse the key persisted on disk (default: .ove-kms-key).
 * 3. If no persisted key exists, generate one and save it for future runs.
 */
export function getPersistentKMSKey(): string {
  if (process.env.OVE_KMS_SECRET_KEY) {
    return process.env.OVE_KMS_SECRET_KEY;
  }

  const keyPath = getKeyPath();

  try {
    if (existsSync(keyPath)) {
      const storedKey = readFileSync(keyPath, 'utf-8').trim();
      if (/^[0-9a-fA-F]{64}$/.test(storedKey)) {
        return storedKey.toLowerCase();
      }
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`⚠️ [KMS] Could not read stored key at ${keyPath}:`, errorMessage);
  }

  const newKey = generateKMSKey();
  try {
    writeFileSync(keyPath, newKey, { mode: 0o600 });
    console.log(`🔐 [KMS] Generated new secret key at ${keyPath}`);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`⚠️ [KMS] Could not persist key to ${keyPath}:`, errorMessage);
  }

  return newKey;
}


