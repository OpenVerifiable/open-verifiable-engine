import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { BasicMessageEventTypes, BasicMessageRole } from '@credo-ts/core';
import { initializeConfig, getConfig, ConfigKeys } from './config.js';

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Initialize Vault configuration manager (with .env fallback for development)
await initializeConfig();
console.log('✅ Configuration manager initialized');

// Helper to get config with fallback (for backward compatibility during migration)
async function cfg(key: string, defaultValue?: string): Promise<string> {
  const value = await getConfig(key, defaultValue, false);
  // Also set in process.env for libraries that expect it
  if (value) {
    process.env[key] = value;
  }
  return value || defaultValue || '';
}

/**
 * Read ngrok authtoken from Vault, environment, or config file
 */
async function getNgrokAuthtoken(): Promise<string | null> {
  // Check Vault/config manager first
  const vaultToken = await getConfig(ConfigKeys.NGROK_AUTHTOKEN, undefined, true);
  if (vaultToken) {
    return vaultToken.trim();
  }
  
  // Check environment variable (may be set by system or previous config load)
  if (process.env.NGROK_AUTHTOKEN) {
    return process.env.NGROK_AUTHTOKEN.trim();
  }

  // Try to read from ngrok config file
  const home = homedir();
  const configPaths = [
    join(home, '.config', 'ngrok', 'ngrok.yml'),
    join(home, '.ngrok2', 'ngrok.yml'),
    join(home, '.ngrok', 'ngrok.yml'),
  ];

  for (const configPath of configPaths) {
    if (existsSync(configPath)) {
      try {
        const content = readFileSync(configPath, 'utf-8');
        // Parse YAML-like format - look for authtoken line
        // Handle both "authtoken: value" and "authtoken:value" formats
        const lines = content.split('\n');
        for (const line of lines) {
          // Match "authtoken: value" or "authtoken:value" (with or without quotes)
          const match = line.match(/^authtoken:\s*['"]?([^'"]+)['"]?\s*$/);
          if (match) {
            return match[1].trim();
          }
          // Also try without quotes
          const match2 = line.match(/^authtoken:\s*(.+)$/);
          if (match2) {
            return match2[1].trim();
          }
        }
      } catch (error) {
        // Ignore errors reading config file
      }
    }
  }

  return null;
}

// Start ngrok tunnels in dev mode if OVE_PUBLIC_ENDPOINT is not set
let ngrokTunnel: any = null;
let ngrokFrontendTunnel: any = null;
let ngrokS3Tunnel: any = null;
let ngrokLogtoTunnel: any = null;
const nodeEnv = await cfg(ConfigKeys.NODE_ENV, 'development');
const publicEndpoint = await cfg(ConfigKeys.OVE_PUBLIC_ENDPOINT, '');

if (nodeEnv !== 'production' && !publicEndpoint) {
  try {
    console.log('🔄 Starting ngrok tunnels...');
    const ngrok = await import('@ngrok/ngrok');
    
    // Get authtoken from Vault, env var, or config file
    const authtoken = await getNgrokAuthtoken();
    if (!authtoken) {
      // Debug: Check if env var is set but empty
      console.log(`   Debug: NGROK_AUTHTOKEN env var is: ${process.env.NGROK_AUTHTOKEN ? 'set (length: ' + process.env.NGROK_AUTHTOKEN.length + ')' : 'not set'}`);
      throw new Error('NGROK_AUTHTOKEN not found. Set it in Vault (kv/ove/config/NGROK_AUTHTOKEN) or as an environment variable');
    }
    
    console.log(`   Using ngrok authtoken (length: ${authtoken.length})`);
    
    // Start backend tunnel (port 3000)
    try {
      console.log('   🔌 Starting backend tunnel (port 3000)...');
      const backendOptions: any = { 
        addr: 3000,
        authtoken: authtoken,
      };

      // Use static domain if provided for backend
      const ngrokDomain = await cfg(ConfigKeys.NGROK_DOMAIN, '');
      if (ngrokDomain) {
        backendOptions.domain = ngrokDomain;
        console.log(`   Using static ngrok domain: ${ngrokDomain}`);
      }

      ngrokTunnel = await ngrok.connect(backendOptions);
      const backendUrl = ngrokTunnel.url();
      process.env.OVE_PUBLIC_ENDPOINT = backendUrl;
      console.log(`   ✅ Backend tunnel: ${backendUrl}`);
    } catch (backendError: any) {
      console.error('   ❌ Failed to start backend tunnel:', backendError?.message || backendError);
      throw backendError;
    }
    
    // Start frontend tunnel (port 5173) - only if not disabled
    const tunnelFrontend = await cfg('NGROK_TUNNEL_FRONTEND', 'true');
    if (tunnelFrontend !== 'false') {
      try {
        console.log('   🔌 Starting frontend tunnel (port 5173)...');
        const frontendOptions: any = { 
          addr: 5173,
          authtoken: authtoken,
        };

        // Don't use static domain for frontend (use random domain)
        // If user wants static frontend domain, they can set NGROK_FRONTEND_DOMAIN
        const frontendDomain = await cfg(ConfigKeys.NGROK_FRONTEND_DOMAIN, '');
        if (frontendDomain) {
          frontendOptions.domain = frontendDomain;
          console.log(`   Using static frontend ngrok domain: ${frontendDomain}`);
        }

        ngrokFrontendTunnel = await ngrok.connect(frontendOptions);
        const frontendUrl = ngrokFrontendTunnel.url();
        console.log(`   ✅ Frontend tunnel: ${frontendUrl}`);
        
        // Write frontend ngrok URL to .env.local
        try {
          const { writeFileSync, readFileSync, existsSync } = await import('fs');
          const { join } = await import('path');
          const frontendEnvFile = join(__dirname, '../../put-web/.env.local');
          
          // Read existing .env.local or create new content
          let envContent = '';
          if (existsSync(frontendEnvFile)) {
            envContent = readFileSync(frontendEnvFile, 'utf-8');
            // Remove existing VITE_API_URL and VITE_PUBLIC_URL if present
            envContent = envContent.replace(/^VITE_API_URL=.*$/m, '');
            envContent = envContent.replace(/^VITE_PUBLIC_URL=.*$/m, '');
          }
          
          // Add backend URL for API calls and frontend URL for public access
          const backendUrl = ngrokTunnel.url();
          envContent += `\nVITE_API_URL=${backendUrl}\n`;
          envContent += `VITE_PUBLIC_URL=${frontendUrl}\n`;
          
          // Add Logto endpoint if tunnel is available
          if (ngrokLogtoTunnel) {
            const logtoUrl = ngrokLogtoTunnel.url();
            envContent = envContent.replace(/^VITE_LOGTO_ENDPOINT=.*$/m, '');
            envContent += `\nVITE_LOGTO_ENDPOINT=${logtoUrl}\n`;
          }
          
          writeFileSync(frontendEnvFile, envContent.trim() + '\n', 'utf-8');
          console.log(`   📝 URLs written to frontend .env.local`);
          console.log(`      VITE_API_URL=${backendUrl}`);
          console.log(`      VITE_PUBLIC_URL=${frontendUrl}`);
          if (ngrokLogtoTunnel) {
            console.log(`      VITE_LOGTO_ENDPOINT=${ngrokLogtoTunnel.url()}`);
          }
        } catch (err) {
          console.warn('   ⚠️  Could not write frontend .env.local:', err);
        }
      } catch (frontendError: any) {
        // Frontend tunnel failure is not critical - log and continue
        console.warn('   ⚠️  Failed to start frontend tunnel:', frontendError?.message || frontendError);
        console.warn('   💡 Frontend will only be accessible on localhost:5173');
        console.warn('   💡 To retry: Set NGROK_TUNNEL_FRONTEND=true and restart');
        
        // Still write backend URL even if frontend tunnel failed
        try {
          const { writeFileSync, readFileSync, existsSync } = await import('fs');
          const { join } = await import('path');
          const frontendEnvFile = join(__dirname, '../../put-web/.env.local');
          
          let envContent = '';
          if (existsSync(frontendEnvFile)) {
            envContent = readFileSync(frontendEnvFile, 'utf-8');
            envContent = envContent.replace(/^VITE_API_URL=.*$/m, '');
          }
          
          const backendUrl = ngrokTunnel.url();
          envContent += `\nVITE_API_URL=${backendUrl}\n`;
          
          // Add Logto endpoint if tunnel is available
          if (ngrokLogtoTunnel) {
            const logtoUrl = ngrokLogtoTunnel.url();
            envContent = envContent.replace(/^VITE_LOGTO_ENDPOINT=.*$/m, '');
            envContent += `\nVITE_LOGTO_ENDPOINT=${logtoUrl}\n`;
          }
          
          writeFileSync(frontendEnvFile, envContent.trim() + '\n', 'utf-8');
          console.log(`   📝 Backend URL written to frontend .env.local: ${backendUrl}`);
          if (ngrokLogtoTunnel) {
            console.log(`      VITE_LOGTO_ENDPOINT=${ngrokLogtoTunnel.url()}`);
          }
        } catch (err) {
          // Ignore
        }
      }
    } else {
      // Frontend tunneling disabled, just write backend URL
      try {
        const { writeFileSync, readFileSync, existsSync } = await import('fs');
        const { join } = await import('path');
        const frontendEnvFile = join(__dirname, '../../put-web/.env.local');
        
        let envContent = '';
        if (existsSync(frontendEnvFile)) {
          envContent = readFileSync(frontendEnvFile, 'utf-8');
          envContent = envContent.replace(/^VITE_API_URL=.*$/m, '');
        }
        
        const backendUrl = ngrokTunnel.url();
        envContent += `\nVITE_API_URL=${backendUrl}\n`;
        
        // Add Logto endpoint if tunnel is available
        if (ngrokLogtoTunnel) {
          const logtoUrl = ngrokLogtoTunnel.url();
          envContent = envContent.replace(/^VITE_LOGTO_ENDPOINT=.*$/m, '');
          envContent += `\nVITE_LOGTO_ENDPOINT=${logtoUrl}\n`;
        }
        
        writeFileSync(frontendEnvFile, envContent.trim() + '\n', 'utf-8');
        console.log(`   📝 Backend URL written to frontend .env.local: ${backendUrl}`);
        if (ngrokLogtoTunnel) {
          console.log(`      VITE_LOGTO_ENDPOINT=${ngrokLogtoTunnel.url()}`);
        }
      } catch (err) {
        console.warn('   ⚠️  Could not write frontend .env.local:', err);
      }
    }
    
    // Start S3/MinIO tunnel (port 8333) - optional, controlled by env var
    const tunnelS3 = await cfg('NGROK_TUNNEL_S3', 'true');
    if (tunnelS3 !== 'false') {
      try {
        console.log('   🔌 Starting S3/MinIO tunnel (port 8333)...');
        const s3Options: any = {
          addr: 8333,
          authtoken: authtoken,
        };
        
        const s3Domain = await cfg('NGROK_S3_DOMAIN', '');
        if (s3Domain) {
          s3Options.domain = s3Domain;
          console.log(`   Using static S3 ngrok domain: ${s3Domain}`);
        }
        
        ngrokS3Tunnel = await ngrok.connect(s3Options);
        const s3Url = ngrokS3Tunnel.url();
        process.env.OVE_S3_ENDPOINT = s3Url;
        console.log(`   ✅ S3/MinIO tunnel: ${s3Url}`);
        console.log(`   📝 OVE_S3_ENDPOINT set to: ${s3Url}`);
      } catch (s3Error: any) {
        console.warn('   ⚠️  Failed to start S3 tunnel:', s3Error?.message || s3Error);
        console.warn('   💡 S3 will use localhost:8333 (may not work through ngrok)');
      }
    }
    
    // Start Logto OIDC tunnel (port 3001) - optional, controlled by env var
    const tunnelLogto = await cfg('NGROK_TUNNEL_LOGTO', 'true');
    if (tunnelLogto !== 'false') {
      try {
        console.log('   🔌 Starting Logto OIDC tunnel (port 3001)...');
        const logtoOptions: any = {
          addr: 3001,
          authtoken: authtoken,
        };
        
        const logtoDomain = await cfg('NGROK_LOGTO_DOMAIN', '');
        if (logtoDomain) {
          logtoOptions.domain = logtoDomain;
          console.log(`   Using static Logto ngrok domain: ${logtoDomain}`);
        }
        
        ngrokLogtoTunnel = await ngrok.connect(logtoOptions);
        const logtoUrl = ngrokLogtoTunnel.url();
        console.log(`   ✅ Logto OIDC tunnel: ${logtoUrl}`);
        
        // Update frontend .env.local with Logto URL
        try {
          const { writeFileSync, readFileSync, existsSync } = await import('fs');
          const { join } = await import('path');
          const frontendEnvFile = join(__dirname, '../../put-web/.env.local');
          
          let envContent = '';
          if (existsSync(frontendEnvFile)) {
            envContent = readFileSync(frontendEnvFile, 'utf-8');
          }
          
          envContent = envContent.replace(/^VITE_LOGTO_ENDPOINT=.*$/m, '');
          envContent += `\nVITE_LOGTO_ENDPOINT=${logtoUrl}\n`;
          writeFileSync(frontendEnvFile, envContent.trim() + '\n', 'utf-8');
          console.log(`   📝 VITE_LOGTO_ENDPOINT written to frontend .env.local: ${logtoUrl}`);
        } catch (err) {
          console.warn('   ⚠️  Could not write Logto URL to frontend .env.local:', err);
        }
      } catch (logtoError: any) {
        console.warn('   ⚠️  Failed to start Logto tunnel:', logtoError?.message || logtoError);
        console.warn('   💡 Logto will use localhost:3001 (may not work through ngrok)');
      }
    }
    
    const backendUrl = ngrokTunnel.url();
    console.log(`✅ ngrok tunnels established:`);
    console.log(`   Backend API:  ${backendUrl}`);
    console.log(`   Swagger Docs: ${backendUrl}/docs`);
    if (ngrokFrontendTunnel) {
      console.log(`   Frontend UI:  ${ngrokFrontendTunnel.url()}`);
    }
    if (ngrokS3Tunnel) {
      console.log(`   S3/MinIO:     ${ngrokS3Tunnel.url()}`);
    }
    if (ngrokLogtoTunnel) {
      console.log(`   Logto OIDC:   ${ngrokLogtoTunnel.url()}`);
    }
    console.log(`   OVE_PUBLIC_ENDPOINT set to: ${backendUrl}`);
    if (ngrokS3Tunnel) {
      console.log(`   OVE_S3_ENDPOINT set to: ${ngrokS3Tunnel.url()}`);
    }
    console.log(`   ⚠️  IMPORTANT: Free ngrok accounts show a browser warning page.`);
    console.log(`   ⚠️  Clients must add header: 'ngrok-skip-browser-warning': 'true'`);
    console.log(`   📚 Public API Docs: ${backendUrl}/docs`);
  } catch (error: any) {
    console.error('❌ Failed to start ngrok:', error?.message || error);
    
    // Provide specific guidance for existing tunnel error
    if (error?.message?.includes('already online') || error?.error_code === 'ERR_NGROK_334') {
      console.log('   ℹ️  Another ngrok tunnel is already running (likely for the frontend).');
      console.log('   💡 Solutions:');
      console.log('      1. Stop the frontend ngrok, restart backend, then start frontend with: ngrok http 5173 --pooling-enabled');
      console.log('      2. Or manually start backend ngrok with: ngrok http 3000 --pooling-enabled');
      console.log('   📝 Backend will continue on localhost. API will be accessible at http://localhost:3000');
    } else {
      console.log('   Continuing with localhost (mobile devices will not be able to connect)');
      const authtoken = getNgrokAuthtoken();
      if (!authtoken) {
        console.log('   💡 To use ngrok:');
        console.log('   1. Get a free authtoken from https://dashboard.ngrok.com/get-started/your-authtoken');
        console.log('   2. Either:');
        console.log('      - Run: ngrok config add-authtoken YOUR_TOKEN');
        console.log('      - Or set: export NGROK_AUTHTOKEN=your_token_here');
        console.log('   3. Restart the server');
      } else {
        console.log('   ⚠️  Authtoken found but ngrok connection failed. Check your ngrok account status.');
      }
    }
  }
}

