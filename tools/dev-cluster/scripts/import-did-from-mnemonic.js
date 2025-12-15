#!/usr/bin/env node
/**
 * Script to import DID from mnemonic phrase using Studio API
 * Converts mnemonic to hex and imports via Studio's /did/import endpoint
 */

const https = require('https');
const http = require('http');
const path = require('path');

// Try to load the SDK's importKey function
// The SDK v0.0.2 is now published and exports importKey from key-management module
let importKey;
let KeyImportExportFormat;
const fs = require('fs');

try {
  // Strategy 1: Try from published npm package (v0.0.2) - most reliable
  // The SDK exports are in dist/core/key-management/key-import-export.js
  let keyImportExport;
  
  // Try from node_modules (if SDK is installed via npm)
  const possiblePaths = [
    // From studio-node container's node_modules
    '/app/apps/studio-node/node_modules/@openverifiable/open-verifiable-id-sdk/dist/core/key-management/key-import-export.js',
    // From workspace root node_modules
    path.resolve(__dirname, '../../../../node_modules/@openverifiable/open-verifiable-id-sdk/dist/core/key-management/key-import-export.js'),
    // From local SDK workspace (for development)
    path.resolve(__dirname, '../../../../open-verifiable-id-sdk/dist/core/key-management/key-import-export.js'),
    // From current directory node_modules
    path.resolve(__dirname, '../node_modules/@openverifiable/open-verifiable-id-sdk/dist/core/key-management/key-import-export.js')
  ];
  
  let found = false;
  for (const distPath of possiblePaths) {
    if (fs.existsSync(distPath)) {
      try {
        keyImportExport = require(distPath);
        importKey = keyImportExport.importKey;
        KeyImportExportFormat = keyImportExport.KeyImportExportFormat;
        found = true;
        console.log(`  ✓ Loaded SDK from: ${distPath}`);
        break;
      } catch (e) {
        // Continue to next path
        continue;
      }
    }
  }
  
  if (!found) {
    throw new Error('SDK dist files not found in any expected location. The SDK v0.0.2 should be installed via npm.');
  }
} catch (error) {
  console.error('❌ Failed to load SDK key import functions:', error.message);
  console.error('\n💡 Solutions:');
  console.error('   1. Install the published SDK: npm install @openverifiable/open-verifiable-id-sdk@0.0.2');
  console.error('   2. Run this script from studio-node container (which has SDK v0.0.2 installed):');
  console.error('      docker compose exec studio-node node /app/tools/dev-cluster/scripts/import-did-from-mnemonic.js');
  console.error('   3. Or provide ISSUER_PRIVATE_KEY_HEX directly in Vault (hex format)');
  process.exit(1);
}

// Configuration
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:3000';
const VAULT_ADDR = process.env.VAULT_ADDR || 'http://vault:8200';
const VAULT_TOKEN = process.env.VAULT_TOKEN || 'dev-root-token';

// Helper to get value from Vault
async function getVaultValue(key, path = 'kv/ove/config') {
  // Vault KV v2 API requires 'data' in the path
  const apiPath = path.startsWith('kv/') ? `kv/data/${path.substring(3)}` : `kv/data/${path}`;
  const url = new URL(`${VAULT_ADDR}/v1/${apiPath}`);
  const isHttps = url.protocol === 'https:';
  const client = isHttps ? https : http;
  
  return new Promise((resolve, reject) => {
    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname,
      method: 'GET',
      headers: {
        'X-Vault-Token': VAULT_TOKEN
      }
    };
    
    const req = client.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const value = json?.data?.data?.[key] || '';
          resolve(value);
        } catch {
          resolve('');
        }
      });
    });
    
    req.on('error', reject);
    req.end();
  });
}

// Convert mnemonic/hex/base64 to hex using SDK
async function convertKeyToHex(keyData, format) {
  try {
    // Use SDK's importKey function which handles mnemonic, hex, and base64
    const result = await importKey(keyData, {
      format: format || KeyImportExportFormat.MNEMONIC
    });
    
    // Convert Uint8Array to hex string
    return Buffer.from(result.privateKey).toString('hex');
  } catch (error) {
    throw new Error(`Failed to convert key: ${error.message}`);
  }
}

// Import DID via Studio API
async function importDidViaStudio(did, privateKeyHex, apiKey, customerId) {
  const url = new URL(`${STUDIO_URL}/did/import`);
  const isHttps = url.protocol === 'https:';
  const client = isHttps ? https : http;
  
  const postData = JSON.stringify({
    did: did,
    keys: [{
      type: 'Ed25519',
      privateKeyHex: privateKeyHex,
      encrypted: false
    }]
  });
  
  const headers = {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData)
  };
  
  if (apiKey) {
    headers['x-api-key'] = apiKey;
  }
  
  if (customerId) {
    headers['customer-id'] = customerId;
  }
  
  return new Promise((resolve, reject) => {
    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname,
      method: 'POST',
      headers
    };
    
    const req = client.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          resolve(JSON.parse(data));
        } else {
          try {
            const error = JSON.parse(data);
            reject(new Error(error.error || `HTTP ${res.statusCode}: ${data}`));
          } catch {
            reject(new Error(`HTTP ${res.statusCode}: ${data}`));
          }
        }
      });
    });
    
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

