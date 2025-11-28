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

const DEFAULT_KMS_KEY_PATH =
  process.env.OVE_KMS_SECRET_FILE || resolve(process.cwd(), '.ove-kms-key');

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

  try {
    if (existsSync(DEFAULT_KMS_KEY_PATH)) {
      const storedKey = readFileSync(DEFAULT_KMS_KEY_PATH, 'utf-8').trim();
      if (/^[0-9a-fA-F]{64}$/.test(storedKey)) {
        return storedKey.toLowerCase();
      }
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`⚠️ [KMS] Could not read stored key at ${DEFAULT_KMS_KEY_PATH}:`, errorMessage);
  }

  const newKey = generateKMSKey();
  try {
    writeFileSync(DEFAULT_KMS_KEY_PATH, newKey, { mode: 0o600 });
    console.log(`🔐 [KMS] Generated new secret key at ${DEFAULT_KMS_KEY_PATH}`);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`⚠️ [KMS] Could not persist key to ${DEFAULT_KMS_KEY_PATH}:`, errorMessage);
  }

  return newKey;
}