import Fastify, { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import cors from '@fastify/cors';
import { DataSource } from 'typeorm';
import { Entities } from '@veramo/data-store';
import { Engine } from '@ove/engine-core';
import { S3Adapter, PostgresAdapter } from '@ove/storage';
import { validateMimeType, DEFAULT_MAX_FILE_SIZE } from './middleware/validation.js';
import { errorHandler } from './middleware/errorHandler.js';
import { DIDCommService } from './services/didcomm-service.js';
import { didcommAuthMiddleware, packDIDCommResponse } from './middleware/didcomm.js';
import { handleRelationshipInit, isRelationshipMessage } from './middleware/relationship.js';
import { RelationshipCleanupJob } from './jobs/cleanup-relationships.js';
import { registerSchemaRoutes } from './routes/schemas.js';
import { registerRegistryRoutes } from './routes/registries.js';
import { registerAPIRoutes } from './routes/api.js';
import { RegistryService } from '@ove/storage';
import { SchemaRegistry } from '@ove/schemas';
import { Readable } from 'stream';
import { createHash } from 'crypto';
import {
  IngestRequestMessageSchema,
  VerifyRequestMessageSchema,
} from '@ove/schemas';

const fastify = Fastify({ logger: true });

// Register Global Logging Hooks (Debug)
fastify.addHook('onRequest', async (req) => {
  fastify.log.info(`➡️ [REQ] ${req.method} ${req.url}`);
});

fastify.addHook('onResponse', async (req, reply) => {
  fastify.log.info(`⬅️ [RES] ${req.method} ${req.url} → ${reply.statusCode} (${reply.elapsedTime}ms)`);
});

// 404 Handler
fastify.setNotFoundHandler((req, reply) => {
  fastify.log.warn(`❌ [404] No route found: ${req.method} ${req.url}`);
  reply.status(404).send({ error: 'Not Found', message: `Route ${req.method}:${req.url} not found` });
});

// Register CORS - allow localhost and ngrok domains
const corsOrigins = [
  'http://localhost:5173',
  'http://put.localhost',
  // Allow all ngrok domains (free and paid)
  /^https?:\/\/.*\.ngrok-free\.(app|dev)$/,
  /^https?:\/\/.*\.ngrok\.(io|app)$/,
  // Allow the frontend ngrok URL if set
  ...(process.env.VITE_PUBLIC_URL ? [process.env.VITE_PUBLIC_URL] : [])
];

await fastify.register(cors, {
  origin: corsOrigins,
  credentials: true
});

// Register Swagger with dynamic server URLs
// Get public endpoint (already loaded above, but ensure it's set)
const finalPublicEndpoint = publicEndpoint || 'http://localhost:3000';
process.env.OVE_PUBLIC_ENDPOINT = finalPublicEndpoint;
const swaggerServers: Array<{ url: string; description: string }> = [
  { url: finalPublicEndpoint, description: 'Public API (via ngrok)' },
  { url: 'http://localhost:3000', description: 'Local Development' }
];

// If we have a custom swagger domain, add it
const swaggerPublicUrl = await cfg('SWAGGER_PUBLIC_URL', '');
if (swaggerPublicUrl) {
  swaggerServers.unshift({ url: swaggerPublicUrl, description: 'Public Swagger Documentation' });
}

const engineName = await cfg(ConfigKeys.OVE_ENGINE_NAME, 'Open Verifiable Engine');

await fastify.register(swagger, {
  openapi: {
    info: {
      title: `${engineName} API`,
      description: `
# ${engineName} API

A comprehensive API for evidence ingestion, verification, and Proof-of-Upload (PoU) credential generation.

## Features

- **Evidence Ingestion**: Upload and store digital assets with C2PA manifest support
- **Verification**: Verify asset integrity and retrieve metadata
- **Verifiable Credentials**: Generate Proof-of-Upload credentials anchored on cheqd
- **Trust Registries**: Manage schema and registry configurations
- **DIDComm**: Secure messaging and credential exchange
- **API Keys**: VP-based API key authentication
- **Multi-tenancy**: Tenant management and access control

## Authentication

The API supports multiple authentication methods:
- **VP-based API Keys**: Verifiable Presentation containing API key credential
- **Studio API Keys**: Traditional API keys for cheqd Studio integration
- **JWT**: JSON Web Tokens for session-based auth

## Base URL

The API is accessible at: \`${publicEndpoint}\`

## OpenAPI Specification

- **JSON**: \`/api/v1/api/spec\`
- **YAML**: \`/api/v1/api/spec.yaml\`
- **Interactive Docs**: \`/docs\`
      `.trim(),
      version: '0.1.0',
      contact: {
        name: engineName,
        url: 'https://github.com/OpenVerifiable/open-verifiable-engine'
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT'
      }
    },
    servers: swaggerServers,
    tags: [
      { name: 'ingestion', description: 'Asset upload and ingestion endpoints' },
      { name: 'verification', description: 'Asset verification and retrieval endpoints' },
      { name: 'registries', description: 'Trust registry and schema management' },
      { name: 'api', description: 'API metadata, identity, and OpenAPI specification' },
      { name: 'credentials', description: 'Credential offers and verifiable credentials' },
      { name: 'signing', description: 'C2PA signing and manifest generation' },
      { name: 'connect', description: 'Aries connection invitations and DIDComm' },
      { name: 'didcomm', description: 'DIDComm secure messaging endpoints' },
      { name: 'api-keys', description: 'API key management and authentication' },
      { name: 'tenants', description: 'Multi-tenant organization management' },
      { name: 'trust-frameworks', description: 'Trust framework configuration' },
      { name: 'branding', description: 'Branding and customization' },
      { name: 'schemas', description: 'Credential schema management' }
    ],
    components: {
      securitySchemes: {
        VP_API_KEY: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'VP',
          description: 'Verifiable Presentation containing API key credential'
        },
        StudioAPIKey: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Studio API key for cheqd integration'
        },
        JWT: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'JSON Web Token for session authentication'
        }
      }
    }
  }
});

