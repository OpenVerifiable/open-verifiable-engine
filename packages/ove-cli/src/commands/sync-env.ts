/**
 * Sync Environment Variables Command
 * 
 * Synchronizes shared environment variables across all services
 */

import chalk from 'chalk';
import {
  loadSharedVariables,
  syncSharedVariables,
  promptForMissingVariables,
  readLogtoGeneratedVars,
  queryLogtoRoleIds,
  deriveNgrokUrls
} from '../utils/env-manager.js';
import { SHARED_VARIABLES } from '../config/service-env-mappings.js';
import { generateCookieSecret } from '../utils/crypto-transformers.js';

export interface SyncEnvOptions {
  dryRun?: boolean;
  verbose?: boolean;
  readLogto?: boolean;
  deriveUrls?: boolean;
}

export async function runSyncEnv(
  engineRoot: string,
  options: SyncEnvOptions = {}
): Promise<{ success: boolean; updated: string[]; errors: Array<{ service: string; error: string }> }> {
  try {
    console.log(chalk.bold('🔄 Syncing shared environment variables...'));
    console.log('');
    
    // Load existing shared variables from all services
    const sharedValues = loadSharedVariables(engineRoot);
    
    if (options.verbose) {
      console.log(chalk.gray(`   Loaded ${sharedValues.size} existing variable(s)`));
    }
    
    // Read auto-generated Logto variables from shared volume if requested
    if (options.readLogto !== false) {
      if (options.verbose) {
        console.log(chalk.gray('   Reading Logto-generated variables...'));
      }
      
      const logtoVars = await readLogtoGeneratedVars(engineRoot);
      
      // Map Logto variables to canonical names
      for (const [key, value] of logtoVars.entries()) {
        const sharedVar = SHARED_VARIABLES.find(v => 
          Object.values(v.services).includes(key) || v.canonical === key
        );
        if (sharedVar) {
          sharedValues.set(sharedVar.canonical, value);
          if (options.verbose) {
            console.log(chalk.gray(`   Found: ${sharedVar.canonical} = ${sharedVar.secret ? '***' : value}`));
          }
        } else {
          // Direct mapping if key matches canonical name
          sharedValues.set(key, value);
          if (options.verbose) {
            console.log(chalk.gray(`   Found: ${key} = ***`));
          }
        }
      }
      
      // Query Logto API for role IDs if we have M2M credentials
      const logtoEndpoint = sharedValues.get('LOGTO_ENDPOINT') || process.env.LOGTO_ENDPOINT || 'http://localhost:3001';
      const m2mAppId = logtoVars.get('LOGTO_M2M_APP_ID');
      const m2mAppSecret = logtoVars.get('LOGTO_M2M_APP_SECRET');
      
      if (m2mAppId && m2mAppSecret) {
        if (options.verbose) {
          console.log(chalk.gray('   Querying Logto API for role IDs...'));
        }
        
        try {
          const roleIds = await queryLogtoRoleIds(logtoEndpoint, m2mAppId, m2mAppSecret);
          for (const [key, value] of roleIds.entries()) {
            sharedValues.set(key, value);
            if (options.verbose) {
              console.log(chalk.gray(`   Found role: ${key} = ${value}`));
            }
          }
        } catch (error) {
          console.warn(chalk.yellow(`⚠️  Could not query Logto roles: ${error instanceof Error ? error.message : 'Unknown error'}`));
        }
      }
    }
    
    // Generate cookie secret if missing
    if (!sharedValues.get('COOKIE_SECRET')) {
      if (options.verbose) {
        console.log(chalk.gray('   Generating cookie secret...'));
      }
      const cookieSecret = generateCookieSecret(32);
      sharedValues.set('COOKIE_SECRET', cookieSecret);
    }
    
    // Derive ngrok URLs from domain configuration if requested
    if (options.deriveUrls !== false) {
      if (options.verbose) {
        console.log(chalk.gray('   Deriving ngrok URLs from domain configuration...'));
      }
      
      const derivedUrls = deriveNgrokUrls(sharedValues);
      for (const [key, value] of derivedUrls.entries()) {
        sharedValues.set(key, value);
        if (options.verbose) {
          console.log(chalk.gray(`   Derived: ${key} = ${value}`));
        }
      }
      
      if (derivedUrls.size > 0 && !options.verbose) {
        console.log(chalk.gray(`   Derived ${derivedUrls.size} URL(s) from ngrok domain configuration`));
      }
    }
    
    // Prompt for any missing required variables (only if not dry-run)
    if (!options.dryRun) {
      const envVars: Record<string, string> = {};
      for (const [key, value] of sharedValues.entries()) {
        envVars[key] = value;
      }
      const updatedValues = await promptForMissingVariables(sharedValues, envVars);
      
      // Sync across all service .env files
      const syncResult = await syncSharedVariables(engineRoot, updatedValues, {
        dryRun: options.dryRun,
        verbose: options.verbose
      });
      
      if (syncResult.updated.length > 0) {
        console.log(chalk.green(`✓ Updated .env files: ${syncResult.updated.join(', ')}`));
      } else {
        console.log(chalk.gray('   No changes needed'));
      }
      
      if (syncResult.errors.length > 0) {
        console.log(chalk.yellow('⚠️  Some services failed to update:'));
        for (const error of syncResult.errors) {
          console.log(chalk.yellow(`   ${error.service}: ${error.error}`));
        }
      }
      
      return {
        success: syncResult.errors.length === 0,
        updated: syncResult.updated,
        errors: syncResult.errors
      };
    } else {
      // Dry-run mode: just show what would change
      console.log(chalk.yellow('🔍 Dry-run mode: No files will be modified'));
      console.log('');
      
      const syncResult = await syncSharedVariables(engineRoot, sharedValues, {
        dryRun: true,
        verbose: true
      });
      
      return {
        success: true,
        updated: syncResult.updated,
        errors: []
      };
    }
  } catch (error: any) {
    console.error(chalk.red(`❌ Sync failed: ${error.message}`));
    return {
      success: false,
      updated: [],
      errors: [{ service: 'unknown', error: error.message }]
    };
  }
}



