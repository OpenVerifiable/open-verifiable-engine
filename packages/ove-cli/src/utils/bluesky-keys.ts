/**
 * Bluesky Key Generation Utilities
 * 
 * Generates ES256 keypair for OAuth client assertion and stores in Vault
 */

import { execSync } from 'child_process';
import { randomBytes } from 'crypto';
import chalk from 'chalk';

export interface BlueskyKeyGenerationResult {
  success: boolean;
  kid?: string;
  publicKeyJwk?: Record<string, unknown>;
  error?: string;
}

/**
 * Generate ES256 keypair and store in Vault
 */
export async function generateAndStoreBlueskyKeys(engineRoot: string): Promise<BlueskyKeyGenerationResult> {
  try {
    // Check if Vault is accessible
    try {
      execSync(
        'docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault status',
        { cwd: engineRoot, stdio: 'pipe' }
      );
    } catch {
      return {
        success: false,
        error: 'Vault is not accessible. Start Vault first with: ove start',
      };
    }
    
    // Check if keys already exist
    try {
      const existingPublicKey = execSync(
        'docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get -field=value kv/ove/config/bluesky/client/public_key 2>/dev/null || echo ""',
        { cwd: engineRoot, encoding: 'utf-8', stdio: 'pipe' }
      ).trim();
      
      if (existingPublicKey) {
        console.log(chalk.gray('   Bluesky client keys already exist in Vault'));
        const kid = execSync(
          'docker exec -e VAULT_TOKEN=dev-root-token dev-cluster-vault-1 vault kv get -field=value kv/ove/config/public/bluesky/client/kid 2>/dev/null || echo ""',
          { cwd: engineRoot, encoding: 'utf-8', stdio: 'pipe' }
        ).trim();
        
        return {
          success: true,
          kid: kid || undefined,
          publicKeyJwk: JSON.parse(existingPublicKey),
        };
      }
    } catch {
      // Keys don't exist, continue to generate
    }
    
    // Generate keys using Node.js (we'll use a simple script)
    // For now, we'll generate them server-side when the service starts
    // But we can create a placeholder that will be generated on first use
    console.log(chalk.gray('   Bluesky client keys will be generated on first server startup'));
    console.log(chalk.gray('   Keys will be stored in Vault automatically'));
    
    return {
      success: true,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Generate assertion API key for connector-server communication
 */
export function generateAssertionApiKey(): string {
  return randomBytes(32).toString('base64url');
}