await fastify.register(swaggerUi, {
  routePrefix: '/docs',
  uiConfig: {
    docExpansion: 'list',
    deepLinking: true,
    filter: true,
    showExtensions: true,
    showCommonExtensions: true,
    tryItOutEnabled: true
  },
  staticCSP: true,
  transformStaticCSP: (header: string) => header
});

// Register error handler
fastify.setErrorHandler(errorHandler);

// Register multipart with size limits
fastify.register(multipart, {
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE_BYTES || String(DEFAULT_MAX_FILE_SIZE))
  }
});

// Add content-type parser for DIDComm messages
// Pass as raw string so Credo can verify signatures/structure if needed
fastify.addContentTypeParser(
  ['application/didcomm-encrypted+json', 'application/ssi-agent-wire', 'application/didcomm-envelope-enc'],
  { parseAs: 'string' },
  (req, body, done) => {
    done(null, body as string);
  }
);

// Add content-type parser for DIDComm envelope (binary/buffer)
// REMOVED: Handled by the main parser as string now
// fastify.addContentTypeParser(
//   'application/didcomm-envelope-enc',
//   { parseAs: 'buffer' },
//   (request, body, done) => {
//     // body is a Buffer; we keep it as-is and decode later
//     done(null, body);
//   }
// );

// Initialize Adapters
const s3Config = {
  endpoint: await cfg(ConfigKeys.OVE_S3_ENDPOINT, 'http://localhost:8333'),
  region: 'us-east-1',
  accessKeyId: await cfg(ConfigKeys.OVE_S3_ACCESS_KEY, 'minioadmin'),
  secretAccessKey: await cfg(ConfigKeys.OVE_S3_SECRET_KEY, 'minioadmin', true),
  bucket: await cfg(ConfigKeys.OVE_S3_BUCKET, 'uploads')
};
const s3 = new S3Adapter(s3Config);

// Initialize S3 bucket if it doesn't exist
await s3.init();

const dbUrl = await cfg(ConfigKeys.OVE_DB_URL, 'postgres://postgres:password@localhost:5432/originvault', true);
const db = new PostgresAdapter(dbUrl);

// Initialize database schema
await db.init();

// Create TypeORM DataSource for DIDComm (shares same Postgres connection)
const dbConnection = new DataSource({
  type: 'postgres',
  url: dbUrl, // Reuse the same URL from above
  entities: Entities,
  synchronize: true, // Auto-create Veramo schema
  dropSchema: false,  // Don't wipe existing data
  logging: false,
});

