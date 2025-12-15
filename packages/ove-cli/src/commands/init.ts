// Re-export base init from @openverifiable/open-verifiable-id-cli
export { runInit as runInitBase, validateInitConfig, type InitOptions, type InitResult } from '@openverifiable/open-verifiable-id-cli/dist/src/commands/init.js';

import type { OVEConfig } from '../config.js';
import { setupPythonDependencies } from './python-setup.js';
import { runInit as runInitBase, type InitOptions, type InitResult } from '@openverifiable/open-verifiable-id-cli/dist/src/commands/init.js';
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
import { syncVaultVariables } from '../utils/vault-sync.js';

/**
 * Engine-specific init that wraps base init and adds engine features
 */
export async function runInit(
  config: OVEConfig,
  engineRoot: string,
  options: InitOptions = {}
): Promise<InitResult> {
  // Engine-specific provisioning using ProvisioningOrchestrator
  // This runs FIRST before base init, because base init expects services to be provisioned
  // This is allowed here because ove-cli is the engine wrapper layer
  try {
    console.log(chalk.cyan('\n🏗️  Running engine provisioning (TypeScript)...\n'));
    
    // Import dev-cluster tooling (allowed in engine wrapper)
    const { join } = await import('path');
    const orchestratorPath = join(engineRoot, 'tools/dev-cluster/dist/reset-and-provision.js');
    const { ProvisioningOrchestrator } = await import(orchestratorPath);
    const orchestrator = new ProvisioningOrchestrator();
    await orchestrator.run();
    
    console.log(chalk.green('\n✓ Engine provisioning completed\n'));
  } catch (error: any) {
    // If TypeScript provisioning fails, log error but continue
    // Base init might still work if services are already running
    console.warn(chalk.yellow('⚠️  TypeScript provisioning failed:'), error.message || error);
    if (error.stack && process.env.DEBUG_OVE_INIT === 'true') {
      console.warn(chalk.gray('   Stack trace:'), error.stack);
    }
    console.warn(chalk.gray('   Continuing with base init...\n'));
  }
  
  // Now run the base init from id-cli (this handles connector setup, etc.)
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
        
        // Generate cookie secret if missing (for Studio session management)
        if (!sharedValues.get('COOKIE_SECRET')) {
          const cookieSecret = generateCookieSecret(32);
          sharedValues.set('COOKIE_SECRET', cookieSecret);
          console.log(chalk.gray('   Generated COOKIE_SECRET for Studio'));
        }
        
        // Apply fallback logic for Studio domain before deriving URLs
        if (!sharedValues.get('NGROK_STUDIO_DOMAIN')) {
          // Try to extract domain from CHEQD_STUDIO_URL
          const studioUrl = sharedValues.get('CHEQD_STUDIO_URL');
          if (studioUrl) {
            try {
              const url = new URL(studioUrl.startsWith('http') ? studioUrl : `https://${studioUrl}`);
              const domain = url.hostname;
              console.log(chalk.gray(`   Extracted Studio domain from CHEQD_STUDIO_URL: ${domain}`));
              sharedValues.set('NGROK_STUDIO_DOMAIN', domain);
            } catch (_e) {
              console.log(chalk.yellow(`   ⚠️  Could not parse CHEQD_STUDIO_URL: ${studioUrl}`));
            }
          }
          
          // If still not set, use NGROK_DOMAIN as fallback
          if (!sharedValues.get('NGROK_STUDIO_DOMAIN') && sharedValues.get('NGROK_DOMAIN')) {
            const mainDomain = sharedValues.get('NGROK_DOMAIN');
            if (mainDomain) {
              console.log(chalk.gray(`   Using main domain for Studio: ${mainDomain}`));
              sharedValues.set('NGROK_STUDIO_DOMAIN', mainDomain);
            }
          }
        }
        
        // Derive ngrok URLs from domain configuration
        const derivedUrls = deriveNgrokUrls(sharedValues);
        for (const [key, value] of derivedUrls.entries()) {
          sharedValues.set(key, value);
        }
        
        // Auto-configure Studio with sensible defaults
        if (!sharedValues.has('DATABASE_URL') || !sharedValues.get('DATABASE_URL')) {
          sharedValues.set('DATABASE_URL', 'postgres://postgres:password@postgres:5432/originvault');
          console.log(chalk.gray(`   Set default DATABASE_URL for dev-cluster`));
        }
        
        // Derive dependent values
        sharedValues.set('ENABLE_EXTERNAL_DB', 'true');
        sharedValues.set('ENABLE_AUTHENTICATION', 'true');
        
        // Set CORS origins
        const frontendDomain = sharedValues.get('NGROK_FRONTEND_DOMAIN') || '';
        const corsOrigins = frontendDomain 
          ? `http://localhost:5173,http://put.localhost,https://${frontendDomain}`
          : 'http://localhost:5173,http://put.localhost';
        sharedValues.set('CORS_ALLOWED_ORIGINS', corsOrigins);
        
        // Set Studio base URL
        const studioUrl = sharedValues.get('CHEQD_STUDIO_URL') || 'http://localhost:3003';
        sharedValues.set('APPLICATION_BASE_URL', studioUrl);
        
        console.log(chalk.gray(`   Configured Studio with authentication enabled`));
        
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
        
        // Sync S3 credentials from Vault (Garage-generated)
        console.log('');
        console.log(chalk.bold('🔐 Syncing S3 credentials from Vault...'));
        const vaultSyncResult = await syncVaultVariables(engineRoot, { verbose: true });
        
        if (vaultSyncResult.updated.length > 0) {
          console.log(chalk.green(`✓ Synced S3 credentials: ${vaultSyncResult.updated.join(', ')}`));
        }
        
        if (vaultSyncResult.errors.length > 0) {
          console.log(chalk.yellow('⚠️  Some Vault variables failed to sync:'));
          for (const error of vaultSyncResult.errors) {
            console.log(chalk.yellow(`   ${error}`));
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
