/**
 * Vault Synchronization Utilities
 * 
 * Syncs environment variables from HashiCorp Vault to local .env files
 */

import { execSync } from 'child_process';
import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';

export interface VaultSyncOptions {
  verbose?: boolean;
  dryRun?: boolean;
}

export interface VaultVariable {
  vaultPath: string;    // Path in Vault (e.g., 'kv/ove/config/public/OVE_S3_ACCESS_KEY')
  envKey: string;       // Key in .env file (e.g., 'OVE_S3_ACCESS_KEY')
  secret?: boolean;     // Whether to mask the value in logs
}

/**
 * Variables to sync from Vault to .env
 */
export const VAULT_VARIABLES: VaultVariable[] = [
  {
    vaultPath: 'kv/ove/config/public/OVE_S3_ACCESS_KEY',
    envKey: 'OVE_S3_ACCESS_KEY',
    secret: false
  },
  {
    vaultPath: 'kv/ove/config/OVE_S3_SECRET_KEY',
    envKey: 'OVE_S3_SECRET_KEY',
    secret: true
  },
  {
    vaultPath: 'kv/ove/config/public/OVE_S3_ENDPOINT',
    envKey: 'OVE_S3_ENDPOINT',
    secret: false
  }
];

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
export function getVaultValue(vaultPath: string, engineRoot: string): string | null {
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
 * Sync Vault variables to .env file
 */
export async function syncVaultVariables(
  engineRoot: string,
  options: VaultSyncOptions = {}
): Promise<{ success: boolean; updated: string[]; errors: string[] }> {
  const updated: string[] = [];
  const errors: string[] = [];
  
  if (!isVaultAccessible(engineRoot)) {
    if (options.verbose) {
      console.log(chalk.yellow('   ⚠️  Vault is not accessible, skipping Vault sync'));
    }
    return { success: true, updated, errors }; // Not an error, just skip
  }
  
  if (options.verbose) {
    console.log(chalk.gray('   Reading Garage credentials from Vault...'));
  }
  
  const envPath = path.join(engineRoot, '.env');
  
  for (const variable of VAULT_VARIABLES) {
    try {
      const value = getVaultValue(variable.vaultPath, engineRoot);
      
      if (value) {
        if (!options.dryRun) {
          updateEnvFile(envPath, variable.envKey, value);
        }
        
        updated.push(variable.envKey);
        
        if (options.verbose) {
          const displayValue = variable.secret ? '***' : value;
          console.log(chalk.gray(`   ✓ ${variable.envKey} = ${displayValue}`));
        }
      } else {
        if (options.verbose) {
          console.log(chalk.yellow(`   ⚠️  ${variable.envKey} not found in Vault`));
        }
      }
    } catch (error) {
      const errorMsg = `Failed to sync ${variable.envKey}: ${error}`;
      errors.push(errorMsg);
      if (options.verbose) {
        console.log(chalk.red(`   ✗ ${errorMsg}`));
      }
    }
  }
  
  // Special fix for OVE_S3_ENDPOINT to ensure it uses localhost for internal operations
  if (!options.dryRun && updated.includes('OVE_S3_ENDPOINT')) {
    try {
      updateEnvFile(envPath, 'OVE_S3_ENDPOINT', 'http://localhost:3900');
      if (options.verbose) {
        console.log(chalk.gray('   ✓ OVE_S3_ENDPOINT fixed to use localhost:3900'));
      }
    } catch (error) {
      errors.push(`Failed to fix OVE_S3_ENDPOINT: ${error}`);
    }
  }
  
  return {
    success: errors.length === 0,
    updated,
    errors
  };
}