// Initialize DataSource
await dbConnection.initialize();

    // Initialize Credo agent for VP-based API keys (if configured)
    let vpVerifier: import('@openverifiable/open-verifiable-id-sdk').CredoIssuer | undefined;
    let credoAgent: any | undefined; // Use 'any' or correct type if imported
    const kmsSecretKey = await cfg(ConfigKeys.OVE_KMS_SECRET_KEY, '') || await cfg(ConfigKeys.ENCRYPTION_KEY, '', true) || '';
    const apiKeyCredDefId = await cfg(ConfigKeys.API_KEY_CRED_DEF_ID, '');

    if (kmsSecretKey) {
      try {
        const { createCredoAgent, CredoIssuer } = await import('@openverifiable/open-verifiable-id-sdk');
        const credoEngineName = await cfg(ConfigKeys.OVE_ENGINE_NAME, 'OVE-Engine');
        // Use SQLite for wallet in dev mode to avoid Postgres wallet provisioning issues
        // The wallet data is internal to the agent anyway
        credoAgent = await createCredoAgent({
          // dbConnection, // Commented out to force SQLite fallback
          kmsSecretKey,
          walletId: 'ove_wallet_sqlite',
          label: credoEngineName,
          endpoint: finalPublicEndpoint,
        } as any); // Cast to any to bypass strict type check if interface requires dbConnection (it shouldn't)
        
        // Initialize VP verifier if we have cred def ID
        if (apiKeyCredDefId) {
          vpVerifier = new CredoIssuer(credoAgent, apiKeyCredDefId);
          fastify.log.info('Credo agent initialized for VP-based API keys');
        } else {
          fastify.log.info('Credo agent initialized (VP-based API keys disabled - missing cred def ID)');
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorStack = error instanceof Error ? error.stack : undefined;
        fastify.log.warn('Failed to initialize Credo agent:');
        fastify.log.warn(`Error: ${errorMessage}`);
        if (errorStack) {
          fastify.log.warn(`Stack: ${errorStack}`);
        }
      }
    } else {
      fastify.log.info('Credo agent not initialized (encryption key not set)');
    }

    // Initialize Engine with Studio config (only if URL provided)
    // Move engine init here to pass credoAgent
    const engine = new Engine(s3, db, {
      cheqdStudioUrl: await cfg(ConfigKeys.CHEQD_STUDIO_URL, ''), // Falls back to LocalSigner if not set
      encryptionKey: await cfg(ConfigKeys.ENCRYPTION_KEY, '', true), // Optional for dev
      credoAgent: credoAgent,
      pouCredentialDefinitionId: await cfg(ConfigKeys.POU_CRED_DEF_ID, '')
    });

    // Check Python and c2pie availability for PDF signing
    const { checkPythonAndC2pie } = await import('@ove/c2pa');
    const pythonPath = await cfg(ConfigKeys.OVE_PYTHON_PATH, 'python3');
    const pythonCheck = await checkPythonAndC2pie(pythonPath);
    
    if (pythonCheck.pythonAvailable && pythonCheck.c2pieInstalled) {
      fastify.log.info(`✅ [PDF Signing] Available: Python ${pythonPath} with c2pie installed`);
    } else {
      // Log prominent warning about PDF signing unavailability
      fastify.log.warn('');
      fastify.log.warn('═══════════════════════════════════════════════════════════════');
      fastify.log.warn('⚠️  PDF SIGNING UNAVAILABLE');
      fastify.log.warn('═══════════════════════════════════════════════════════════════');
      if (!pythonCheck.pythonAvailable) {
        fastify.log.warn(`   Python 3 not found at "${pythonPath}"`);
        fastify.log.warn(`   → Install Python 3 or set OVE_PYTHON_PATH environment variable`);
      } else if (!pythonCheck.c2pieInstalled) {
        fastify.log.warn(`   c2pie Python library is not installed`);
        fastify.log.warn(`   → Install with: pip install c2pie`);
      }
      if (pythonCheck.error) {
        fastify.log.warn(`   Details: ${pythonCheck.error}`);
      }
      fastify.log.warn('   PDF files can still be uploaded and verified, but cannot be signed.');
      fastify.log.warn('═══════════════════════════════════════════════════════════════');
      fastify.log.warn('');
    }

// Initialize DIDComm service with shared Postgres connection
// MOVED UP: Must be initialized before RelationshipCleanupJob
const didcommService = new DIDCommService(dbConnection);
const { manager: didcommManager, serviceDid } = await didcommService.initialize();
const veramoAgent = didcommService.getAgent(); // Get Veramo agent for direct unpacking
fastify.log.info(`DIDComm service initialized with DID: ${serviceDid}`);

// Start relationship cleanup job
const cleanupJob = new RelationshipCleanupJob(didcommManager, {
  inactiveDays: parseInt(await cfg(ConfigKeys.DIDCOMM_CLEANUP_DAYS, '30')),
  enabled: (await cfg(ConfigKeys.DIDCOMM_CLEANUP_ENABLED, 'true')) !== 'false',
  intervalMs: parseInt(await cfg(ConfigKeys.DIDCOMM_CLEANUP_INTERVAL_MS, String(24 * 60 * 60 * 1000))),
});
cleanupJob.start();

// Register tenant routes
import { registerTenantRoutes } from './routes/tenants.js';
await registerTenantRoutes(fastify, db);

// Register API key routes
import { registerAPIKeyRoutes } from './routes/api-keys.js';
await registerAPIKeyRoutes(fastify, db, dbConnection, didcommManager);

// Register trust framework routes
import { registerTrustFrameworkRoutes } from './routes/trust-frameworks.js';
await registerTrustFrameworkRoutes(fastify, db);

// Register tenant membership routes
import { registerTenantMembershipRoutes } from './routes/tenant-membership.js';
await registerTenantMembershipRoutes(fastify, db, veramoAgent, dbConnection);

// Register branding routes
import { registerBrandingRoutes } from './routes/branding.js';
await registerBrandingRoutes(fastify, db);

// Register evidence routes
import { registerEvidenceRoutes } from './routes/evidence.js';
await registerEvidenceRoutes(fastify, engine, db);

// Initialize and register schema registry routes
const schemaRegistry = new SchemaRegistry();
await schemaRegistry.loadSchemas();
await registerSchemaRoutes(fastify, schemaRegistry);

// Initialize and register registry management routes
const registryService = new RegistryService(db.getPool());
await registerRegistryRoutes(fastify, registryService);

/**
 * Get issuer DID for anchoring proofs
 * Priority:
 * 1. TEST_ISSUER_DID from .ove-config.json (set by ove-init)
 * 2. TEST_ISSUER_DID from environment variables
 * 3. OVE_SERVICE_DID from environment variables
 * 4. CHEQD_DID from environment variables
 * 5. serviceDid from DIDComm service (fallback)
 */
async function getIssuerDid(serviceDid: string, logger: any): Promise<string> {
  // Check .ove-config.json at engine root
  const engineRoot = resolve(__dirname, '../../../');
  const configPath = join(engineRoot, '.ove-config.json');
  
  if (existsSync(configPath)) {
    try {
      const configContent = readFileSync(configPath, 'utf-8');
      const config = JSON.parse(configContent);
      if (config.issuerDid) {
        logger.info(`✅ Using issuer DID from .ove-config.json: ${config.issuerDid}`);
        return config.issuerDid;
      }
    } catch (error) {
      logger.warn(`⚠️ Failed to read .ove-config.json: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  // Check Vault/config (in priority order)
  const testIssuerDid = await cfg(ConfigKeys.TEST_ISSUER_DID, '');
  const oveServiceDid = await cfg(ConfigKeys.OVE_SERVICE_DID, '');
  const cheqdDid = await cfg(ConfigKeys.CHEQD_DID, '');
  const issuerDid = testIssuerDid || oveServiceDid || cheqdDid;
  
  if (issuerDid) {
    logger.info(`✅ Using issuer DID from configuration: ${issuerDid}`);
    return issuerDid;
  }
  
  // Fall back to serviceDid from DIDComm service
  logger.info(`ℹ️ Using serviceDid as issuer DID: ${serviceDid}`);
  return serviceDid;
}

// Auto-detect Studio service if not explicitly configured
async function detectStudioUrl(): Promise<string | null> {
  // If explicitly set in Vault/config, use it
  const studioUrl = await cfg(ConfigKeys.CHEQD_STUDIO_URL, '');
  if (studioUrl) {
    return studioUrl;
  }

  // Try common dev cluster URLs
  const candidateUrls = [
    'http://localhost:3003',  // Dev cluster default
    'http://studio:3000',      // Docker network name
    'http://127.0.0.1:3003',   // Alternative localhost
  ];

  for (const url of candidateUrls) {
    try {
      // Try to reach Studio's health endpoint
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 second timeout
      
      const response = await fetch(`${url}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (response.ok) {
        fastify.log.info(`🔍 Auto-detected Cheqd Studio at ${url}`);
        return url;
      } else {
        // Fallback check for wiki (if health check fails but service is up)
        const wikiRes = await fetch(`${url}/wiki`, { method: 'GET', signal: AbortSignal.timeout(1000) });
        if (wikiRes.status === 400 || wikiRes.ok) {
           // 400 means service is up but auth failed, which is enough to confirm existence
           fastify.log.info(`🔍 Auto-detected Cheqd Studio at ${url} (via wiki endpoint)`);
           return url;
        }
      }
    } catch (error) {
      // Continue to next candidate
      continue;
    }
  }

  return null;
}

// Initialize and register API metadata routes
let studioClient: import('@ove/studio-client').CheqdStudioClient | undefined;
const studioUrl = await detectStudioUrl();
if (studioUrl) {
  const { CheqdStudioClient } = await import('@ove/studio-client');
  const studioApiKey = await cfg(ConfigKeys.CHEQD_STUDIO_API_KEY, '', true);
  const studioCustomerId = await cfg(ConfigKeys.CHEQD_STUDIO_CUSTOMER_ID, '');
  const studioAccessToken = await cfg(ConfigKeys.CHEQD_STUDIO_ACCESS_TOKEN, '', true);
  const studioTokenEndpoint = await cfg(ConfigKeys.CHEQD_STUDIO_TOKEN_ENDPOINT, '');
  const studioClientId = await cfg(ConfigKeys.CHEQD_STUDIO_CLIENT_ID, '', true);
  const studioClientSecret = await cfg(ConfigKeys.CHEQD_STUDIO_CLIENT_SECRET, '', true);
  
  studioClient = new CheqdStudioClient({ 
    baseUrl: studioUrl,
    apiKey: studioApiKey,
    customerId: studioCustomerId, // Customer ID from Vault/env (can be overridden per-request)
    accessToken: studioAccessToken, // Optional: Bearer token
    getAccessToken: studioTokenEndpoint ? async () => {
      // If token endpoint is configured, fetch token dynamically
      const response = await fetch(studioTokenEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: studioClientId || '',
          client_secret: studioClientSecret || ''
        })
      });
      const data = await response.json();
      return data.access_token;
    } : undefined
  });
  fastify.log.info(`✅ Cheqd Studio Client initialized: ${studioUrl}`);
  if (studioCustomerId) {
    fastify.log.info(`  Customer ID: ${studioCustomerId}`);
  }
} else {
  fastify.log.warn('⚠️ Cheqd Studio not found, anchoring features disabled');
  fastify.log.info('💡 To enable Studio: set CHEQD_STUDIO_URL or ensure Studio is running in dev cluster');
}
// Get issuer DID for anchoring (prioritizes ove-init config, then Vault/env, then serviceDid)
const issuerDid = await getIssuerDid(serviceDid, fastify.log);

await registerAPIRoutes(fastify, issuerDid, studioClient);

// Register C2PA Signing routes
import { registerSigningRoutes } from './routes/signing.js';
await registerSigningRoutes(fastify, engine, issuerDid, studioClient);

// Register connect routes (Aries invitations)
import { registerConnectRoutes } from './routes/connect.js';
import { CredoConnectionManager } from '@openverifiable/open-verifiable-id-sdk';
import { registerDIDCommRoutes } from './routes/didcomm.js';
import { setupConnectionListeners } from './services/autonomous-agent.js';

// Initialize connection service if Credo agent is available
let connectionService: CredoConnectionManager | null = null;
if (credoAgent) {
  // Debug: Log agent identity and modules at service creation time
  const agentModules = (credoAgent as any).modules;
  const agentId = (credoAgent as any).config?.label || 'unknown';
  fastify.log.info(`🔍 [Server] Creating CredoConnectionManager with agent ID: ${agentId}`);
  fastify.log.info(`🔍 [Server] Agent modules at service creation: ${agentModules ? Object.keys(agentModules).join(', ') : 'none'}`);
  
  connectionService = new CredoConnectionManager(credoAgent);
  // Set up connection event listeners
  setupConnectionListeners(credoAgent, connectionService, engine, fastify);
}

await registerConnectRoutes(fastify, {
  credoAgent: credoAgent || null,
  engine,
  connectionService, // Pass the shared instance
});

// Register DIDComm message handler routes
if (connectionService) {
  await registerDIDCommRoutes(fastify, {
    credoAgent,
    connectionService,
    engine,
  });
}

// In-memory store for upload metadata (in production, use Redis or database with TTL)
const uploadMetadata = new Map<string, { mimeType: string; fileName: string; expiresAt: number }>();
const UPLOAD_METADATA_TTL = 2 * 60 * 60 * 1000; // 2 hours

// Cleanup expired metadata periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, data] of uploadMetadata.entries()) {
    if (data.expiresAt < now) {
      uploadMetadata.delete(key);
    }
  }
}, 60 * 60 * 1000); // Run cleanup every hour

