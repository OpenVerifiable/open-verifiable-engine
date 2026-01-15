/**
 * Vault Synchronization Utilities
 *
 * Syncs environment variables from HashiCorp Vault to local .env files
 * and keeps critical Bluesky OAuth configuration consistent and valid.
 */

import { execSync } from 'child_process';
import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import { validateBlueskyConfig } from './bluesky-validation.js';

export interface VaultSyncOptions {
  verbose?: boolean;
  dryRun?: boolean;
}

export interface VaultVariable {
  vaultPath: string; // Path in Vault (e.g., 'kv/ove/config/public/OVE_S3_ACCESS_KEY')
  envKey: string; // Key in .env file (e.g., 'OVE_S3_ACCESS_KEY')
  secret?: boolean; // Whether to mask the value in logs
}

/**
 * Variables to sync from Vault to .env
 */
export const VAULT_VARIABLES: VaultVariable[] = [
  {
    vaultPath: 'kv/ove/config/public/OVE_S3_ACCESS_KEY',
    envKey: 'OVE_S3_ACCESS_KEY',
    secret: false,
  },
  {
    vaultPath: 'kv/ove/config/OVE_S3_SECRET_KEY',
    envKey: 'OVE_S3_SECRET_KEY',
    secret: true,
  },
  {
    vaultPath: 'kv/ove/config/public/OVE_S3_ENDPOINT',
    envKey: 'OVE_S3_ENDPOINT',
    secret: false,
  },
  // Bluesky OAuth configuration
  {
    vaultPath: 'kv/ove/config/public/BLUESKY_CLIENT_METADATA_URI',
    envKey: 'BLUESKY_CLIENT_METADATA_URI',
    secret: false,
  },
  {
    vaultPath: 'kv/ove/config/public/BLUESKY_CLIENT_ID',
    envKey: 'BLUESKY_CLIENT_ID',
    secret: false,
  },
  {
    vaultPath: 'kv/ove/config/public/BLUESKY_JWKS_URI',
    envKey: 'BLUESKY_JWKS_URI',
    secret: false,
  },
  {
    vaultPath: 'kv/ove/config/public/BLUESKY_SCOPE',
    envKey: 'BLUESKY_SCOPE',
    secret: false,
  },
  {
    vaultPath: 'kv/ove/config/BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD',
    envKey: 'BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD',
    secret: false,
  },
];

const BLUESKY_KEYS = new Set<string>([
  'BLUESKY_CLIENT_METADATA_URI',
  'BLUESKY_CLIENT_ID',
  'BLUESKY_JWKS_URI',
  'BLUESKY_SCOPE',
  'BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD',
]);

/**
 * Check if Vault is accessible
 */