// Main function
async function main() {
  console.log('🔑 Importing Issuer DID from mnemonic phrase...\n');
  
  // Get values from Vault
  console.log('  → Reading configuration from Vault...');
  const testIssuerDid = await getVaultValue('TEST_ISSUER_DID', 'kv/ove/config/public');
  const issuerDidKey = await getVaultValue('ISSUER_DID_KEY', 'kv/ove/config');
  const issuerPrivateKeyHex = await getVaultValue('ISSUER_PRIVATE_KEY_HEX', 'kv/ove/config');
  const systemAdminApiKey = await getVaultValue('SYSTEM_ADMIN_API_KEY', 'kv/ove/config');
  const systemAdminCustomerId = await getVaultValue('SYSTEM_ADMIN_CUSTOMER_ID', 'kv/ove/config');
  
  if (!testIssuerDid) {
    console.error('❌ TEST_ISSUER_DID not found in Vault');
    console.error('   Set it with: vault kv put kv/ove/config/public/TEST_ISSUER_DID value=<your-did>');
    process.exit(1);
  }
  
  // Determine private key source and format
  let privateKeyHex = '';
  let keyFormat = KeyImportExportFormat.MNEMONIC;
  
  if (issuerDidKey) {
    // Try to detect format: mnemonic (words), hex (64 hex chars), or base64
    const normalized = issuerDidKey.trim();
    const words = normalized.split(/\s+/);
    
    if (words.length === 12 || words.length === 24) {
      keyFormat = KeyImportExportFormat.MNEMONIC;
      console.log('  → Found ISSUER_DID_KEY (mnemonic), converting to hex...');
    } else if (/^[0-9a-fA-F]{64}$/.test(normalized)) {
      keyFormat = KeyImportExportFormat.HEX;
      console.log('  → Found ISSUER_DID_KEY (hex format), using directly...');
      privateKeyHex = normalized;
    } else {
      // Try base64
      try {
        Buffer.from(normalized, 'base64');
        keyFormat = KeyImportExportFormat.BASE64;
        console.log('  → Found ISSUER_DID_KEY (base64 format), converting to hex...');
      } catch {
        // Default to mnemonic
        keyFormat = KeyImportExportFormat.MNEMONIC;
        console.log('  → Found ISSUER_DID_KEY, attempting to convert (assuming mnemonic)...');
      }
    }
    
    if (!privateKeyHex) {
      try {
        privateKeyHex = await convertKeyToHex(issuerDidKey, keyFormat);
        console.log(`  ✅ Key converted to hex (${privateKeyHex.length} chars)`);
      } catch (error) {
        console.error(`❌ Failed to convert key: ${error.message}`);
        process.exit(1);
      }
    }
  } else if (issuerPrivateKeyHex) {
    privateKeyHex = issuerPrivateKeyHex;
    console.log('  → Using ISSUER_PRIVATE_KEY_HEX directly');
  } else {
    console.error('❌ Neither ISSUER_DID_KEY nor ISSUER_PRIVATE_KEY_HEX found in Vault');
    console.error('   Set one of them with:');
    console.error('   vault kv put kv/ove/config/ISSUER_DID_KEY value="<mnemonic phrase or hex or base64>"');
    console.error('   OR');
    console.error('   vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value=<hex-key>');
    process.exit(1);
  }
  
  console.log(`  → DID: ${testIssuerDid}`);
  console.log(`  → Private Key: ${privateKeyHex.substring(0, 20)}... (${privateKeyHex.length} chars)`);
  console.log(`  → Studio URL: ${STUDIO_URL}\n`);
  
  // Import via Studio API
  console.log('  → Importing DID via Studio API...');
  try {
    const result = await importDidViaStudio(
      testIssuerDid,
      privateKeyHex,
      systemAdminApiKey,
      systemAdminCustomerId
    );
    
    console.log('✅ DID imported successfully!');
    console.log(`   DID: ${result.did || testIssuerDid}`);
    console.log('   Studio can now use this DID to issue credentials');
  } catch (error) {
    console.error(`❌ Failed to import DID: ${error.message}`);
    
    // Check if DID already exists
    if (error.message.includes('already exists') || error.message.includes('409')) {
      console.log('\n  ℹ️  DID already exists, checking if private key is present...');
      
      // The DID exists but we need to ensure the private key is there
      // This would require checking the database, but since we can't modify Studio,
      // the user needs to re-import with the private key or update it manually
      console.log('  💡 If credential signing fails, the DID may need to be re-imported with the private key');
      console.log('  💡 Or the private key needs to be added to the private-key table');
    }
    
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('❌ Unexpected error:', error);
  process.exit(1);
});