// POST /api/v1/upload/presign - Generate presigned upload URL
fastify.post('/api/v1/upload/presign', {
  schema: {
    tags: ['ingestion'],
    description: 'Generate a presigned URL for direct S3 upload',
    body: {
      type: 'object',
      required: ['fileName', 'mimeType'],
      properties: {
        fileName: { type: 'string' },
        mimeType: { type: 'string' },
        contentLength: { type: 'number' },
        expiresIn: { type: 'number', default: 3600 }
      }
    },
    response: {
      200: {
        type: 'object',
        properties: {
          uploadUrl: { type: 'string' },
          objectKey: { type: 'string' },
          expiresIn: { type: 'number' }
        }
      },
      413: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      },
      415: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      },
      500: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  const { tenantContext } = await import('./middleware/tenant-context.js');
  await tenantContext(req, reply, db);

  const { fileName, mimeType, contentLength, expiresIn = 3600 } = req.body as { 
    fileName: string; 
    mimeType: string; 
    contentLength?: number;
    expiresIn?: number 
  };

  // Validate MIME type
  const mimeValidation = validateMimeType(mimeType);
  if (!mimeValidation.valid && mimeValidation.error) {
    return reply.code(mimeValidation.error.statusCode as 415).send({
      error: mimeValidation.error.message,
      code: mimeValidation.error.code
    });
  }

  // Validate file size if provided (similar to ov-content-manager)
  if (contentLength) {
    const maxFileSize = parseInt(process.env.MAX_FILE_SIZE_BYTES || String(DEFAULT_MAX_FILE_SIZE));
    if (contentLength > maxFileSize) {
      return reply.code(413).send({
        error: `File too large. Maximum size is ${Math.round(maxFileSize / 1024 / 1024)}MB`,
        code: 'FILE_TOO_LARGE'
      });
    }
  }

  try {
    // Generate a unique object key with tenant/user scoping if available
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substring(2, 15);
    const tenantId = req.auth?.tenantId || (req.headers['x-tenant-id'] as string | undefined);
    const userId = req.auth?.userId;
    
    // Scope object key by tenant/user for better organization and security
    const keyPrefix = tenantId 
      ? `uploads/${tenantId}${userId ? `/${userId}` : ''}`
      : 'uploads';
    const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `${keyPrefix}/${timestamp}-${randomId}-${sanitizedFileName}`;

    // Store metadata for later retrieval (for MIME type in complete endpoint)
    uploadMetadata.set(objectKey, {
      mimeType,
      fileName: sanitizedFileName,
      expiresAt: Date.now() + (expiresIn * 1000) + UPLOAD_METADATA_TTL
    });

    // Generate presigned URL
    const uploadUrl = await s3.getPresignedUploadUrl(objectKey, expiresIn, mimeType);

    return {
      uploadUrl,
      objectKey,
      expiresIn
    };
  } catch (error: unknown) {
    fastify.log.error(error);
    const message = error instanceof Error ? error.message : 'Failed to generate presigned URL';
    return reply.code(500).send({
      error: message,
      code: 'PRESIGN_ERROR'
    });
  }
});

// POST /api/v1/upload/complete - Process file after S3 upload
fastify.post('/api/v1/upload/complete', {
  schema: {
    tags: ['ingestion'],
    description: 'Process a file that was uploaded to S3 via presigned URL',
    body: {
      type: 'object',
      required: ['objectKey'],
      properties: {
        objectKey: { type: 'string' },
        entityId: { type: 'string' },
        clientC2paHash: { type: 'string' }
      }
    },
    response: {
      200: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          hash: { type: 'string' },
          flags: { 
            type: 'array', 
            items: { 
              type: 'object',
              additionalProperties: true 
            } 
          },
          trustPoints: { type: 'number' },
          vc: { type: 'object' },
          anonCredsOffer: { type: 'object' }
        }
      },
      404: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      },
      500: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  const { tenantContext } = await import('./middleware/tenant-context.js');
  await tenantContext(req, reply, db);

  const { objectKey, entityId, clientC2paHash } = req.body as {
    objectKey: string;
    entityId?: string;
    clientC2paHash?: string;
  };
  const resolvedEntityId = entityId || (req.headers['x-entity-id'] as string) || 'did:ove:anonymous';
  const tenantId = req.auth?.tenantId || (req.headers['x-tenant-id'] as string | undefined);
  const controllerUserId = req.auth?.userId;

  try {
    // Retrieve stored metadata for this upload
    const metadata = uploadMetadata.get(objectKey);
    if (!metadata) {
      return reply.code(404).send({
        error: 'Upload metadata not found. Upload may have expired or objectKey is invalid.',
        code: 'METADATA_NOT_FOUND'
      });
    }

    // Clean up metadata after retrieval
    uploadMetadata.delete(objectKey);

    // Fetch file from S3 as a stream
    const fileData = await s3.get(objectKey);
    const mimeType = metadata.mimeType;
    
    // Convert to Readable stream if needed
    let fileStream: Readable;
    let fileSize: number;
    
    if (fileData instanceof Readable) {
      fileStream = fileData;
      // For streams, we don't know the size upfront, but engine can handle 0
      fileSize = 0;
    } else {
      // If it's a Buffer, convert to stream
      const buffer = fileData as Buffer;
      fileStream = Readable.from([buffer]);
      fileSize = buffer.length;
    }
    
    // Process through engine
    const result = await engine.ingest(fileStream, resolvedEntityId, mimeType, fileSize, tenantId, controllerUserId);
    
    // Verify C2PA hash match if provided
    const serverC2paHash = result.record.c2paSummary?.hash;
    let c2paHashMatch: boolean | undefined;
    
    if (clientC2paHash && serverC2paHash) {
      c2paHashMatch = clientC2paHash === serverC2paHash;
      fastify.log.info(`🔐 C2PA Hash Verification: ${c2paHashMatch ? 'MATCH ✅' : 'MISMATCH ❌'}`);
      fastify.log.info(`   Client: ${clientC2paHash.substring(0, 16)}...`);
      fastify.log.info(`   Server: ${serverC2paHash.substring(0, 16)}...`);
    }
    
    return {
      status: 'success',
      hash: result.record.assetHash,
      c2paPresent: result.record.c2paSummary?.hasManifest || false,
      c2paHash: serverC2paHash,
      c2paHashMatch,
      flags: result.flags,
      trustPoints: result.trustPoints,
      vc: result.signedVc,
      formatSupport: result.record.c2paSummary?.formatSupport,
      mimeType: result.record.metadata?.mimeType || mimeType,
      anonCredsOffer: result.anonCredsOffer
    };
  } catch (error: unknown) {
    fastify.log.error(error);
    const message = error instanceof Error ? error.message : 'Failed to process uploaded file';
    return reply.code(500).send({
      error: message,
      code: 'PROCESSING_ERROR'
    });
  }
});

// POST /ingest
fastify.post('/ingest', {
  schema: {
    tags: ['ingestion'],
    description: 'Upload and ingest an asset to generate Proof-of-Upload credential',
    consumes: ['multipart/form-data'],
      response: {
      200: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          hash: { type: 'string' },
          flags: { 
            type: 'array', 
            items: { 
              type: 'object',
              additionalProperties: true 
            } 
          },
          trustPoints: { type: 'number' },
          vc: { type: 'object' },
          anonCredsOffer: { type: 'object' }
        }
      },
      400: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      },
      413: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      },
      415: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      },
      500: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  // Set tenant context for RLS
  const { tenantContext } = await import('./middleware/tenant-context.js');
  await tenantContext(req, reply, db);

  const data = await req.file();
  if (!data) {
    return reply.code(400).send({ 
      error: 'No file uploaded', 
      code: 'MISSING_FILE' 
    });
  }

  // Extract file info
  const { file, mimetype, fields } = data;
  const entityId = (req.headers['x-entity-id'] as string) || 'did:ove:anonymous';
  const tenantId = req.auth?.tenantId || (req.headers['x-tenant-id'] as string | undefined);
  const controllerUserId = req.auth?.userId;
  
  // Get client-provided C2PA hash for verification
  const fieldsRecord = fields as Record<string, { value: string }> | undefined;
  const clientC2paHash = fieldsRecord?.clientC2paHash?.value;

  // Validate MIME type
  const mimeValidation = validateMimeType(mimetype);
  if (!mimeValidation.valid && mimeValidation.error) {
    return reply.code(mimeValidation.error.statusCode as 415).send({
      error: mimeValidation.error.message,
      code: mimeValidation.error.code
    });
  }

  // Note: File size validation handled by multipart plugin limits
  // Additional validation can be added here if needed

  try {
    const result = await engine.ingest(file, entityId, mimetype, 0, tenantId, controllerUserId);
    
    // Verify C2PA hash match (client vs server)
    const serverC2paHash = result.record.c2paSummary?.hash;
    let c2paHashMatch: boolean | undefined;
    
    if (clientC2paHash && serverC2paHash) {
      c2paHashMatch = clientC2paHash === serverC2paHash;
      console.log(`🔐 C2PA Hash Verification: ${c2paHashMatch ? 'MATCH ✅' : 'MISMATCH ❌'}`);
      console.log(`   Client: ${clientC2paHash.substring(0, 16)}...`);
      console.log(`   Server: ${serverC2paHash.substring(0, 16)}...`);
    }
    
    return {
      status: 'success',
      hash: result.record.assetHash,
      c2paPresent: result.record.c2paSummary?.hasManifest || false,
      c2paHash: serverC2paHash,
      c2paHashMatch,
      flags: result.flags,
      trustPoints: result.trustPoints,
      vc: result.signedVc,
      formatSupport: result.record.c2paSummary?.formatSupport,
      mimeType: mimetype,
      anonCredsOffer: result.anonCredsOffer
    };
  } catch (error: unknown) {
    fastify.log.error(error);
    const message = error instanceof Error ? error.message : 'Unexpected ingest error';
    return reply.code(500).send({ 
      error: message,
      code: 'INGESTION_ERROR'
    });
  }
});

