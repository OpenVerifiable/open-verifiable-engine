import type { VaultClient } from './vault-client.js';
import { getAccessToken } from './logto-api.js';

export interface CustomDomainConfig {
  domain: string;
  logtoAdminUrl: string;
}

/**
 * Register a custom domain with Logto via Admin API
 * This allows Logto to use the custom domain for OAuth callback URLs
 * while keeping ENDPOINT as localhost for internal routing
 */
export async function registerCustomDomain(
  config: CustomDomainConfig,
  vault: VaultClient
): Promise<void> {
  const { domain, logtoAdminUrl } = config;
  
  console.log(`  → Registering custom domain: ${domain}`);
  
  // Get admin token using bootstrapper app
  const token = await getAdminToken(logtoAdminUrl, vault);
  
  // Register custom domain via Admin API
  const response = await fetch(`${logtoAdminUrl}/api/domains`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ domain })
  });
  
  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');
    throw new Error(`Failed to register custom domain: ${response.status} ${errorText}`);
  }
  
  const result = await response.json().catch(() => ({}));
  console.log(`  ✅ Registered custom domain: ${domain}`);
  
  return;
}

/**
 * Get admin access token using bootstrapper app credentials
 */
async function getAdminToken(adminUrl: string, vault: VaultClient): Promise<string> {
  // Use bootstrapper app (created during Logto initialization)
  const appId = 'bootstrapper';
  const appSecret = 'bootstrapper_secret';
  
  // Get M2M token
  return await getAccessToken(appId, appSecret, adminUrl);
}



















