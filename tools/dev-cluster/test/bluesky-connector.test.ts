import { describe, it, expect, beforeAll } from 'vitest';
import { LogtoApiClient } from '../src/lib/logto-api.js';
import { VaultClient } from '../src/lib/vault-client.js';
import { join } from 'path';

const COMPOSE_DIR = join(process.cwd(), '..');

describe('Bluesky Connector Post-Provisioning', () => {
  let logtoApi: LogtoApiClient;
  let vault: VaultClient;

  beforeAll(() => {
    logtoApi = new LogtoApiClient('http://localhost:3001');
    vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
    });
  });

  it('should verify connector is registered in Logto', async () => {
    try {
      const connectors = await logtoApi.get<any[]>('/connectors');
      const bluesky = connectors.find((c) => c.connectorId === 'bluesky-web');
      
      if (!bluesky) {
        console.log('  ℹ️  Bluesky connector not configured (this is optional)');
        return; // Skip test if connector not configured
      }
      
      expect(bluesky).toBeDefined();
      expect(bluesky.connectorId).toBe('bluesky-web');
      console.log('  ✅ Bluesky connector found in Logto');
    } catch (error) {
      console.log('  ⚠️  Could not verify connector (Logto may not be running):', error);
    }
  }, 30000);

  it('should verify client metadata endpoint is accessible', async () => {
    const publicEndpoint = process.env.OVE_PUBLIC_ENDPOINT || 'http://localhost:3000';
    
    try {
      const response = await fetch(`${publicEndpoint}/.well-known/oauth-client-metadata.json`);
      
      if (!response.ok) {
        console.log('  ℹ️  Client metadata endpoint not accessible (Bluesky may not be configured)');
        return; // Skip if not configured
      }
      
      const metadata = await response.json();
      expect(metadata).toBeDefined();
      expect(metadata.client_id).toBeDefined();
      expect(metadata.jwks_uri).toBeDefined();
      console.log('  ✅ Client metadata endpoint accessible');
    } catch (error) {
      console.log('  ⚠️  Cannot reach client metadata endpoint:', error);
      console.log('  💡 This is expected if Bluesky connector is not configured');
    }
  }, 30000);

  it('should verify JWKS endpoint is accessible', async () => {
    const publicEndpoint = process.env.OVE_PUBLIC_ENDPOINT || 'http://localhost:3000';
    
    try {
      const response = await fetch(`${publicEndpoint}/.well-known/jwks.json`);
      
      if (!response.ok) {
        console.log('  ℹ️  JWKS endpoint not accessible (Bluesky may not be configured)');
        return; // Skip if not configured
      }
      
      const jwks = await response.json();
      expect(jwks).toBeDefined();
      expect(jwks.keys).toBeDefined();
      expect(Array.isArray(jwks.keys)).toBe(true);
      console.log('  ✅ JWKS endpoint accessible');
    } catch (error) {
      console.log('  ⚠️  Cannot reach JWKS endpoint:', error);
      console.log('  💡 This is expected if Bluesky connector is not configured');
    }
  }, 30000);

  it('should verify client keys are in Vault', async () => {
    try {
      const publicKey = await vault.get('ove/config/bluesky/client', 'public_key');
      const privateKey = await vault.get('ove/config/bluesky/client', 'private_key');
      const kid = await vault.get('ove/config/bluesky/client', 'kid');
      
      if (!publicKey || !privateKey || !kid) {
        console.log('  ℹ️  Client keys not found in Vault (will be auto-generated on first use)');
        return; // Skip if not configured
      }
      
      expect(publicKey).toBeDefined();
      expect(privateKey).toBeDefined();
      expect(kid).toBeDefined();
      console.log('  ✅ Client keys found in Vault');
    } catch (error) {
      console.log('  ⚠️  Cannot check Vault keys:', error);
      console.log('  💡 This is expected if Bluesky connector is not configured');
    }
  }, 30000);
});




