/**
 * Generate AnonCreds Schema and Credential Definition for API Key Credentials
 * 
 * This script creates the schema and credential definition needed for VP-based API keys
 * and Proof of Upload credentials.
 * 
 * It uses the real Cheqd Registry to register objects on the ledger (Testnet).
 * 
 * Usage:
 *   cd packages/ove-vc
 *   tsx scripts/generate-cred-def.ts
 */

import { Agent, DidsModule } from '@credo-ts/core';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { fileURLToPath } from 'url';

// Load .env from workspace root
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// packages/ove-vc/scripts -> packages/ove-vc -> packages -> root
const workspaceRoot = path.resolve(__dirname, '../../../');
const envPath = path.join(workspaceRoot, '.env');
// console.log(`Loading .env from: ${envPath}`);
const result = dotenv.config({ path: envPath });
if (result.error) {
  // console.warn(`Failed to load .env: ${result.error.message}`);
} else {
  // console.log('.env loaded successfully');
}

// console.log(`COSMOS_PAYER_SEED present: ${!!process.env.COSMOS_PAYER_SEED}`);

import { agentDependencies } from '@credo-ts/node';
import { AnonCredsModule } from '@credo-ts/anoncreds';
import { AskarModule } from '@credo-ts/askar';
import { ariesAskar } from '@hyperledger/aries-askar-nodejs';
import { registerAriesAskar } from '@hyperledger/aries-askar-shared';
import { anoncreds } from '@hyperledger/anoncreds-nodejs';
import { registerAnoncreds } from '@hyperledger/anoncreds-shared';
import { API_KEY_CREDENTIAL_SCHEMA } from '../src/credo/schemas.js';
import { Client } from 'pg';
import { CheqdAnonCredsRegistry, CheqdModule, CheqdDidRegistrar, CheqdDidResolver, CheqdModuleConfig } from '@credo-ts/cheqd';
import ora from 'ora';
import * as readline from 'readline';

// Explicitly register the native binding
registerAriesAskar({ askar: ariesAskar });
registerAnoncreds({ lib: anoncreds });

// PoU Schema
const POU_SCHEMA = {
  name: 'OpenVerifiable Proof of Upload',
  version: '1.0',
  attributes: ['assetSha256', 'mediaType', 'size', 'timestamp', 'trustPoints', 'evidenceRef', 'riskFlags'],
};

/**
 * Securely prompt for cosmos payer seed and immediately clear it from memory after use
 * All input is masked with * characters, including pasted text
 */
async function promptForCosmosPayerSeed(): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    
    if (!stdin.isTTY) {
      // Fallback for non-TTY environments
      const rl = readline.createInterface({
        input: stdin,
        output: stdout,
      });
      rl.question('Cosmos payer seed: ', (answer) => {
        rl.close();
        resolve(answer);
      });
      return;
    }
    
    // Set raw mode BEFORE writing prompt to prevent any echo
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    
    stdout.write('Cosmos payer seed: ');
    
    let seed = '';

    const onData = (data: Buffer | string) => {
      const input = typeof data === 'string' ? data : data.toString('utf8');
      
      // Process each character in the input (handles pasted text)
      for (let i = 0; i < input.length; i++) {
        const char = input[i];
        const code = char.charCodeAt(0);
        
        switch (char) {
          case '\u0003': // Ctrl+C
            cleanup();
            stdout.write('^C\n');
            reject(new Error('Cancelled by user'));
            return;
          case '\r':
          case '\n':
            cleanup();
            resolve(seed);
            return;
          case '\u007f': // Backspace (DEL)
          case '\b': // Backspace
            if (seed.length > 0) {
              seed = seed.slice(0, -1);
              stdout.write('\b \b');
            }
            continue;
          default:
            // Only accept printable ASCII characters (32-126)
            // This filters out control characters that might appear in pasted text
            if (code >= 32 && code <= 126) {
              seed += char;
              // Immediately mask with * to prevent any visibility
              stdout.write('*');
            }
            // Silently ignore other characters (control chars, etc.)
            continue;
        }
      }
    };

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
    };

    stdin.on('data', onData);
  });
}

async function ensureDatabaseExists(connectionString: string, dbName: string) {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    const res = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
    if (res.rowCount === 0) {
      console.log(`Creating database ${dbName}...`);
      await client.query(`CREATE DATABASE "${dbName}"`);
    }
  } catch (e) {
    console.warn(`Failed to check/create database ${dbName}:`, e);
  } finally {
    await client.end();
  }
}

