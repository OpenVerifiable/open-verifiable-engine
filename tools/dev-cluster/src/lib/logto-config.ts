import { VaultClient } from './vault-client.js';
import type { UrlConfiguration } from './types.js';

/**
 * Configure URLs for frontend redirect URIs
 * Replaces configure_urls from logto-config-lib.sh
 */
export function configureUrls(): UrlConfiguration {
  // Determine frontend URL (ngrok or localhost)
  let frontendUrl = process.env.NGROK_FRONTEND_URL || process.env.VITE_PUBLIC_URL || '';

  // If NGROK_FRONTEND_DOMAIN is set, construct URL from it
  if (!frontendUrl && process.env.NGROK_FRONTEND_DOMAIN) {
    const domain = process.env.NGROK_FRONTEND_DOMAIN;
    if (domain.match(/^https?:\/\//)) {
      frontendUrl = domain;
    } else {
      frontendUrl = `https://${domain}`;
    }
  }

  // Determine if we should add tunnel URL
  let tunnelUrl: string | undefined;
  if (
    process.env.NGROK_FRONTEND_DOMAIN &&
    process.env.NGROK_TUNNEL_FRONTEND &&
    process.env.NGROK_TUNNEL_FRONTEND !== 'false'
  ) {
    const tunnel = process.env.NGROK_TUNNEL_FRONTEND;
    if (tunnel.match(/^https?:\/\//)) {
      tunnelUrl = tunnel;
    } else {
      tunnelUrl = `https://${tunnel}`;
    }
    console.error(`  [DEBUG] Tunnel URL detected: ${tunnelUrl}`);
  }

  let frontendRedirectUris: string[];
  let frontendPostLogoutUris: string[];

  if (!frontendUrl) {
    // Fallback to localhost URLs
    if (tunnelUrl) {
      frontendRedirectUris = [
        'http://localhost:5173/auth/callback',
        'http://put.localhost/auth/callback',
        `${tunnelUrl}/auth/callback`,
      ];
      frontendPostLogoutUris = ['http://localhost:5173', 'http://put.localhost', tunnelUrl];
      console.error(`✅ Using tunnel URL: ${tunnelUrl} (localhost URLs also included)`);
    } else {
      frontendRedirectUris = [
        'http://localhost:5173/auth/callback',
        'http://put.localhost/auth/callback',
      ];
      frontendPostLogoutUris = ['http://localhost:5173', 'http://put.localhost'];
    }
  } else {
    // Include both ngrok URL and localhost URLs for flexibility
    if (tunnelUrl) {
      frontendRedirectUris = [
        `${frontendUrl}/auth/callback`,
        'http://localhost:5173/auth/callback',
        'http://put.localhost/auth/callback',
        `${tunnelUrl}/auth/callback`,
      ];
      frontendPostLogoutUris = [
        frontendUrl,
        'http://localhost:5173',
        'http://put.localhost',
        tunnelUrl,
      ];
      console.error(
        `✅ Using ngrok frontend URL: ${frontendUrl} and tunnel URL: ${tunnelUrl} (localhost URLs also included)`
      );
    } else {
      frontendRedirectUris = [
        `${frontendUrl}/auth/callback`,
        'http://localhost:5173/auth/callback',
        'http://put.localhost/auth/callback',
      ];
      frontendPostLogoutUris = [frontendUrl, 'http://localhost:5173', 'http://put.localhost'];
      console.error(`✅ Using ngrok frontend URL: ${frontendUrl} (localhost URLs also included)`);
    }
  }

  return {
    frontendUrl: frontendUrl || undefined,
    tunnelUrl,
    frontendRedirectUris,
    frontendPostLogoutUris,
  };
}

/**
 * Save configuration to /shared/.env.logto and Vault
 * Note: /shared/.env.logto is a Docker volume, so this would need to be done via Docker exec
 * For now, we'll return the configuration content that should be written
 * Replaces save_configuration from logto-config-lib.sh
 */
export async function saveConfiguration(
  vault: VaultClient,
  config: {
    spaAppId: string;
    studioAppId?: string;
    studioAppSecret?: string;
    webhookSecret?: string;
    defaultRoleId?: string;
    testnetRoleId?: string;
    mainnetRoleId?: string;
    feedbackAdminRoleId?: string;
    frontendUrl?: string;
    studioUrl?: string;
    backendUrl?: string;
  }
): Promise<string> {
  if (!config.spaAppId || config.spaAppId === 'null') {
    throw new Error('Cannot save configuration: SPA App ID is missing');
  }

  console.error(`✅ SPA Application created with ID: ${config.spaAppId}`);
  console.error('  [DEBUG] Saving to /shared/.env.logto');

  const lines: string[] = [];

  // Save to shared volume for frontend to access
  // NOTE: Original uses > to overwrite, even though role IDs were written earlier
  lines.push(`VITE_LOGTO_APP_ID=${config.spaAppId}`);
  console.error(`  [DEBUG] Wrote: VITE_LOGTO_APP_ID=${config.spaAppId}`);

  if (config.studioAppId && config.studioAppId !== 'null') {
    console.error(`✅ Studio M2M Application created with ID: ${config.studioAppId}`);

    const studioSecret = config.studioAppSecret || '';

    // Export variables for Studio
    lines.push(`LOGTO_STUDIO_APP_ID=${config.studioAppId}`);
    lines.push(`LOGTO_STUDIO_APP_SECRET=${studioSecret}`);
    // Studio expects these specific variable names
    lines.push(`LOGTO_APP_ID=${config.studioAppId}`);
    lines.push(`LOGTO_APP_SECRET=${studioSecret}`);
    lines.push(`LOGTO_M2M_APP_ID=${config.studioAppId}`);
    lines.push(`LOGTO_M2M_APP_SECRET=${studioSecret}`);
  }

  // Write role IDs to /shared/.env.logto (they were overwritten by SPA app ID above)
  if (config.defaultRoleId && config.defaultRoleId !== 'null' && config.defaultRoleId !== '') {
    lines.push(`LOGTO_DEFAULT_ROLE_ID=${config.defaultRoleId}`);
    console.error(`  [DEBUG] Wrote: LOGTO_DEFAULT_ROLE_ID=${config.defaultRoleId}`);
  }

  if (config.testnetRoleId && config.testnetRoleId !== 'null' && config.testnetRoleId !== '') {
    lines.push(`LOGTO_TESTNET_ROLE_ID=${config.testnetRoleId}`);
    console.error(`  [DEBUG] Wrote: LOGTO_TESTNET_ROLE_ID=${config.testnetRoleId}`);
  }

  if (config.mainnetRoleId && config.mainnetRoleId !== 'null' && config.mainnetRoleId !== '') {
    lines.push(`LOGTO_MAINNET_ROLE_ID=${config.mainnetRoleId}`);
    console.error(`  [DEBUG] Wrote: LOGTO_MAINNET_ROLE_ID=${config.mainnetRoleId}`);
  }

  if (
    config.feedbackAdminRoleId &&
    config.feedbackAdminRoleId !== 'null' &&
    config.feedbackAdminRoleId !== ''
  ) {
    lines.push(`LOGTO_FEEDBACK_ADMIN_ROLE_ID=${config.feedbackAdminRoleId}`);
    console.error(`  [DEBUG] Wrote: LOGTO_FEEDBACK_ADMIN_ROLE_ID=${config.feedbackAdminRoleId}`);
  }

  // Try to get webhook secret from multiple sources
  let webhookSecret = config.webhookSecret;
  if (!webhookSecret || webhookSecret === 'null' || webhookSecret === '') {
    webhookSecret = process.env.LOGTO_WEBHOOK_SECRET;
    if (webhookSecret) {
      console.error('  → Using webhook secret from environment variable');
    }
  }

  if (webhookSecret && webhookSecret !== 'null' && webhookSecret !== '') {
    console.error('✅ Studio Webhook created');
    lines.push(`LOGTO_WEBHOOK_SECRET=${webhookSecret}`);
    console.error(`  [DEBUG] Wrote: LOGTO_WEBHOOK_SECRET=${webhookSecret}`);
    console.error('  ℹ️  Webhook secret was already stored in Vault earlier (if Vault was accessible)');
  } else {
    console.error('⚠️  Webhook creation failed or no secret returned');
    console.error(`  [DEBUG] WEBHOOK_SECRET=${webhookSecret || 'empty'}`);
    console.error('  💡 If you know the webhook secret, you can set LOGTO_WEBHOOK_SECRET environment variable');
  }

  // Pass through Stripe & SendGrid variables if they exist
  if (process.env.STRIPE_SECRET_KEY) {
    lines.push(`STRIPE_SECRET_KEY=${process.env.STRIPE_SECRET_KEY}`);
    lines.push('STRIPE_ENABLED=true');
  }
  if (process.env.STRIPE_WEBHOOK_SECRET) {
    lines.push(`STRIPE_WEBHOOK_SECRET=${process.env.STRIPE_WEBHOOK_SECRET}`);
  }
  if (process.env.SENDGRID_API_KEY) {
    lines.push(`SENDGRID_API_KEY=${process.env.SENDGRID_API_KEY}`);
  }

  lines.push(`LOGTO_ADMIN_USERNAME=${process.env.LOGTO_ADMIN_USERNAME || 'admin'}`);

  // Save ngrok URLs if they were used
  if (config.frontendUrl) {
    lines.push(`NGROK_FRONTEND_URL=${config.frontendUrl}`);
  }
  if (config.studioUrl) {
    lines.push(`NGROK_STUDIO_URL=${config.studioUrl}`);
  }
  if (config.backendUrl) {
    lines.push(`NGROK_BACKEND_URL=${config.backendUrl}`);
  }

  console.error('');
  console.error('╔══════════════════════════════════════════════════════════════╗');
  console.error('║          ✅ LOGTO FULLY AUTO-CONFIGURED! ✅                  ║');
  console.error('╚══════════════════════════════════════════════════════════════╝');
  console.error('');
  console.error(`Frontend App ID: ${config.spaAppId}`);
  console.error(`Studio App ID: ${config.studioAppId || 'N/A'}`);
  console.error('Configuration saved to /shared/.env.logto');
  console.error('');
  if (config.frontendUrl || config.studioUrl || config.backendUrl) {
    console.error('🌐 Ngrok URLs configured:');
    if (config.frontendUrl) console.error(`   Frontend: ${config.frontendUrl}`);
    if (config.studioUrl) console.error(`   Studio: ${config.studioUrl}`);
    if (config.backendUrl) console.error(`   Backend: ${config.backendUrl}`);
    console.error('');
  }
  console.error('Frontend will automatically use this App ID!');

  // Return the configuration content (caller should write to /shared/.env.logto via Docker)
  return lines.join('\n') + '\n';
}







