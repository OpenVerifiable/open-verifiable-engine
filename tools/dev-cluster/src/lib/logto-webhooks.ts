import { LogtoApiClient } from './logto-api.js';
import { VaultClient } from './vault-client.js';
import { DockerUtils } from './docker-utils.js';
import type { WebhookConfig } from './types.js';

interface Webhook {
  id: string;
  name: string;
  signingKey?: string;
  secret?: string;
  config?: {
    url: string;
  };
}

/**
 * Create webhook for Studio Bootstrap
 * Replaces create_webhook from logto-webhooks-lib.sh
 */
export async function createWebhook(
  apiClient: LogtoApiClient,
  vault: VaultClient,
  docker: DockerUtils,
  studioWebhookUrl: string = 'http://studio:3000/account/bootstrap'
): Promise<WebhookConfig> {
  console.error('Creating Studio Webhook...');
  console.error(`  [DEBUG] Webhook URL: ${studioWebhookUrl}`);
  console.error(`✅ Using Studio webhook endpoint: ${studioWebhookUrl}`);

  // Check for existing webhooks with the same name
  console.error('  → Checking for existing webhooks...');
  const existingWebhooks = await apiClient.get<Webhook[]>('/hooks');
  const existingWebhook = existingWebhooks.find((w) => w.name === 'Studio Bootstrap');

  let webhookId: string | null = null;
  let webhookSecret: string = '';

  if (existingWebhook?.id) {
    console.error(`  → Found existing webhook: ${existingWebhook.id}`);
    console.error('  → Retrieving signing key from existing webhook...');
    
    try {
      const existingWebhookDetails = await apiClient.get<Webhook>(`/hooks/${existingWebhook.id}`);
      webhookSecret = existingWebhookDetails.signingKey || existingWebhookDetails.secret || '';
      
      if (webhookSecret) {
        webhookId = existingWebhook.id;
        console.error('  ✅ Retrieved signing key from existing webhook');
        console.error('  → Keeping existing webhook (not deleting)');
      } else {
        console.error('  ⚠️  Could not retrieve signing key from existing webhook, will create new one');
        // Delete existing webhook
        try {
          await apiClient.delete(`/hooks/${existingWebhook.id}`);
        } catch (error) {
          // Continue
        }
      }
    } catch (error) {
      console.error(`  ⚠️  Failed to get existing webhook details: ${error}`);
    }
  }

  // Only create webhook if we don't already have one with a secret
  if (!webhookId || !webhookSecret) {
    try {
      const webhookResponse = await apiClient.post<Webhook>('/hooks', {
        name: 'Studio Bootstrap',
        events: ['PostRegister'],
        config: {
          url: studioWebhookUrl,
          headers: {},
          retries: 3,
        },
      });

      webhookSecret = webhookResponse.signingKey || webhookResponse.secret || '';
      webhookId = webhookResponse.id || null;
    } catch (error) {
      console.error(`  ⚠️  Failed to create webhook: ${error}`);
    }
  }

  if (webhookId) {
    console.error(`  ✅ Webhook created with ID: ${webhookId}`);

    // If signing key wasn't in creation response, try to GET it from the webhook
    if (!webhookSecret) {
      console.error('  → Signing key not in creation response, fetching webhook details...');
      try {
        const webhookDetails = await apiClient.get<Webhook>(`/hooks/${webhookId}`);
        webhookSecret = webhookDetails.signingKey || webhookDetails.secret || '';

        if (webhookSecret) {
          console.error('  ✅ Webhook signing key obtained from GET request');
        } else {
          console.error('  ⚠️  Signing key still not found, trying database query...');
          // Try to get signing key from database
          try {
            const dbSecret = await docker.psql(
              'logto',
              `SELECT signing_key FROM hooks WHERE id = '${webhookId}' LIMIT 1;`
            );
            if (dbSecret.trim()) {
              webhookSecret = dbSecret.trim();
              console.error('  ✅ Webhook signing key obtained from database');
            }
          } catch (dbError) {
            console.error('  ⚠️  Could not retrieve signing key from API or database');
          }
        }
      } catch (error) {
        console.error(`  ⚠️  Failed to get webhook details: ${error}`);
      }
    } else {
      console.error('  ✅ Webhook signing key obtained from creation response');
    }
  } else {
    console.error('  ⚠️  Failed to create webhook');
    // Try to find existing webhook by name
    console.error('  → Checking for existing webhook...');
    const allWebhooks = await apiClient.get<Webhook[]>('/hooks');
    const found = allWebhooks.find((w) => w.name === 'Studio Bootstrap');
    
    if (found?.id) {
      webhookId = found.id;
      console.error(`  ✅ Found existing webhook with ID: ${webhookId}`);
      try {
        const webhookDetails = await apiClient.get<Webhook>(`/hooks/${webhookId}`);
        webhookSecret = webhookDetails.signingKey || webhookDetails.secret || '';
        if (webhookSecret) {
          console.error('  ✅ Webhook signing key obtained from existing webhook');
        }
      } catch (error) {
        console.error('  ⚠️  Could not get signing key from existing webhook');
      }
    }
  }

  // Store webhook secret in Vault immediately after retrieval (for studio-node)
  if (webhookSecret) {
    console.error('  → Storing LOGTO_WEBHOOK_SECRET in Vault...');

    // Check Vault availability with retries
    let vaultReady = false;
    for (let i = 1; i <= 5; i++) {
      if (await vault.isHealthy()) {
        vaultReady = true;
        break;
      }
      console.error(`    Waiting for Vault... (${i}/5)`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    if (vaultReady) {
      try {
        await vault.upsert('ove/config', 'LOGTO_WEBHOOK_SECRET', webhookSecret);
        console.error('  ✅ LOGTO_WEBHOOK_SECRET stored in Vault successfully');
        console.error(`  [DEBUG] Secret length: ${webhookSecret.length} characters`);
      } catch (error) {
        console.error(`  ⚠️  Failed to store in Vault: ${error}`);
      }
    } else {
      console.error('  ⚠️  Vault not accessible after retries - webhook secret will be stored in .env.logto only');
      console.error('  💡 studio-node will try to read from /shared/.env.logto as fallback');
    }
  } else {
    console.error('  ⚠️  Webhook secret is empty - cannot store in Vault');
  }

  return {
    id: webhookId || '',
    secret: webhookSecret,
    name: 'Studio Bootstrap',
    url: studioWebhookUrl,
  };
}

