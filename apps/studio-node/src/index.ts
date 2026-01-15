/**
 * Studio Node - DIDComm wrapper for Cheqd Studio
 * Transforms Logto webhooks and provides DIDComm interface to Studio
 */

import { createDIDCommAgent } from '@openverifiable/open-verifiable-id-sdk';
import { OVENode, createHttpProxy, createHealthCheck } from '@openverifiable/ove-node';
import { logtoToStudioTransformer } from './config/logto-transform.js';
import { handleBootstrap } from './handlers/bootstrap.js';
import { getConfig } from './config.js';
import express, { type Express } from 'express';
import { CheqdStudioClient } from '@ove/studio-client';
import { VaultConfigManager } from '@ove/hashicorp-vault';

async function main() {
  console.log('🚀 Starting Studio Node...');

  const config = getConfig();

  // Initialize Vault config manager
  console.log('🔧 [studio-node] Initializing Vault config manager...');
  const vaultConfig = new VaultConfigManager({
    vaultAddr: process.env.VAULT_ADDR || 'http://vault:8200',
    vaultToken: process.env.VAULT_TOKEN || 'dev-root-token',
    enableEnvFallback: true,
  });
  
  const vaultInitResult = await vaultConfig.initialize();
  console.log(`🔍 [studio-node] Vault config manager initialized`);
  console.log(`   → Vault Address: ${vaultConfig['options'].vaultAddr}`);
  console.log(`   → Vault Available: ${vaultConfig.isVaultAvailable()}`);
  console.log(`   → Config Path: ${vaultConfig['options'].configPath}`);
  console.log(`   → KV Mount: ${vaultConfig['options'].kvMount}`);
  console.log(`   → Enable Env Fallback: ${vaultConfig['options'].enableEnvFallback}`);
  
  // Load webhook secret from Vault or shared config
  let logtoWebhookSecret = await vaultConfig.get('LOGTO_WEBHOOK_SECRET', undefined, true);
  
  if (!logtoWebhookSecret || logtoWebhookSecret.trim() === '') {
    if (process.env.LOGTO_WEBHOOK_SECRET && process.env.LOGTO_WEBHOOK_SECRET.trim() !== '') {
      logtoWebhookSecret = process.env.LOGTO_WEBHOOK_SECRET;
    }
  }
  
  // Fallback: Try reading from shared Logto config file (for dev-cluster)
  let logtoM2mAppId: string | undefined;
  let logtoM2mAppSecret: string | undefined;
  let systemAdminApiKey: string | undefined;
  
  if (!logtoWebhookSecret || logtoWebhookSecret.trim() === '') {
    try {
      const fs = await import('fs');
      const sharedConfigPath = '/shared/.env.logto';
      
      if (fs.existsSync(sharedConfigPath)) {
        const configContent = fs.readFileSync(sharedConfigPath, 'utf-8');
        
        // Try multiple regex patterns to match the webhook secret
        const webhookPatterns = [
          /^LOGTO_WEBHOOK_SECRET=(.+)$/m,
          /^LOGTO_WEBHOOK_SECRET\s*=\s*(.+)$/m,
          /LOGTO_WEBHOOK_SECRET\s*=\s*([^\s]+)/,
        ];
        
        for (const pattern of webhookPatterns) {
          const webhookMatch = configContent.match(pattern);
          if (webhookMatch && webhookMatch[1]) {
            logtoWebhookSecret = webhookMatch[1].trim();
            break;
          }
        }
        
        // Load M2M credentials
        const m2mIdMatch = configContent.match(/^LOGTO_M2M_APP_ID=(.+)$/m);
        if (m2mIdMatch && m2mIdMatch[1]) {
          logtoM2mAppId = m2mIdMatch[1].trim();
        }
        
        const m2mSecretMatch = configContent.match(/^LOGTO_M2M_APP_SECRET=(.+)$/m);
        if (m2mSecretMatch && m2mSecretMatch[1]) {
          logtoM2mAppSecret = m2mSecretMatch[1].trim();
        }
        
        // Extract SYSTEM_ADMIN_API_KEY if present in shared config
        const apiKeyMatch = configContent.match(/^SYSTEM_ADMIN_API_KEY=(.+)$/m);
        if (apiKeyMatch && apiKeyMatch[1]) {
          systemAdminApiKey = apiKeyMatch[1].trim();
        }
      }
    } catch (error) {
      // Continue without shared config
    }
  }
  
  // Get Logto endpoint from Vault or env
  const logtoEndpoint = await vaultConfig.get('LOGTO_ENDPOINT', process.env.LOGTO_ENDPOINT || 'http://logto:3001');
  
  // Also try to get M2M credentials from Vault if not in shared file
  if (!logtoM2mAppId) {
    logtoM2mAppId = await vaultConfig.get('LOGTO_M2M_APP_ID', process.env.LOGTO_M2M_APP_ID, true);
  }
  if (!logtoM2mAppSecret) {
    logtoM2mAppSecret = await vaultConfig.get('LOGTO_M2M_APP_SECRET', process.env.LOGTO_M2M_APP_SECRET, true);
  }

  // Create DIDComm agent
  if (!config.dbPath || !config.kmsSecretKey) {
    throw new Error('Missing required configuration: dbPath or kmsSecretKey');
  }
  const agentWrapper = createDIDCommAgent({
    dbPath: config.dbPath,
    kmsSecretKey: config.kmsSecretKey,
  });

  await agentWrapper.ensureInitialized();

  // Create OVE Node
  const node = new OVENode({
    agentWrapper,
    port: config.port,
  });

  // Register Logto transformer
  await node.registerMiddleware('logto', logtoToStudioTransformer);

  // Load system admin credentials from Vault for Studio API authentication
  console.log('🔍 [studio-node] Loading system admin credentials from Vault...');
  
  if (!systemAdminApiKey) {
    console.log('🔍 [studio-node] Loading SYSTEM_ADMIN_API_KEY from Vault (secret=true)...');
    console.log('   → Expected path: kv/data/ove/config (Strategy 2: base path with fields)');
    systemAdminApiKey = await vaultConfig.get('SYSTEM_ADMIN_API_KEY', undefined, true);
    if (systemAdminApiKey) {
      console.log(`✅ [studio-node] SYSTEM_ADMIN_API_KEY found: ${systemAdminApiKey.substring(0, 8)}... (length: ${systemAdminApiKey.length})`);
      const source = vaultConfig.getSource('SYSTEM_ADMIN_API_KEY');
      console.log(`   → Source: ${source || 'unknown'}`);
    } else {
      console.warn('⚠️ [studio-node] SYSTEM_ADMIN_API_KEY not found in Vault');
      console.warn('   → Checked path: kv/data/ove/config (secret=true)');
      console.warn('   → Strategy 1: kv/data/ove/config/SYSTEM_ADMIN_API_KEY (with value field)');
      console.warn('   → Strategy 2: kv/data/ove/config (with SYSTEM_ADMIN_API_KEY field)');
    }
  } else {
    console.log(`✅ [studio-node] SYSTEM_ADMIN_API_KEY already loaded from shared config: ${systemAdminApiKey.substring(0, 8)}...`);
  }
  
  console.log('🔍 [studio-node] Loading SYSTEM_ADMIN_CUSTOMER_ID from Vault (secret=true)...');
  console.log('   → Expected path: kv/data/ove/config (Strategy 2: base path with fields)');
  const systemAdminCustomerId = await vaultConfig.get('SYSTEM_ADMIN_CUSTOMER_ID', undefined, true); // secret=true to read from base path, not public
  if (systemAdminCustomerId) {
    console.log(`✅ [studio-node] SYSTEM_ADMIN_CUSTOMER_ID found: ${systemAdminCustomerId}`);
    const source = vaultConfig.getSource('SYSTEM_ADMIN_CUSTOMER_ID');
    console.log(`   → Source: ${source || 'unknown'}`);
  } else {
    console.warn('⚠️ [studio-node] SYSTEM_ADMIN_CUSTOMER_ID not found in Vault');
    console.warn('   → Checked path: kv/data/ove/config (secret=true)');
    console.warn('   → Strategy 1: kv/data/ove/config/SYSTEM_ADMIN_CUSTOMER_ID (with value field)');
    console.warn('   → Strategy 2: kv/data/ove/config (with SYSTEM_ADMIN_CUSTOMER_ID field)');
  }
  
  if (!systemAdminApiKey || !systemAdminCustomerId) {
    console.warn('⚠️ [studio-node] System admin credentials not found');
    console.warn('   💡 Troubleshooting:');
    console.warn('   1. Check Vault is accessible: docker compose exec vault vault status');
    console.warn('   2. Verify keys exist: docker compose exec vault vault kv get kv/ove/config');
    console.warn('   3. Run fix script: cd tools/dev-cluster && ./scripts/fix-api-key.sh');
    console.warn('   4. Restart studio-node after fixing: docker compose restart studio-node');
  } else {
    console.log(`✅ [studio-node] Studio client configured with API key authentication (preferred)`);
    console.log(`✅ [studio-node] Studio client configured with system admin customer ID as default`);
    console.log(`   → API Key: ${systemAdminApiKey.substring(0, 8)}...`);
    console.log(`   → Customer ID: ${systemAdminCustomerId}`);
  }

  // Create Studio client (needed for handlers)
  const studioClient = new CheqdStudioClient({
    baseUrl: config.studioUrl,
    apiKey: systemAdminApiKey, // Use API key for authentication
    customerId: systemAdminCustomerId || '', // Default customer ID (can be overridden per-request)
  });

  // Register DIDComm message handlers
  const { createCredentialHandler } = await import('./handlers/credential-handler.js');
  const { createResourceHandler } = await import('./handlers/resource-handler.js');
  
  const credentialHandler = createCredentialHandler({
    studioClient,
    studioUrl: config.studioUrl,
  });
  
  const resourceHandler = createResourceHandler({
    studioClient,
    studioUrl: config.studioUrl,
  });

  await node.registerHandler('https://openverifiable.org/credential/issue/1.0/request', credentialHandler);
  await node.registerHandler('https://openverifiable.org/resource/create/1.0/request', resourceHandler);

  // Initialize node
  await node.initialize();

  // Setup Studio API proxy
  const app = express();
  
  // Parse JSON for all routes
  app.use(express.json({
    verify: (req: express.Request & { rawBody?: string }, res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  }));

  // Mount custom /webhooks/logto route
  // This ensures it takes precedence over OVENode's generic /webhooks/:transformer route
  // Use app.all to catch all HTTP methods, or be more explicit
  app.post('/webhooks/logto', async (req, res) => {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔔 [studio-node] CUSTOM LOGTO WEBHOOK HANDLER CALLED');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📥 Request Headers:');
    console.log(JSON.stringify(req.headers, null, 2));
    console.log('📦 Request Body (parsed):');
    console.log(JSON.stringify(req.body, null, 2));
    
    try {
      // Get the raw body that was captured by the middleware above
      const rawBody = (req as express.Request & { rawBody?: string }).rawBody;
      console.log('📝 Raw body captured:', rawBody ? `${rawBody.length} bytes` : 'not available');
      if (rawBody) {
        console.log('📝 Raw body preview:', rawBody.substring(0, 200));
      }
      
      // Ensure body is parsed JSON, not a Buffer
      let bodyToTransform = req.body;
      if (bodyToTransform && typeof bodyToTransform === 'object' && bodyToTransform.type === 'Buffer' && Array.isArray(bodyToTransform.data)) {
        // Body was incorrectly parsed as Buffer - parse it from the raw body
        console.warn('⚠️ Body was parsed as Buffer, re-parsing from raw body');
        bodyToTransform = JSON.parse(rawBody || '{}');
      }
      
      console.log('🔄 Transforming Logto payload...');
      console.log('📋 Body type:', typeof bodyToTransform);
      console.log('📋 Body keys:', typeof bodyToTransform === 'object' ? Object.keys(bodyToTransform) : 'N/A');
      const transformed = await logtoToStudioTransformer.transform(bodyToTransform);
      console.log('✅ Transformation successful:');
      console.log(JSON.stringify(transformed, null, 2));

      // Validate webhook secret is available before processing
      console.log(`🔍 [studio-node] Checking webhook secret availability...`);
      console.log(`   logtoWebhookSecret type: ${typeof logtoWebhookSecret}`);
      console.log(`   logtoWebhookSecret value: ${logtoWebhookSecret ? `${logtoWebhookSecret.substring(0, 8)}... (${logtoWebhookSecret.length} chars)` : 'undefined/null'}`);
      
      if (!logtoWebhookSecret || logtoWebhookSecret.trim() === '') {
        console.error('❌ [studio-node] LOGTO_WEBHOOK_SECRET not available - rejecting webhook');
        console.error('   Webhook secret is required to verify and re-sign the payload');
        console.error('   Check that /shared/.env.logto exists and contains LOGTO_WEBHOOK_SECRET');
        res.status(500).json({
          error: 'Webhook secret not configured. Cannot verify webhook signature.',
        });
        return;
      }
      
      console.log(`✅ [studio-node] Webhook secret available, proceeding with bootstrap...`);

      console.log('📤 Forwarding to Studio bootstrap endpoint...');
      // Preserve all request properties including headers
      await handleBootstrap(
        {
          ...req,
          body: transformed,
          rawBody,
          headers: req.headers, // Explicitly preserve headers
        } as unknown as express.Request,
        res,
        {
          studioUrl: config.studioUrl,
          studioClient,
          logtoWebhookSecret, // Pass the secret for re-signing
        }
      );
      console.log('✅ Bootstrap completed successfully');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    } catch (error: unknown) {
      console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.error('❌ ERROR processing Logto webhook:');
      console.error(error);
      console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  // Mount OVENode's Express app
  const nodeApp = (node as unknown as Record<string, unknown> & { app?: Express }).app;
  if (nodeApp) {
    app.use('/', nodeApp);
  } else {
    console.warn('⚠️ OVENode app not available');
  }

  // Setup generic HTTP proxy routes using ove-node middleware
  const proxyRouter = createHttpProxy({
    targetUrl: config.studioUrl,
    headerTransform: (req: express.Request) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      // Forward authorization header
      if (req.headers.authorization) {
        headers['Authorization'] = String(req.headers.authorization);
      }
      // Forward customer-id header (Studio-specific)
      if (req.headers['customer-id']) {
        headers['customer-id'] = String(req.headers['customer-id']);
      }
      return headers;
    },
    customHandlers: new Map([
      // Custom handler for bootstrap endpoint
      ['/account/bootstrap', async (req: express.Request, res: express.Response) => {
        const transformed = await logtoToStudioTransformer.transform(req.body);
        await handleBootstrap(
          { ...req, body: transformed } as express.Request,
          res,
          { 
            studioUrl: config.studioUrl, 
            studioClient, 
            logtoWebhookSecret,
            logtoEndpoint,
            logtoM2mAppId,
            logtoM2mAppSecret,
          }
        );
      }],
    ]),
  });

  // Mount all Studio API routes under their respective paths
  app.use('/account', proxyRouter);
  app.use('/credential', proxyRouter);
  app.use('/did', proxyRouter);
  app.use('/key', proxyRouter);
  app.use('/resource', proxyRouter);
  app.use('/presentation', proxyRouter);
  app.use('/credential-status', proxyRouter);

  // Health check using ove-node middleware
  const healthHandler = createHealthCheck({
    includeDid: true,
    getDid: () => node.getDid(),
  });
  app.get('/health', healthHandler);

  // Start Express server
  app.listen(config.port, () => {
    console.log(`✅ Studio Node ready`);
    console.log(`   HTTP: http://localhost:${config.port}`);
    console.log(`   DIDComm: http://localhost:${config.port}/didcomm`);
    console.log(`   Webhooks: http://localhost:${config.port}/webhooks/logto`);
    console.log(`   Health: http://localhost:${config.port}/health`);
  });
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

