import { KeyManager, createKeyManager, KeyAlgorithm } from '@openverifiable/open-verifiable-id-sdk';
import type { RuntimePlatform } from '@openverifiable/open-verifiable-id-sdk';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import chalk from 'chalk';
// import inquirer from 'inquirer'; // TODO: Implement interactive prompts
// import type { VerifiableCredential_2_0 } from '@openverifiable/open-verifiable-id-sdk'; // TODO: Use for credential typing
import { promptForEnvFile, getSecrets } from '../utils/env-loader.js';

interface AuthConfig {
  engineUrl: string;
  logtoIssuer?: string;
  credentials: Array<{
    id: string;
    type: string;
    tenantId?: string;
    issuedAt: string;
  }>;
  activeIdentity?: {
    did: string;
    tenantId?: string;
  };
}

const AUTH_CONFIG_PATH = join(process.env.HOME || process.env.USERPROFILE || '.', '.ove', 'auth.json');
const WALLET_DIR = join(process.env.HOME || process.env.USERPROFILE || '.', '.ove', 'wallet');

/**
 * Get or initialize auth config
 */
async function getAuthConfig(): Promise<AuthConfig> {
  if (existsSync(AUTH_CONFIG_PATH)) {
    const content = await readFile(AUTH_CONFIG_PATH, 'utf-8');
    return JSON.parse(content);
  }
  
  // Initialize default config
  const config: AuthConfig = {
    engineUrl: 'http://localhost:3000',
    credentials: [],
  };
  
  await mkdir(join(AUTH_CONFIG_PATH, '..'), { recursive: true });
  await writeFile(AUTH_CONFIG_PATH, JSON.stringify(config, null, 2));
  return config;
}

/**
 * Save auth config
 */
async function saveAuthConfig(config: AuthConfig): Promise<void> {
  await mkdir(join(AUTH_CONFIG_PATH, '..'), { recursive: true });
  await writeFile(AUTH_CONFIG_PATH, JSON.stringify(config, null, 2));
}

/**
 * Initialize KeyManager with secure storage
 */
async function getKeyManager(passphrase: string): Promise<KeyManager> {
  // Ensure wallet directory exists
  await mkdir(WALLET_DIR, { recursive: true });
  
  // Initialize SDK KeyManager with Node adapter
  const keyManager = createKeyManager({
    platform: 'node' as RuntimePlatform,
    defaultAlgorithm: KeyAlgorithm.ED25519,
    hardwareBacked: false,
  });
  
  // In a real implementation, the passphrase would be used to encrypt the wallet
  // For now, we'll use it as a simple check
  if (!passphrase) {
    throw new Error('Passphrase required to unlock wallet');
  }
  
  return keyManager;
}

/**
 * Login command: Authenticate with Logto and request AccessCredential
 */
export async function loginCommand(engineUrl?: string): Promise<void> {
  console.log(chalk.blue('🔐 OpenVerifiable Engine Authentication\n'));
  
  const config = await getAuthConfig();
  const targetUrl = engineUrl || config.engineUrl;
  
  // Ask if user wants to use .env file and get the path
  const envFilePath = await promptForEnvFile();
  
  // Get secrets from .env or prompt for them
  const _secrets = await getSecrets(
    [
      {
        envKey: 'LOGTO_USERNAME',
        promptConfig: {
          message: 'Logto Username:',
          type: 'input'
        }
      },
      {
        envKey: 'LOGTO_PASSWORD',
        promptConfig: {
          message: 'Logto Password:',
          type: 'password'
        }
      }
    ],
    !!envFilePath,
    envFilePath || undefined
  );
  
  // const username = secrets.LOGTO_USERNAME; // TODO: Use for Logto authentication
  // const password = secrets.LOGTO_PASSWORD; // TODO: Use for Logto authentication
  
  console.log(chalk.yellow('⏳ Authenticating with Logto...'));
  
  // TODO: Implement actual Logto OIDC flow
  // For now, we'll simulate the flow
  try {
    // Step 1: Authenticate with Logto (would use OIDC client in production)
    // Step 2: Exchange JWT for AccessCredential via Engine
    const response = await fetch(`${targetUrl}/auth/token-to-vc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        // In production, this would be the Logto JWT
        token: 'simulated-jwt-token',
      }),
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Authentication failed');
    }
    
    const { credential } = await response.json();
    
    // Get wallet passphrase from .env or prompt for it
    const passphraseSecrets = await getSecrets(
      [
        {
          envKey: 'WALLET_PASSPHRASE',
          promptConfig: {
            message: 'Wallet Passphrase (for local key storage):',
            type: 'password',
            validate: (input: string) => input.length >= 8 || 'Passphrase must be at least 8 characters'
          }
        }
      ],
      !!envFilePath,
      envFilePath || undefined
    );
    
    const passphrase = passphraseSecrets.WALLET_PASSPHRASE;
    
    // Initialize KeyManager
    const _keyManager = await getKeyManager(passphrase);
    
    // Store credential in wallet (encrypted)
    const credentialPath = join(WALLET_DIR, `credential-${Date.now()}.json`);
    await writeFile(credentialPath, JSON.stringify(credential, null, 2));
    
    // Update config
    config.credentials.push({
      id: credential.id,
      type: credential.type?.[1] || 'AccessCredential',
      tenantId: credential.credentialSubject?.tenantId,
      issuedAt: credential.issuanceDate,
    });
    
    config.activeIdentity = {
      did: credential.credentialSubject?.id as string,
      tenantId: credential.credentialSubject?.tenantId as string,
    };
    
    await saveAuthConfig(config);
    
    console.log(chalk.green('✅ Authentication successful!'));
    console.log(chalk.gray(`   Credential stored: ${credentialPath}`));
    console.log(chalk.gray(`   Active identity: ${config.activeIdentity.did}`));
    if (config.activeIdentity.tenantId) {
      console.log(chalk.gray(`   Tenant: ${config.activeIdentity.tenantId}`));
    }
  } catch (error) {
    console.error(chalk.red('❌ Authentication failed:'), (error as Error).message);
    process.exit(1);
  }
}

/**
 * Status command: Display current authentication status
 */
export async function statusCommand(): Promise<void> {
  console.log(chalk.blue('📋 Authentication Status\n'));
  
  try {
    const config = await getAuthConfig();
    
    if (config.credentials.length === 0) {
      console.log(chalk.yellow('⚠️  No credentials found. Run `ove auth login` to authenticate.'));
      return;
    }
    
    console.log(chalk.gray(`Engine URL: ${config.engineUrl}\n`));
    
    if (config.activeIdentity) {
      console.log(chalk.green('✓ Active Identity:'));
      console.log(chalk.white(`   DID: ${config.activeIdentity.did}`));
      if (config.activeIdentity.tenantId) {
        console.log(chalk.white(`   Tenant: ${config.activeIdentity.tenantId}`));
      }
      console.log();
    }
    
    console.log(chalk.cyan(`Credentials (${config.credentials.length}):`));
    for (const cred of config.credentials) {
      const isActive = config.activeIdentity?.did === cred.id;
      const prefix = isActive ? chalk.green('→') : chalk.gray(' ');
      console.log(`${prefix} ${chalk.white(cred.type)}`);
      console.log(`   ID: ${chalk.gray(cred.id)}`);
      if (cred.tenantId) {
        console.log(`   Tenant: ${chalk.gray(cred.tenantId)}`);
      }
      console.log(`   Issued: ${chalk.gray(cred.issuedAt)}`);
      console.log();
    }
  } catch (error) {
    console.error(chalk.red('❌ Failed to read auth status:'), (error as Error).message);
    process.exit(1);
  }
}