// GET /verify/:hash
fastify.get('/verify/:hash', {
  schema: {
    tags: ['verification'],
    description: 'Verify an asset by its SHA-256 hash',
    params: {
      type: 'object',
      properties: {
        hash: { type: 'string', description: 'SHA-256 hash of the asset' }
      },
      required: ['hash']
    },
    response: {
      200: {
        type: 'object',
        properties: {
          assetHash: { type: 'string' },
          entityId: { type: 'string' },
          pouVcId: { type: 'string' },
          c2paPresent: { type: 'boolean' },
          c2paSummary: { type: 'object' },
          metadata: { type: 'object' },
          flags: { type: 'array' },
          encrypted: { type: 'boolean' }
        }
      },
      404: {
        type: 'object',
        properties: {
          error: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  const { hash } = req.params as { hash: string };
  const record = await engine.verify(hash);
  
  if (!record) return reply.code(404).send({ error: 'Not found' });

  // Story 5.3: Return safe public subset
  return {
    assetHash: record.assetHash,
    entityId: record.entityId,
    pouVcId: record.pouVcId,
    c2paPresent: !!record.c2paSummary?.hasManifest,
    c2paSummary: record.c2paSummary, // Assuming summary is public-safe
    metadata: {
      mimeType: record.metadata?.mimeType,
      size: record.metadata?.size,
      width: record.metadata?.width,
      height: record.metadata?.height,
      format: record.metadata?.format
    },
    flags: record.metadata?.publicFlags || [],
    encrypted: !!record.encryptedData
  };
});

// POST /api/v1/verify
// DEPRECATED: Use /didcomm/verify for encrypted communication
// Verifies an asset by file upload: checks if record exists, otherwise analyzes without storing
fastify.post('/api/v1/verify', {
  schema: {
    tags: ['verification'],
    description: '[DEPRECATED] Verify an asset by file upload. Returns existing record if found, otherwise analyzes without storing. Use /didcomm/verify for encrypted communication.',
    consumes: ['multipart/form-data'],
    response: {
      200: {
        type: 'object',
        properties: {
          found: { type: 'boolean' },
          analyzed: { type: 'boolean' },
          assetHash: { type: 'string' },
          c2paPresent: { type: 'boolean' },
          c2paSummary: { type: 'object' },
          metadata: { type: 'object' },
          flags: { type: 'array' },
          trustPoints: { type: 'number' },
          formatSupport: { type: 'object' }
        }
      },
      400: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      },
      415: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      },
      500: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  const { tenantContext } = await import('./middleware/tenant-context.js');
  await tenantContext(req, reply, db);

  const data = await req.file();
  if (!data) {
    return reply.code(400).send({ 
      error: 'No file uploaded', 
      code: 'MISSING_FILE' 
    });
  }

  const { file, mimetype } = data;
  
  // Validate MIME type
  const mimeValidation = validateMimeType(mimetype);
  if (!mimeValidation.valid && mimeValidation.error) {
    return reply.code(mimeValidation.error.statusCode as 415).send({
      error: mimeValidation.error.message,
      code: mimeValidation.error.code
    });
  }

  try {
    // Convert file stream to buffer for analysis
    const chunks: Buffer[] = [];
    for await (const chunk of file) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    const fileSize = buffer.length;
    
    // Calculate hash first to check if record exists
    const hash = createHash('sha256').update(buffer).digest('hex');
    
    // Check if record exists
    const existingRecord = await engine.verify(hash);
    
    if (existingRecord) {
      // Return existing record data
      return {
        found: true,
        analyzed: false,
        assetHash: existingRecord.assetHash,
        c2paPresent: !!existingRecord.c2paSummary?.hasManifest,
        c2paSummary: existingRecord.c2paSummary,
        metadata: {
          mimeType: existingRecord.metadata?.mimeType,
          size: existingRecord.metadata?.size,
          width: existingRecord.metadata?.width,
          height: existingRecord.metadata?.height,
          format: existingRecord.metadata?.format
        },
        flags: existingRecord.metadata?.publicFlags || [],
        encrypted: !!existingRecord.encryptedData
      };
    }
    
    // Record doesn't exist - analyze the file without storing
    const fileStream = Readable.from([buffer]);
    const analysisResult = await engine.analyze(fileStream, mimetype, fileSize);
    
    // Return analysis results (note: not previously stored)
    return {
      found: false,
      analyzed: true,
      assetHash: analysisResult.assetHash,
      c2paPresent: analysisResult.c2paInfo.hasManifest || false,
      c2paSummary: analysisResult.c2paInfo,
      metadata: analysisResult.metadata,
      flags: analysisResult.flags,
      trustPoints: analysisResult.trustPoints,
      formatSupport: analysisResult.c2paInfo.formatSupport
    };
  } catch (error: unknown) {
    fastify.log.error(error);
    const message = error instanceof Error ? error.message : 'Analysis failed';
    return reply.code(500).send({
      error: message,
      code: 'ANALYSIS_ERROR'
    });
  }
});

// Health check
fastify.get('/health', {
  schema: {
    tags: ['health'],
    description: 'Health check endpoint',
    response: {
      200: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          service: { type: 'string' },
          did: { type: 'string' }
        }
      }
    }
  }
}, async () => {
  return { status: 'ok', service: 'ove-engine', did: serviceDid };
});

// Configuration endpoint for saving Logto App ID
fastify.post('/api/config/logto', {
  schema: {
    tags: ['config'],
    description: 'Save Logto configuration to database',
    body: {
      type: 'object',
      required: ['appId'],
      properties: {
        appId: { type: 'string' }
      }
    },
    response: {
      200: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' }
        }
      },
      500: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  const { appId } = req.body as { appId: string };
  
  try {
    // Save to database instead of file
    await db.query(
      `INSERT INTO system_config (key, value, updated_at) 
       VALUES ($1, $2, NOW()) 
       ON CONFLICT (key) 
       DO UPDATE SET value = $2, updated_at = NOW()`,
      ['logto_app_id', appId]
    );
    
    return { success: true, message: 'Configuration saved to database' };
  } catch (error: unknown) {
    fastify.log.error(error);
    return reply.code(500 as 200).send({
      success: false,
      message: 'Failed to save configuration'
    });
  }
});

// Get Logto configuration from database
fastify.get('/api/config/logto', {
  schema: {
    tags: ['config'],
    description: 'Get Logto configuration from database',
    response: {
      200: {
        type: 'object',
        properties: {
          appId: { type: 'string', nullable: true }
        }
      }
    }
  }
}, async () => {
  try {
    const result = await db.query(
      `SELECT value FROM system_config WHERE key = $1`,
      ['logto_app_id']
    );
    
    const appId = (result.rows[0] as { value?: string } | undefined)?.value || null;
    return { appId };
  } catch (error: unknown) {
    fastify.log.error(error);
    return { appId: null };
  }
});

// Get engine configuration
fastify.get('/api/config/engine', {
  schema: {
    tags: ['config'],
    description: 'Get engine configuration',
    response: {
      200: {
        type: 'object',
        properties: {
          engineName: { type: 'string' }
        }
      }
    }
  }
}, async () => {
  return { 
    engineName: engineName
  };
});

// DIDComm Routes

// Initialize relationship (DIDComm protocol - encrypted)
fastify.post('/didcomm/relationship/init', {
  schema: {
    tags: ['didcomm'],
    description: 'Initialize a DIDComm relationship (accepts encrypted DIDComm message)',
    consumes: ['application/didcomm-encrypted+json'],
  }
}, async (req, reply) => {
  // Authenticate and unpack DIDComm message
  // Pass Veramo agent for direct unpacking (better FE compatibility)
  const didcommData = await didcommAuthMiddleware(req, reply, didcommManager, veramoAgent);
  
  if (!didcommData) {
    return; // Error already sent by middleware
  }

  const { senderDid, body, messageType } = didcommData;

  fastify.log.info(`📨 [Relationship Init] Received message from ${senderDid}, type: ${messageType}`);

  try {
    // Verify this is a relationship init message
    if (!isRelationshipMessage(messageType)) {
      fastify.log.warn(`❌ [Relationship Init] Invalid message type: ${messageType}`);
      reply.code(400);
      return {
        error: 'Expected relationship initialization message',
        code: 'INVALID_MESSAGE_TYPE',
        receivedType: messageType,
      };
    }

    fastify.log.info(`✅ [Relationship Init] Message type validated, processing relationship init...`);

    // Handle the relationship initialization
    const { response, accepted } = await handleRelationshipInit(
      body,
      senderDid,
      didcommManager
    );

    fastify.log.info(`✅ [Relationship Init] Relationship ${accepted ? 'accepted' : 'rejected'}`);

    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { 
      message: response,
      status: accepted ? 'accepted' : 'rejected',
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const errorStack = error instanceof Error ? error.stack : undefined;
    fastify.log.error({ err: error, stack: errorStack }, `❌ [Relationship Init] Error: ${errorMessage}`);
    reply.code(400);
    return {
      error: `Failed to initialize relationship: ${errorMessage}`,
      code: 'RELATIONSHIP_INIT_ERROR',
      details: errorStack,
    };
  }
});

// Register a peer DID (HTTP endpoint - for legacy/testing)
fastify.post('/didcomm/register-peer', {
  schema: {
    tags: ['didcomm'],
    description: 'Register a trusted peer DID',
    body: {
      type: 'object',
      required: ['peerDid', 'alias'],
      properties: {
        peerDid: { type: 'string' },
        alias: { type: 'string' },
      }
    },
    response: {
      200: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          message: { type: 'string' },
          serverDid: { type: 'string' }
        }
      },
      500: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          message: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  const body = req.body as { peerDid: string; alias: string };
  
  try {
    await didcommManager.addTrustedPeer(body.peerDid, body.alias);
    return {
      status: 'success',
      message: 'Peer registered successfully',
      serverDid: serviceDid,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    reply.code(500);
    return {
      status: 'error',
      message: `Failed to register peer: ${errorMessage}`,
    };
  }
});

// List active relationships
fastify.get('/didcomm/relationships', {
  schema: {
    tags: ['didcomm'],
    description: 'List all active DIDComm relationships',
    response: {
      200: {
        type: 'object',
        properties: {
          relationships: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                peerDid: { type: 'string' },
                alias: { type: 'string' },
                status: { type: 'string' },
                capabilities: { type: 'array', items: { type: 'string' } },
                initiatedAt: { type: 'string' },
                activatedAt: { type: 'string' },
                lastMessageAt: { type: 'string' }
              }
            }
          }
        }
      }
    }
  }
}, async () => {
  const relationships = didcommManager.listActiveRelationships();
  return { relationships };
});

// List trusted peers (legacy endpoint)
fastify.get('/didcomm/peers', {
  schema: {
    tags: ['didcomm'],
    description: 'List all trusted peer DIDs (legacy - use /didcomm/relationships)',
    response: {
      200: {
        type: 'object',
        properties: {
          peers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                did: { type: 'string' },
                alias: { type: 'string' }
              }
            }
          }
        }
      }
    }
  }
}, async () => {
  const relationships = didcommManager.listActiveRelationships();
  const peers = relationships.map(r => ({
    did: r.peerDid,
    alias: r.alias,
  }));
  return { peers };
});

