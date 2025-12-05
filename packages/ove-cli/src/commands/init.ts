// Re-export base init from open-verifiable-id-cli
export { runInit as runInitBase, validateInitConfig, type InitOptions, type InitResult } from 'open-verifiable-id-cli/dist/src/commands/init.js';

import type { OVEConfig } from '../config.js';
import { setupPythonDependencies } from './python-setup.js';
import { runInitBase, type InitOptions, type InitResult } from 'open-verifiable-id-cli/dist/src/commands/init.js';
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

/**
 * Engine-specific init that wraps base init and adds engine features
 */
export async function runInit(
  config: OVEConfig,
  engineRoot: string,
  options: InitOptions = {}
): Promise<InitResult> {
  // First run the base init from id-cli
  const baseResult = await runInitBase(config, engineRoot, options);
  
  if (!baseResult.success) {
    return baseResult;
  }
  
  try {
    // Step: Sync shared environment variables across services
    if (!options.skipPrompts) {
      console.log('');
      console.log(chalk.bold('🔄 Syncing shared environment variables...'));
      
      try {
        // Load existing shared variables from all services
        const sharedValues = loadSharedVariables(engineRoot);
        
        // Read auto-generated Logto variables from shared volume
        const logtoVars = await readLogtoGeneratedVars(engineRoot);
        
        // Map Logto variables to canonical names
        for (const [key, value] of logtoVars.entries()) {
          const sharedVar = SHARED_VARIABLES.find(v => 
            Object.values(v.services).includes(key) || v.canonical === key
          );
          if (sharedVar) {
            sharedValues.set(sharedVar.canonical, value);
          } else {
            // Direct mapping if key matches canonical name
            sharedValues.set(key, value);
          }
        }
        
        // Query Logto API for role IDs if we have M2M credentials
        const logtoEndpoint = sharedValues.get('LOGTO_ENDPOINT') || process.env.LOGTO_ENDPOINT || 'http://localhost:3001';
        const m2mAppId = logtoVars.get('LOGTO_M2M_APP_ID');
        const m2mAppSecret = logtoVars.get('LOGTO_M2M_APP_SECRET');
        
        if (m2mAppId && m2mAppSecret) {
          try {
            const roleIds = await queryLogtoRoleIds(logtoEndpoint, m2mAppId, m2mAppSecret);
            for (const [key, value] of roleIds.entries()) {
              sharedValues.set(key, value);
            }
          } catch (error) {
            console.warn(chalk.yellow(`⚠️  Could not query Logto roles: ${error instanceof Error ? error.message : 'Unknown error'}`));
          }
        }
        
        // Generate cookie secret if missing
        if (!sharedValues.get('COOKIE_SECRET')) {
          const cookieSecret = generateCookieSecret(32);
          sharedValues.set('COOKIE_SECRET', cookieSecret);
        }
        
        // Derive ngrok URLs from domain configuration
        const derivedUrls = deriveNgrokUrls(sharedValues);
        for (const [key, value] of derivedUrls.entries()) {
          sharedValues.set(key, value);
        }
        
        // Merge with user-provided values from config
        if (config.stripeSecretKey) {
          sharedValues.set('STRIPE_SECRET_KEY', config.stripeSecretKey);
        }
        if (config.stripeWebhookSecret) {
          sharedValues.set('STRIPE_WEBHOOK_SECRET', config.stripeWebhookSecret);
        }
        if (config.ngrokAuthtoken) {
          sharedValues.set('NGROK_AUTHTOKEN', config.ngrokAuthtoken);
        }
        if (config.ngrokDomain) {
          sharedValues.set('NGROK_DOMAIN', config.ngrokDomain);
        }
        
        // Prompt for any missing required variables
        const envVars: Record<string, string> = {};
        for (const [key, value] of sharedValues.entries()) {
          envVars[key] = value;
        }
        const updatedValues = await promptForMissingVariables(sharedValues, envVars);
        
        // Sync across all service .env files
        const syncResult = await syncSharedVariables(engineRoot, updatedValues, { verbose: true });
        
        if (syncResult.updated.length > 0) {
          console.log(chalk.green(`✓ Updated .env files: ${syncResult.updated.join(', ')}`));
        }
        
        if (syncResult.errors.length > 0) {
          console.log(chalk.yellow('⚠️  Some services failed to update:'));
          for (const error of syncResult.errors) {
            console.log(chalk.yellow(`   ${error.service}: ${error.error}`));
          }
        }
        
        if (derivedUrls.size > 0) {
          console.log(chalk.gray(`   Derived ${derivedUrls.size} URL(s) from ngrok domain configuration`));
        }
      } catch (syncError: any) {
        console.warn(chalk.yellow(`⚠️  Environment sync failed: ${syncError.message}`));
        // Don't fail init if sync fails
      }
    }

    // Seed system registries after database is initialized
    // Note: This requires a CheqdStudioClient, not a Pool. The old implementation had a bug.
    // TODO: Properly set up CheqdStudioClient for system registry seeding
    // For now, this is skipped until Cheqd integration is properly configured
    /*
    const studioClient = ...; // Need to create CheqdStudioClient
    const engineDid = process.env.OVE_ENGINE_DID || 'did:web:localhost:ove-engine';
    try {
      await seedSystemRegistries(studioClient, engineDid);
    } catch (seedError) {
      console.warn('⚠️  Failed to seed system registries:', seedError);
      // Don't fail init if seeding fails (registries can be created manually)
    }
    */

    // Setup Python dependencies for PDF signing
    try {
      await setupPythonDependencies(engineRoot, options);
    } catch (pythonError: any) {
      console.warn('⚠️  Python setup failed or was cancelled:', pythonError.message || pythonError);
      // Don't fail init if Python setup fails - PDF signing is optional
    }
    
    return baseResult;
  } catch (error: any) {
    return {
      success: false,
      config: baseResult.config,
      error: error.message || 'Unknown error during engine-specific initialization'
    };
  }
}