export function isVaultAccessible(engineRoot: string): boolean {
  try {
    execSync(
      'docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault status',
      { cwd: engineRoot, stdio: 'pipe' }
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Get a value from Vault
 */
export function getVaultValue(
  vaultPath: string,
  engineRoot: string
): string | null {
  try {
    const result = execSync(
      `docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get -field=value ${vaultPath}`,
      { cwd: engineRoot, encoding: 'utf-8', stdio: 'pipe' }
    );
    return result.trim();
  } catch {
    return null;
  }
}

/**
 * Set a value in Vault (kv v2) under the standard "value" field.
 */
export function setVaultValue(
  vaultPath: string,
  value: string,
  engineRoot: string
): void {
  // Escape double quotes to keep shell command safe-ish
  const escaped = value.replace(/"/g, '\\"');
  execSync(
    `docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv put ${vaultPath} value="${escaped}"`,
    { cwd: engineRoot, stdio: 'pipe' }
  );
}

/**
 * Update or add a line in .env file
 */
function updateEnvFile(envPath: string, key: string, value: string): void {
  let content = '';

  if (fs.existsSync(envPath)) {
    content = fs.readFileSync(envPath, 'utf-8');
  }

  const lines = content.split('\n');
  const keyPattern = new RegExp(`^${key}=`);
  let found = false;

  for (let i = 0; i < lines.length; i++) {
    if (keyPattern.test(lines[i])) {
      lines[i] = `${key}=${value}`;
      found = true;
      break;
    }
  }

  if (!found) {
    lines.push(`${key}=${value}`);
  }

  fs.writeFileSync(envPath, lines.join('\n'));
}

/**
 * Sync only Bluesky-related configuration back to Vault.
 * Used when ove init has corrected config in sharedValues and we want
 * Vault to reflect those authoritative values.
 */
export async function syncBlueskyConfigToVault(
  engineRoot: string,
  sharedValues: Map<string, string>
): Promise<void> {
  const blueskyKeys = [
    'BLUESKY_CLIENT_ID',
    'BLUESKY_CLIENT_METADATA_URI',
    'BLUESKY_JWKS_URI',
    'BLUESKY_SCOPE',
    'BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD',
  ];

  for (const key of blueskyKeys) {
    const value = sharedValues.get(key);
    if (!value) continue;

    const vaultPath = `kv/ove/config/public/${key}`;
    setVaultValue(vaultPath, value, engineRoot);
  }
}

/**
 * Sync Vault variables to .env file.
 *
 * For Bluesky keys, this will:
 *  - read the existing values from Vault
 *  - run validateBlueskyConfig against them
 *  - write corrected values back to both Vault and .env
 *
 * This ensures that stale /client-id or missing jwks_uri issues are
 * automatically repaired the next time sync runs.
 */
export async function syncVaultVariables(
  engineRoot: string,
  options: VaultSyncOptions = {}
): Promise<{ success: boolean; updated: string[]; errors: string[] }> {
  const updated: string[] = [];
  const errors: string[] = [];

  if (!isVaultAccessible(engineRoot)) {
    if (options.verbose) {
      console.log(
        chalk.yellow('   ⚠️  Vault is not accessible, skipping Vault sync')
      );
    }
    return { success: true, updated, errors }; // Not an error, just skip
  }

  if (options.verbose) {
    console.log(chalk.gray('   Reading Garage credentials from Vault...'));
  }

  const envPath = path.join(engineRoot, '.env');
  const blueskyValues = new Map<string, string>();

  // First pass: read values from Vault
  for (const variable of VAULT_VARIABLES) {
    try {
      const value = getVaultValue(variable.vaultPath, engineRoot);

      if (value) {
        if (BLUESKY_KEYS.has(variable.envKey)) {
          // Defer Bluesky handling until after validation
          blueskyValues.set(variable.envKey, value);
        } else {
          if (!options.dryRun) {
            updateEnvFile(envPath, variable.envKey, value);
          }

          updated.push(variable.envKey);

          if (options.verbose) {
            const displayValue = variable.secret ? '***' : value;
            console.log(
              chalk.gray(`   ✓ ${variable.envKey} = ${displayValue}`)
            );
          }
        }
      } else if (options.verbose) {
        console.log(
          chalk.yellow(`   ⚠️  ${variable.envKey} not found in Vault`)
        );
      }
    } catch (error) {
      const errorMsg = `Failed to sync ${variable.envKey}: ${error}`;
      errors.push(errorMsg);
      if (options.verbose) {
        console.log(chalk.red(`   ✗ ${errorMsg}`));
      }
    }
  }

  // Second pass: validate and correct Bluesky values if we have any
  if (blueskyValues.size > 0) {
    const baseUrlCandidate =
      blueskyValues.get('BLUESKY_CLIENT_METADATA_URI') ??
      blueskyValues.get('BLUESKY_CLIENT_ID') ??
      process.env.OVE_PUBLIC_ENDPOINT ??
      'http://localhost:3000';

    let publicEndpoint = baseUrlCandidate;
    try {
      publicEndpoint = new URL(baseUrlCandidate).origin;
    } catch {
      // fall back to whatever we had, validateBlueskyConfig will still be conservative
    }

    const validation = validateBlueskyConfig(blueskyValues, publicEndpoint);

    // Apply corrections into the local map
    for (const [key, correctedValue] of validation.corrections.entries()) {
      blueskyValues.set(key, correctedValue);
    }

    // Now write all Bluesky keys back to Vault and .env using the final values
    for (const variable of VAULT_VARIABLES) {
      if (!BLUESKY_KEYS.has(variable.envKey)) continue;

      const finalValue = blueskyValues.get(variable.envKey);
      if (!finalValue) continue;

      try {
        if (!options.dryRun) {
          updateEnvFile(envPath, variable.envKey, finalValue);
          setVaultValue(variable.vaultPath, finalValue, engineRoot);
        }

        updated.push(variable.envKey);

        if (options.verbose) {
          const displayValue = variable.secret ? '***' : finalValue;
          const correctedMarker = validation.corrections.has(variable.envKey)
            ? ' (corrected)'
            : '';
          console.log(
            chalk.gray(
              `   ✓ ${variable.envKey} = ${displayValue}${correctedMarker}`
            )
          );
        }
      } catch (error) {
        const errorMsg = `Failed to sync ${variable.envKey}: ${error}`;
        errors.push(errorMsg);
        if (options.verbose) {
          console.log(chalk.red(`   ✗ ${errorMsg}`));
        }
      }
    }
  }

  // Special fix for OVE_S3_ENDPOINT to ensure it uses localhost for internal operations
  if (!options.dryRun && updated.includes('OVE_S3_ENDPOINT')) {
    try {
      updateEnvFile(envPath, 'OVE_S3_ENDPOINT', 'http://localhost:3900');
      if (options.verbose) {
        console.log(
          chalk.gray('   ✓ OVE_S3_ENDPOINT fixed to use localhost:3900')
        );
      }
    } catch (error) {
      errors.push(`Failed to fix OVE_S3_ENDPOINT: ${error}`);
    }
  }

  return {
    success: errors.length === 0,
    updated,
    errors,
  };
}