// DIDComm presign endpoint - Generate presigned S3 URL for DIDComm uploads
fastify.post('/didcomm/presign', {
  schema: {
    tags: ['didcomm'],
    description: 'Generate presigned S3 URL for DIDComm file upload (requires active relationship)',
    consumes: ['application/didcomm-encrypted+json'],
  }
}, async (req, reply) => {
  // Authenticate and unpack DIDComm message
  const didcommData = await didcommAuthMiddleware(req, reply, didcommManager, veramoAgent);
  
  if (!didcommData) {
    return; // Error already sent by middleware
  }

  const { senderDid, body } = didcommData;

  try {
    // Validate request body
    const { fileName, mimeType, contentLength, expiresIn = 3600 } = body as {
      fileName: string;
      mimeType: string;
      contentLength?: number;
      expiresIn?: number;
    };

    if (!fileName || !mimeType) {
      throw new Error('fileName and mimeType are required');
    }

    // Validate file size if provided
    const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
    if (contentLength && contentLength > MAX_FILE_SIZE) {
      const responseBody = {
        status: 'error' as const,
        error: `File size ${contentLength} exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes`,
        code: 'FILE_TOO_LARGE',
      };
      const packedResponse = await packDIDCommResponse(
        responseBody,
        'https://openverifiable.org/presign/1.0/response',
        senderDid,
        didcommManager
      );
      reply.code(413);
      reply.header('content-type', 'application/didcomm-encrypted+json');
      return { message: packedResponse };
    }

    // Generate object key (can use senderDid for scoping)
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substring(2, 15);
    const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `uploads/didcomm/${senderDid.replace(/:/g, '_')}/${timestamp}-${randomId}-${sanitizedFileName}`;

    // Store metadata for later retrieval
    uploadMetadata.set(objectKey, {
      mimeType,
      fileName: sanitizedFileName,
      expiresAt: Date.now() + (expiresIn * 1000) + UPLOAD_METADATA_TTL
    });

    // Generate presigned URL
    const uploadUrl = await s3.getPresignedUploadUrl(objectKey, expiresIn, mimeType);

    const responseBody = {
      status: 'success' as const,
      uploadUrl,
      objectKey,
      expiresIn,
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/presign/1.0/response',
      senderDid,
      didcommManager
    );

    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    const responseBody = {
      status: 'error' as const,
      error: errorMessage,
      code: 'PRESIGN_ERROR',
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/presign/1.0/response',
      senderDid,
      didcommManager
    );

    reply.code(500);
    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  }
});

// DIDComm message endpoint for ingest
fastify.post('/didcomm/ingest', {
  schema: {
    tags: ['didcomm'],
    description: 'Ingest asset via DIDComm message (requires active relationship)',
    consumes: ['application/didcomm-encrypted+json'],
  }
}, async (req, reply) => {
  // Authenticate and unpack DIDComm message
  // Pass Veramo agent for direct unpacking (better FE compatibility)
  const didcommData = await didcommAuthMiddleware(req, reply, didcommManager, veramoAgent);
  
  if (!didcommData) {
    return; // Error already sent by middleware (including relationship check)
  }

  const { senderDid, body } = didcommData;

  try {
    // Validate message schema
    const messageData = IngestRequestMessageSchema.parse({
      type: 'https://openverifiable.org/ingest/1.0/request',
      id: `msg-${Date.now()}`,
      body,
    });

    let fileStream: Readable;
    let fileSize: number;
    let mimeType: string;

    // Handle either objectKey (S3) or file (base64 legacy)
    if (messageData.body.objectKey) {
      // New flow: file uploaded to S3 via presigned URL
      const objectKey = messageData.body.objectKey;
      
      // Retrieve stored metadata
      const metadata = uploadMetadata.get(objectKey);
      if (!metadata) {
        throw new Error('Upload metadata not found. Upload may have expired or objectKey is invalid.');
      }
      
      // Clean up metadata after retrieval
      uploadMetadata.delete(objectKey);
      
      // Fetch file from S3
      const fileData = await s3.get(objectKey);
      mimeType = metadata.mimeType;
      
      // Convert to Readable stream if needed
      if (fileData instanceof Readable) {
        fileStream = fileData;
        fileSize = 0; // Size unknown for streams
      } else {
        const buffer = fileData as Buffer;
        fileStream = Readable.from([buffer]);
        fileSize = buffer.length;
      }
    } else if (messageData.body.file) {
      // Legacy flow: base64 encoded file data
      const fileBuffer = Buffer.from(messageData.body.file, 'base64');
      fileStream = Readable.from([fileBuffer]);
      fileSize = messageData.body.size;
      mimeType = messageData.body.mimeType;
    } else {
      throw new Error('Either file (base64) or objectKey (S3) must be provided');
    }

    // Process through engine
    const result = await engine.ingest(
      fileStream,
      messageData.body.entityId,
      mimeType,
      fileSize
    );

    // Verify C2PA hash match if provided
    if (messageData.body.clientC2paHash) {
      const serverC2paHash = result.record.c2paSummary?.hash;
      if (serverC2paHash && messageData.body.clientC2paHash !== serverC2paHash) {
        fastify.log.warn({
          clientHash: messageData.body.clientC2paHash,
          serverHash: serverC2paHash
        }, 'C2PA hash mismatch detected');
      }
    }

    // Pack response as DIDComm message
    const responseBody = {
      status: 'success' as const,
      hash: result.record.assetHash,
      flags: result.flags,
      trustPoints: result.trustPoints,
      vc: result.signedVc,
      anonCredsOffer: result.anonCredsOffer,
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/ingest/1.0/response',
      senderDid,
      didcommManager
    );

    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    const responseBody = {
      status: 'error' as const,
      error: errorMessage,
      code: 'INGESTION_ERROR',
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/ingest/1.0/response',
      senderDid,
      didcommManager
    );

    reply.code(500);
    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  }
});