async function generateCredentialDefinition() {
  const spinner = ora('Creating Credo agent for credential definition generation...').start();
  
  const encryptionKey = process.env.ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  let cosmosPayerSeed = process.env.COSMOS_PAYER_SEED;

  // Prompt for seed if not provided via environment variable
  if (!cosmosPayerSeed) {
    // Fallback to .env value if present in process.env but not picked up initially
    // (This handles cases where dotenv loaded late or race conditions)
    if (process.env.COSMOS_PAYER_SEED) {
      cosmosPayerSeed = process.env.COSMOS_PAYER_SEED;
    } else {
      spinner.stop();
      try {
        cosmosPayerSeed = await promptForCosmosPayerSeed();
        if (!cosmosPayerSeed || cosmosPayerSeed.trim().length === 0) {
          throw new Error('Cosmos payer seed cannot be empty');
        }
        cosmosPayerSeed = cosmosPayerSeed.trim();
        spinner.start('Creating Credo agent for credential definition generation...');
      } catch (error: any) {
        if (error.message === 'Cancelled by user') {
          console.log('\n❌ Cancelled by user');
          process.exit(0);
        }
        throw error;
      }
    }
  }

  // Clear the seed from memory immediately after we've captured it
  // We'll need to use it, so we'll create a copy and clear the original
  const seedToUse = cosmosPayerSeed;
  cosmosPayerSeed = ''; // Clear immediately

  // Database setup
  const dbUrlStr = process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/originvault';
  const walletDbName = 'ove_wallet';
  
  let storageConfig: any = {
    type: 'sqlite',
    inMemory: true,
  };

  try {
    const dbUrl = new URL(dbUrlStr);
    const adminUrl = `${dbUrl.protocol}//${dbUrl.username}:${dbUrl.password}@${dbUrl.hostname}:${dbUrl.port || 5432}/postgres`;
    await ensureDatabaseExists(adminUrl, walletDbName);

    storageConfig = {
      type: 'postgres',
      config: {
        host: `${dbUrl.hostname}:${dbUrl.port || '5432'}`,
        connectTimeout: 10,
      },
      credentials: {
        account: dbUrl.username,
        password: dbUrl.password,
        adminAccount: dbUrl.username,
        adminPassword: dbUrl.password,
      }
    };
  } catch (e) {
    console.warn('Failed to setup Postgres, falling back to in-memory:', e);
  }
  
  const agent = new Agent({
    config: {
      label: 'OVE-CredDef-Generator',
      walletConfig: {
        id: walletDbName,
        key: encryptionKey,
        storage: storageConfig,
      },
    },
    modules: {
      askar: new AskarModule({ ariesAskar }),
      anoncreds: new AnonCredsModule({
        anoncreds,
        registries: [new CheqdAnonCredsRegistry()],
      }),
      // CheqdModule must be before DidsModule so the registrar can access it
      cheqd: new CheqdModule(new CheqdModuleConfig({
        networks: [
          {
            network: 'testnet',
            cosmosPayerSeed: seedToUse,
          },
        ],
      })),
      dids: new DidsModule({
        registrars: [new CheqdDidRegistrar()],
        resolvers: [new CheqdDidResolver()],
      }),
    },
    dependencies: agentDependencies,
  });

  try {
    spinner.text = 'Initializing agent...';
    await agent.initialize();

    // DEBUG: Check if Cheqd SDK initialized correctly
    // @ts-ignore - accessing private property for debugging
    const cheqdModule = agent.modules.cheqd;
    
    // @ts-ignore
    // console.log('\n🔍 Debug: Cheqd Module Keys:', Object.keys(cheqdModule));
    // @ts-ignore
    // console.log('🔍 Debug: Cheqd Module Config:', cheqdModule.config);
    
    // @ts-ignore
    console.log('🔍 Debug: Cheqd Module Dump:', JSON.stringify(cheqdModule, null, 2));

    // @ts-ignore
    const sdkKeys = cheqdModule.sdks ? Object.keys(cheqdModule.sdks) : [];
    console.log('🔍 Debug: Initialized Cheqd SDKs:', sdkKeys);
    
    if (!sdkKeys.includes('testnet')) {
        console.warn('⚠️ Warning: Testnet SDK not found in initialized SDKs.');
    }

  } catch (error: any) {
      if (error.message.includes('relation "config" does not exist') || error.message.includes('not found')) {
        spinner.text = 'Wallet database needs provisioning...';
        if (!agent.config.walletConfig) {
          throw new Error('Wallet config is required');
        }
        await agent.wallet.create(agent.config.walletConfig);
        await agent.initialize();
    } else {
      throw error;
    }
  }
  spinner.succeed('Agent initialized');
  
  // Note: The seed is now stored in the CheqdModule configuration
  // We've already cleared our local reference (cosmosPayerSeed) earlier
  
  if (!seedToUse) {
    throw new Error('Seed is empty after initialization!');
  }

  try {
    // Verify CheqdModule is accessible
    if (!agent.modules.cheqd) {
      throw new Error('CheqdModule not found in agent modules');
    }

    // Create or resolve Issuer DID on Cheqd
    let issuerDid = process.env.OVE_SERVICE_DID;
    
    if (!issuerDid) {
      spinner.start('Creating new Cheqd DID for issuer...');
      
      // Create Cheqd DID with verification method
      // Credo will generate the key pair automatically
      const didResult = await agent.dids.create({
        method: 'cheqd',
        secret: {
          verificationMethod: {
            id: 'key-1',
            type: 'Ed25519VerificationKey2020',
          },
        },
        options: {
          network: 'testnet',
          methodSpecificIdAlgo: 'uuid',
        },
      });
      
      if (didResult.didState.state !== 'finished' || !didResult.didState.did) {
        const reason = didResult.didState.reason || '';
        if (reason.includes('does not exist on chain') || reason.includes('insufficient funds')) {
           // Extract address from error if possible, or just guide user
           const match = reason.match(/Account '([^']+)'/);
           const address = match ? match[1] : 'your wallet address';
           console.error(`\n❌ FAUCET REQUIRED: The account ${address} needs funds.`);
           console.error(`👉 Go to https://testnet-faucet.cheqd.io/ and request tokens for: ${address}`);
           console.error(`   Then run this script again.\n`);
        }
        throw new Error('Failed to create DID: ' + JSON.stringify(didResult));
      }
      issuerDid = didResult.didState.did;
      spinner.succeed(`Created Issuer DID: ${issuerDid}`);
    } else {
      spinner.info(`Using existing Issuer DID: ${issuerDid}`);
    }

    // --- Register API Key Schema ---
    spinner.start('Registering API Key Schema...');
    const apiKeySchemaResult = await agent.modules.anoncreds.registerSchema({
      schema: {
        name: API_KEY_CREDENTIAL_SCHEMA.name,
        version: API_KEY_CREDENTIAL_SCHEMA.version,
        attrNames: API_KEY_CREDENTIAL_SCHEMA.attributes,
        issuerId: issuerDid,
      },
      options: {},
    });

    if (apiKeySchemaResult.schemaState.state !== 'finished') {
        // If it failed because it already exists, that's fine, we need the ID
        if (apiKeySchemaResult.schemaState.schemaId) {
             spinner.info(`Schema already exists: ${apiKeySchemaResult.schemaState.schemaId}`);
        } else {
             throw new Error('Failed to register API Key schema: ' + JSON.stringify(apiKeySchemaResult));
        }
    } else {
        spinner.succeed(`API Key Schema registered: ${apiKeySchemaResult.schemaState.schemaId}`);
    }
    const apiKeySchemaId = apiKeySchemaResult.schemaState.schemaId!;

    // --- Register API Key Cred Def ---
    spinner.start('Creating API Key Credential Definition...');
    const apiKeyCredDefResult = await agent.modules.anoncreds.registerCredentialDefinition({
      credentialDefinition: {
        schemaId: apiKeySchemaId,
        tag: 'default',
        issuerId: issuerDid,
      },
      options: {
        supportRevocation: false,
      },
    });

    if (apiKeyCredDefResult.credentialDefinitionState.state !== 'finished' && !apiKeyCredDefResult.credentialDefinitionState.credentialDefinitionId) {
      throw new Error('Failed to create API Key cred def: ' + JSON.stringify(apiKeyCredDefResult));
    }
    const apiKeyCredDefId = apiKeyCredDefResult.credentialDefinitionState.credentialDefinitionId!;
    spinner.succeed(`API Key Cred Def created: ${apiKeyCredDefId}`);


    // --- Register PoU Schema ---
    spinner.start('Registering PoU Schema...');
    const pouSchemaResult = await agent.modules.anoncreds.registerSchema({
      schema: {
        name: POU_SCHEMA.name,
        version: POU_SCHEMA.version,
        attrNames: POU_SCHEMA.attributes,
        issuerId: issuerDid,
      },
      options: {},
    });

    const pouSchemaId = pouSchemaResult.schemaState.schemaId!;
    spinner.succeed(`PoU Schema registered: ${pouSchemaId}`);

    // --- Register PoU Cred Def ---
    spinner.start('Creating PoU Credential Definition...');
    const pouCredDefResult = await agent.modules.anoncreds.registerCredentialDefinition({
      credentialDefinition: {
        schemaId: pouSchemaId,
        tag: 'default',
        issuerId: issuerDid,
      },
      options: {
        supportRevocation: false,
      },
    });

    const pouCredDefId = pouCredDefResult.credentialDefinitionState.credentialDefinitionId!;
    spinner.succeed(`PoU Cred Def created: ${pouCredDefId}`);

    spinner.stop();
    console.log('\n' + '='.repeat(80));
    console.log('✅ SUCCESS! Update your .env file with:');
    console.log('='.repeat(80));
    console.log(`OVE_SERVICE_DID=${issuerDid}`);
    console.log(`API_KEY_CRED_DEF_ID=${apiKeyCredDefId}`);
    console.log(`POU_CRED_DEF_ID=${pouCredDefId}`);
    console.log('='.repeat(80));

  } catch (error) {
    console.error('\n❌ Error:', error);
    throw error;
  } finally {
    await agent.shutdown();
  }
}

generateCredentialDefinition().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
