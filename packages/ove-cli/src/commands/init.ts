// Re-export base init from @openverifiable/open-verifiable-id-cli
export { runInit as runInitBase, validateInitConfig, type InitOptions, type InitResult } from '@openverifiable/open-verifiable-id-cli/dist/src/commands/init.js';

import type { OVEConfig } from '../config.js';
import { setupPythonDependencies } from './python-setup.js';
import { runInit as runInitBase, type InitOptions, type InitResult } from '@openverifiable/open-verifiable-id-cli/dist/src/commands/init.js';
import chalk from 'chalk';
import { join } from 'path';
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
import { parseEnvFileStructured } from '../utils/env-manager.js';
import { isPortInUse, checkProcessRunning } from '../utils/process-checker.js';
import { validateBlueskyConfig } from '../utils/bluesky-validation.js';

/**
 * Apply default Bluesky/AT Protocol connector configuration to shared values.
 * Ensures BLUESKY_CLIENT_ID defaults to the client metadata URI, as required by AT Protocol.
 */
export function applyBlueskyDefaults(
  sharedValues: Map<string, string>,
  publicEndpoint: string
): { applied: string[]; corrected: string[] } {
  const applied: string[] = [];
  const corrected: string[] = [];

  // Set missing defaults
  if (!sharedValues.get('BLUESKY_CLIENT_METADATA_URI')) {
    const value = `${publicEndpoint}/.well-known/oauth-client-metadata.json`;
    sharedValues.set('BLUESKY_CLIENT_METADATA_URI', value);
    applied.push('BLUESKY_CLIENT_METADATA_URI');
  }

  if (!sharedValues.get('BLUESKY_CLIENT_ID')) {
    const metadataUri =
      sharedValues.get('BLUESKY_CLIENT_METADATA_URI') ??
      `${publicEndpoint}/.well-known/oauth-client-metadata.json`;
    sharedValues.set('BLUESKY_CLIENT_ID', metadataUri);
    applied.push('BLUESKY_CLIENT_ID');
  }

  if (!sharedValues.get('BLUESKY_JWKS_URI')) {
    sharedValues.set('BLUESKY_JWKS_URI', `${publicEndpoint}/.well-known/jwks.json`);
    applied.push('BLUESKY_JWKS_URI');
  }
  if (!sharedValues.get('BLUESKY_SCOPE')) {
    sharedValues.set('BLUESKY_SCOPE', 'atproto transition:generic');
    applied.push('BLUESKY_SCOPE');
  }
  if (!sharedValues.get('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD')) {
    sharedValues.set('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD', 'private_key_jwt');
    applied.push('BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD');
  }

  // Validate and correct existing config
  const validation = validateBlueskyConfig(sharedValues, publicEndpoint);

  if (!validation.isValid) {
    for (const [key, correctValue] of validation.corrections) {
      const oldValue = sharedValues.get(key);
      if (oldValue !== correctValue) {
        sharedValues.set(key, correctValue);
        corrected.push(`${key} (was: ${oldValue}, now: ${correctValue})`);
      }
    }
  }

  return { applied, corrected };
}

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

        // Prepopulate Bluesky/AT Protocol connector defaults
        const publicEndpoint =
          sharedValues.get('OVE_PUBLIC_ENDPOINT') ||
          process.env.OVE_PUBLIC_ENDPOINT ||
          'http://localhost:3000';

        const blueskyResult = applyBlueskyDefaults(sharedValues, publicEndpoint);

        if (blueskyResult.applied.length > 0) {
          console.log(
            chalk.gray(
              `   Set Bluesky defaults: ${blueskyResult.applied.join(', ')}`
            )
          );
        }

        if (blueskyResult.corrected.length > 0) {
          console.log(chalk.yellow('   🔧 Auto-corrected Bluesky config:'));
          for (const correction of blueskyResult.corrected) {
            console.log(chalk.yellow(`      ${correction}`));
          }
        }
        
        // Generate assertion API key for connector-server communication
        if (!sharedValues.get('BLUESKY_ASSERTION_API_KEY')) {
          const { generateAssertionApiKey } = await import('../utils/bluesky-keys.js');
          const apiKey = generateAssertionApiKey();
          sharedValues.set('BLUESKY_ASSERTION_API_KEY', apiKey);
          console.log(chalk.gray('   Generated BLUESKY_ASSERTION_API_KEY for connector authentication'));
        }
        
        // Set state endpoint URL
        if (!sharedValues.get('BLUESKY_STATE_ENDPOINT')) {
          sharedValues.set('BLUESKY_STATE_ENDPOINT', `${publicEndpoint}/api/v1/bluesky/state`);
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

        // Capture previous frontend App ID (if any) so we can warn about stale running dev servers.
        const putWebEnvPath = join(engineRoot, 'apps', 'put-web', '.env.local');
        const previousPutWebAppId = parseEnvFileStructured(putWebEnvPath).variables.get('VITE_LOGTO_APP_ID') || '';
        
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

        // If Bluesky config was applied or corrected during init, push authoritative values back to Vault
        if (
          typeof blueskyResult !== 'undefined' &&
          (blueskyResult.applied.length > 0 || blueskyResult.corrected.length > 0)
        ) {
          console.log(chalk.cyan('   📦 Syncing Bluesky config to Vault...'));
          try {
            const { syncBlueskyConfigToVault } = await import('../utils/vault-sync.js');
            await syncBlueskyConfigToVault(
              engineRoot,
              new Map<string, string>(Object.entries(updatedValues))
            );
            console.log(chalk.green('   ✓ Bluesky config synced to Vault'));
          } catch (error) {
            console.log(
              chalk.yellow(
                `   ⚠️  Vault sync: ${
                  error instanceof Error ? error.message : 'Unknown error'
                }`
              )
            );
          }
        }

        // If the SPA App ID changed, the frontend dev server (if running) must be restarted.
        const newPutWebAppId = parseEnvFileStructured(putWebEnvPath).variables.get('VITE_LOGTO_APP_ID') || '';
        const appIdChanged = Boolean(previousPutWebAppId && newPutWebAppId && previousPutWebAppId !== newPutWebAppId);
        const putWebWasUpdated = syncResult.updated.includes('put-web');

        if (putWebWasUpdated && newPutWebAppId) {
          console.log(chalk.gray(`   put-web: VITE_LOGTO_APP_ID = ${newPutWebAppId}`));
        }

        if (appIdChanged) {
          const viteLikelyRunning =
            (await isPortInUse(5173)) ||
            (await checkProcessRunning('vite')) ||
            (await checkProcessRunning('apps/put-web'));

          if (viteLikelyRunning) {
            console.log('');
            console.log(chalk.yellow('⚠️  Frontend dev server is running and your Logto App ID changed.'));
            console.log(chalk.yellow(`   Old: ${previousPutWebAppId}`));
            console.log(chalk.yellow(`   New: ${newPutWebAppId}`));
            console.log(chalk.cyan('   Restart the frontend to avoid oidc.invalid_client:'));
            console.log(chalk.cyan('     cd apps/put-web && npm run dev'));

            // Optional: offer to stop the dev server automatically (best-effort).
            // Only prompt when we have an interactive TTY.
            const canPrompt = Boolean(process.stdin.isTTY && process.stdout.isTTY);
            if (canPrompt) {
              try {
                const inquirer = (await import('inquirer')).default;
                const { stopNow } = await inquirer.prompt([
                  {
                    name: 'stopNow',
                    type: 'confirm',
                    message: 'Stop the frontend dev server now (so you can restart it with the new App ID)?',
                    default: false,
                  },
                ]);

                if (stopNow) {
                  const { execa } = await import('execa');
                  // Try to kill whatever is bound to 5173. This is intentionally best-effort and non-fatal.
                  await execa('bash', ['-lc', 'lsof -ti:5173 | xargs kill -9 2>/dev/null || true'], {
                    cwd: engineRoot,
                    stdio: 'ignore',
                    reject: false,
                  });

                  console.log(chalk.green('✓ Frontend dev server stopped. Restart it now:'));
                  console.log(chalk.cyan('  cd apps/put-web && npm run dev'));
                }
              } catch {
                // Ignore prompt/kill failures; user can restart manually.
              }
            }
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
    
    // Reconfigure Bluesky connector with API key after connector setup (if connector was created)
    try {
      console.log('');
      console.log(chalk.cyan('🔧 Reconfiguring Bluesky connector with API key (if configured)...'));
      
      const { join } = await import('path');
      const orchestratorPath = join(engineRoot, 'tools/dev-cluster/dist/reset-and-provision.js');
      const { ProvisioningOrchestrator } = await import(orchestratorPath);
      const orchestrator = new ProvisioningOrchestrator();
      
      // This will query Logto for existing connectors and update Bluesky if found
      await orchestrator.reconfigureBlueskyWithApiKey();
      
      console.log(chalk.green('✓ Bluesky connector reconfiguration completed\n'));
    } catch (error: any) {
      // Non-fatal - connector might not exist or might already be configured
      console.log(chalk.gray(`  → Bluesky connector reconfiguration: ${error.message || 'skipped'}\n`));
    }
    
    // Detect and warn about stale exported env vars that override .env file
    const staleVars = ['PUBLIC_LOGTO_DOMAIN', 'NGROK_LOGTO_DOMAIN', 'PUBLIC_LOGTO_URL'];
    const foundStale = staleVars.filter(v => process.env[v]);

    if (foundStale.length > 0) {
      console.log(chalk.yellow('\n⚠️  WARNING: Stale exported environment variables detected:'));
      foundStale.forEach(v => {
        console.log(chalk.yellow(`   ${v}=${process.env[v]}`));
      });
      console.log(chalk.yellow('   These may override values from .env file.'));
      console.log(chalk.yellow('   Recommendation: unset ' + foundStale.join(' ')));
      console.log(chalk.yellow('   Or restart your shell.\n'));
    }

    // Defensively delete from process.env before spawning docker compose
    staleVars.forEach(v => delete process.env[v]);

    // Provision Logto to ensure custom connectors and database endpoint are configured
    // This is idempotent and safe to run - it will restore state after any restart/recreate
    try {
      console.log(chalk.cyan('🔄 Provisioning Logto (idempotent)...'));
      const { execa } = await import('execa');
      const { join } = await import('path');
      const composeDir = join(engineRoot, 'tools/dev-cluster');
      const scriptsDir = join(composeDir, 'scripts');
      await execa('bash', [join(scriptsDir, 'provision-logto.sh')], {
        cwd: composeDir,
        env: process.env,
        stdio: 'inherit',
      });
      console.log(chalk.green('✓ Logto provisioned with custom connectors\n'));
    } catch (error: any) {
      // Fatal - provision script validates ENDPOINT and should fail if misconfigured
      console.error(chalk.red('\n❌ Logto provisioning failed!'));
      if (error.message) {
        console.error(chalk.red(`   Error: ${error.message}`));
      }
      console.error(chalk.yellow('\n   Common causes:'));
      console.error(chalk.yellow('   - Container ENDPOINT mismatch (check PUBLIC_LOGTO_DOMAIN in .env)'));
      console.error(chalk.yellow('   - Logto container failed to start'));
      console.error(chalk.yellow('   - Network connectivity issues\n'));
      throw error;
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