// DIDComm message endpoint for verify
// Supports both hash-only lookups and file uploads with analysis
fastify.post('/didcomm/verify', {
  schema: {
    tags: ['didcomm'],
    description: 'Verify asset via DIDComm message (requires active relationship). Supports hash lookup or file upload with analysis.',
    consumes: ['application/didcomm-encrypted+json'],
  }
}, async (req, reply) => {
  // Authenticate and unpack DIDComm message
  // Pass Veramo agent for direct unpacking (better FE compatibility)
  const didcommData = await didcommAuthMiddleware(req, reply, didcommManager, veramoAgent);
  
  if (!didcommData) {
    return; // Error already sent by middleware (including relationship check)
  }

  const { tenantContext } = await import('./middleware/tenant-context.js');
  await tenantContext(req, reply, db);

  const { senderDid, body } = didcommData;

  try {
    // Validate message schema
    const messageData = VerifyRequestMessageSchema.parse({
      type: 'https://openverifiable.org/verify/1.0/request',
      id: `msg-${Date.now()}`,
      body,
    });

    let hash: string;
    let existingRecord = null;
    let analysisResult = null;

    // Handle file upload case (via S3 objectKey)
    if (messageData.body.objectKey) {
      const objectKey = messageData.body.objectKey;
      
      // Retrieve stored metadata for this upload
      const metadata = uploadMetadata.get(objectKey);
      if (!metadata) {
        const responseBody = {
          found: false,
          analyzed: false,
          assetHash: '',
          error: 'Upload metadata not found. Upload may have expired or objectKey is invalid.',
        };
        const packedResponse = await packDIDCommResponse(
          responseBody,
          'https://openverifiable.org/verify/1.0/response',
          senderDid,
          didcommManager
        );
        reply.code(404);
        reply.header('content-type', 'application/didcomm-encrypted+json');
        return { message: packedResponse };
      }

      const mimeType = metadata.mimeType;
      
      // Validate MIME type
      const mimeValidation = validateMimeType(mimeType);
      if (!mimeValidation.valid && mimeValidation.error) {
        const responseBody = {
          found: false,
          analyzed: false,
          assetHash: '',
          error: mimeValidation.error.message,
        };
        const packedResponse = await packDIDCommResponse(
          responseBody,
          'https://openverifiable.org/verify/1.0/response',
          senderDid,
          didcommManager
        );
        reply.code(mimeValidation.error.statusCode as 415);
        reply.header('content-type', 'application/didcomm-encrypted+json');
        return { message: packedResponse };
      }

      // Fetch file from S3
      const fileData = await s3.get(objectKey);
      
      // Convert to buffer for hash calculation
      let fileBuffer: Buffer;
      let fileSize: number;
      
      if (fileData instanceof Readable) {
        // Stream to buffer
        const chunks: Buffer[] = [];
        for await (const chunk of fileData) {
          chunks.push(chunk);
        }
        fileBuffer = Buffer.concat(chunks);
        fileSize = fileBuffer.length;
      } else {
        fileBuffer = fileData as Buffer;
        fileSize = fileBuffer.length;
      }

      // Calculate hash from file
      hash = createHash('sha256').update(fileBuffer).digest('hex');
      
      // Check if record exists
      existingRecord = await engine.verify(hash);
      
      if (!existingRecord) {
        // Record doesn't exist - analyze the file without storing
        const fileStream = Readable.from([fileBuffer]);
        analysisResult = await engine.analyze(fileStream, mimeType, fileSize);
      }
      
      // Clean up metadata after processing
      uploadMetadata.delete(objectKey);
    } else if (messageData.body.hash) {
      // Hash-only lookup
      hash = messageData.body.hash;
      existingRecord = await engine.verify(hash);
    } else {
      throw new Error('Either hash or objectKey must be provided');
    }

    // Build response
    let responseBody: any;

    if (existingRecord) {
      // Return existing record data
      responseBody = {
        found: true,
        analyzed: false,
        assetHash: existingRecord.assetHash,
        record: {
          assetHash: existingRecord.assetHash,
          entityId: existingRecord.entityId,
          pouVcId: existingRecord.pouVcId,
          c2paPresent: !!existingRecord.c2paSummary?.hasManifest,
          c2paSummary: existingRecord.c2paSummary,
          metadata: {
            mimeType: existingRecord.metadata?.mimeType,
            size: existingRecord.metadata?.size,
            width: existingRecord.metadata?.width,
            height: existingRecord.metadata?.height,
            format: existingRecord.metadata?.format,
          },
          flags: existingRecord.metadata?.publicFlags || [],
          encrypted: !!existingRecord.encryptedData,
        },
      };
    } else if (analysisResult) {
      // Return analysis results (file was analyzed, not previously stored)
      responseBody = {
        found: false,
        analyzed: true,
        assetHash: analysisResult.assetHash,
        c2paPresent: analysisResult.c2paInfo.hasManifest || false,
        c2paSummary: analysisResult.c2paInfo,
        metadata: analysisResult.metadata,
        flags: analysisResult.flags,
        trustPoints: analysisResult.trustPoints,
        formatSupport: analysisResult.c2paInfo.formatSupport,
      };
    } else {
      // Hash lookup returned nothing
      responseBody = {
        found: false,
        analyzed: false,
        assetHash: hash,
        error: 'Record not found',
      };
    }

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/verify/1.0/response',
      senderDid,
      didcommManager
    );

    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    fastify.log.error({ err: error }, 'DIDComm verify error');
    
    const responseBody = {
      found: false,
      analyzed: false,
      assetHash: '',
      error: errorMessage,
    };

    const packedResponse = await packDIDCommResponse(
      responseBody,
      'https://openverifiable.org/verify/1.0/response',
      senderDid,
      didcommManager
    );

    reply.code(500);
    reply.header('content-type', 'application/didcomm-encrypted+json');
    return { message: packedResponse };
  }
});

// Credential Offer Storage (temporary in-memory store)
// In production, use Redis or database with TTL
const credentialOffers = new Map<string, { offer: any; expiresAt: number }>();
const OFFER_TTL = 24 * 60 * 60 * 1000; // 24 hours

// POST /credential-offers - Store a credential offer and get a short ID
fastify.post('/credential-offers', {
  schema: {
    tags: ['credentials'],
    description: 'Store a credential offer temporarily and get a short URL',
    body: {
      type: 'object',
      required: ['offer'],
      properties: {
        offer: { type: 'object' }
      }
    },
    response: {
      200: {
        type: 'object',
        properties: {
          offerId: { type: 'string' },
          offerUrl: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  const { offer } = req.body as { offer: any };
  
  // Convert offer to plain JSON object for proper serialization
  let offerPlain: any;
  try {
    // If it's already a plain object, use it; otherwise convert
    if (offer && typeof offer === 'object' && offer.constructor === Object) {
      offerPlain = offer;
    } else {
      // Try to serialize and parse to ensure it's a plain object
      offerPlain = JSON.parse(JSON.stringify(offer));
    }
    } catch (e) {
      fastify.log.warn({ err: e }, 'Failed to convert offer to plain object, storing as-is');
      offerPlain = offer;
    }
  
  fastify.log.info(`Storing credential offer (type: ${typeof offerPlain}, keys: ${offerPlain ? Object.keys(offerPlain).join(', ') : 'null'})`);
  
  // Generate a short ID
  const offerId = Buffer.from(`${Date.now()}-${Math.random()}`)
    .toString('base64')
    .replace(/[+/=]/g, '')
    .substring(0, 16);
  
  // Store the offer with expiration
  credentialOffers.set(offerId, {
    offer: offerPlain,
    expiresAt: Date.now() + OFFER_TTL
  });
  
  // Clean up expired offers periodically
  if (credentialOffers.size > 1000) {
    const now = Date.now();
    for (const [id, data] of credentialOffers.entries()) {
      if (data.expiresAt < now) {
        credentialOffers.delete(id);
      }
    }
  }
  
  const baseUrl = finalPublicEndpoint; // Use the already-loaded public endpoint
  
  // BC Wallet and similar wallets require one of: oop, c_j, or d_m parameter
  // Using 'oop' (Out-of-Band Protocol) format which is standard for credential offers
  // The wallet will fetch the offer from this endpoint
  // Format: ?oop=<invitation-id> where the ID references the stored offer
  // The oop parameter value should be the offer ID
  const offerUrl = `${baseUrl}/credential-offers/${offerId}?oop=${offerId}`;
  
  return { offerId, offerUrl };
});

// GET /credential-offers/:id - Retrieve a stored credential offer by ID
// Also supports c_j parameter for direct base64-encoded offer
fastify.get('/credential-offers/:id', {
  schema: {
    tags: ['credentials'],
    description: 'Retrieve a stored credential offer by ID',
    params: {
      type: 'object',
      properties: {
        id: { type: 'string' }
      }
    },
    querystring: {
      type: 'object',
      properties: {
        c_j: { type: 'string' }, // Credential JSON (base64)
        oop: { type: 'string' }, // Out-of-band protocol invitation ID
        d_m: { type: 'string' }  // DID message
      }
    },
    response: {
      200: {
        type: 'object',
        properties: {
          offer: { type: 'object' }
        }
      },
      404: {
        type: 'object',
        properties: {
          error: { type: 'string' }
        }
      }
    }
  }
}, async (req, reply) => {
  const { id } = req.params as { id: string };
  const { c_j, oop, d_m } = req.query as { c_j?: string; oop?: string; d_m?: string };
  
  // Retrieve from storage - use oop parameter if provided, otherwise use id from path
  const lookupId = oop || id;
  const stored = credentialOffers.get(lookupId);
  
  if (!stored) {
    fastify.log.warn(`Credential offer not found for ID: ${lookupId}`);
    return reply.code(404).send({ error: 'Offer not found or expired' });
  }
  
  if (stored.expiresAt < Date.now()) {
    credentialOffers.delete(lookupId);
    return reply.code(404).send({ error: 'Offer expired' });
  }
  
  // Log what we're returning
  fastify.log.info(`Returning credential offer for ID: ${lookupId}`);
  fastify.log.info(`Offer type: ${typeof stored.offer}`);
  fastify.log.info(`Offer keys: ${stored.offer ? Object.keys(stored.offer).join(', ') : 'null'}`);
  fastify.log.info(`Offer value: ${JSON.stringify(stored.offer, null, 2)}`);
  
  // Ensure it's a plain object
  const offer = stored.offer;
  
  if (!offer) {
    fastify.log.error('Credential offer is null or undefined');
    return reply.code(500 as any).send({ error: 'Credential offer data is missing' });
  }
  
  // Verify it can be serialized
  try {
    const serialized = JSON.stringify({ offer });
    fastify.log.info(`Serialized offer length: ${serialized.length}`);
  } catch (e) {
    fastify.log.error({ err: e }, 'Failed to serialize credential offer');
    return reply.code(500 as any).send({ error: 'Failed to serialize credential offer' });
  }
  
  // Return the offer - wallets expect this format
  // The presence of oop, c_j, or d_m parameter indicates this is a credential offer/invitation
  return { offer };
});

// Graceful shutdown
async function shutdown() {
  fastify.log.info('Shutting down...');
  cleanupJob.stop();
  await didcommService.shutdown();
  await fastify.close();
  
  // Disconnect ngrok tunnels if they were started
  if (ngrokTunnel) {
    try {
      await ngrokTunnel.close();
      fastify.log.info('Backend ngrok tunnel disconnected');
    } catch (error) {
      fastify.log.warn({ err: error }, 'Failed to disconnect backend ngrok tunnel');
    }
  }
  
  if (ngrokFrontendTunnel) {
    try {
      await ngrokFrontendTunnel.close();
      fastify.log.info('Frontend ngrok tunnel disconnected');
    } catch (error) {
      fastify.log.warn({ err: error }, 'Failed to disconnect frontend ngrok tunnel');
    }
  }
  
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

fastify.listen({ port: 3000, host: '0.0.0.0' }, (err) => {
  if (err) {
    fastify.log.error(err);
    process.exit(1);
  }
  fastify.log.info('Engine API running on port 3000');
});
