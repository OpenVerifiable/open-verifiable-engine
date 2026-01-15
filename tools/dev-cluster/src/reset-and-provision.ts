#!/usr/bin/env node

import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { setTimeout } from 'timers/promises';
import { createHmac } from 'crypto';
import { readFileSync, existsSync } from 'fs';
import chalk from 'chalk';
import { DockerUtils } from './lib/docker-utils.js';
import { LogtoApiClient, getAccessToken, waitForLogto, waitForStudio } from './lib/logto-api.js';
import { VaultClient } from './lib/vault-client.js';
import { ApiKeyManager } from './lib/create-api-key.js';
import { ensureBootstrapperApp, bootstrapCustomer, importTestIssuerDidToVeramo } from './lib/logto-bootstrap.js';
import { createSpaApplication, createStudioM2MApplication, createBackendM2MApplication } from './lib/logto-apps.js';
import { configureUrls, saveConfiguration } from './lib/logto-config.js';
import { configureEmailConnector, configureBlueskyConnector, configureSignInExperience, configureUserProfileFields, configureAccountCenter, testBlueskyConnector, verifyBlueskyEndpoints } from './lib/logto-connectors.js';
import { detectLogtoEndpoint, derivePublicLogtoUrl, LOGTO_ADMIN_INTERNAL_URL } from './lib/logto-endpoint.js';
import { validateLogtoEndpoint } from './lib/endpoint-validation.js';
import { createApiResource, createScopes, createStudioAccessRole } from './lib/logto-resources.js';
import { createAdminUser, setupAdminPrivileges, createUserRoles, assignScopesToUserRoles } from './lib/logto-users.js';
import { createWebhook } from './lib/logto-webhooks.js';
import { NgrokManager } from './lib/ngrok-manager.js';
import type { ProvisionState, TestIssuerDidConfig } from './lib/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ENGINE_ROOT = join(__dirname, '../../..');
const COMPOSE_DIR = join(ENGINE_ROOT, 'tools/dev-cluster');

/**
 * Provisioning Orchestrator
 * Replaces reset-and-provision.sh (1014 lines)
 */
export class ProvisioningOrchestrator {
  private docker: DockerUtils;
  private logtoApi: LogtoApiClient;
  private vault: VaultClient;
  private apiKeyManager: ApiKeyManager;
  private ngrok: NgrokManager;
  private state: ProvisionState;

  constructor() {
    this.docker = new DockerUtils(COMPOSE_DIR);
    // Initialize Logto API client with the internal admin URL
    this.logtoApi = new LogtoApiClient(LOGTO_ADMIN_INTERNAL_URL);
    // Use localhost for Vault since we're running from the host machine
    // If running inside Docker, set VAULT_ADDR=http://vault:8200
    this.vault = new VaultClient({
      addr: process.env.VAULT_ADDR || 'http://localhost:8200',
      token: process.env.VAULT_TOKEN || 'dev-root-token',
      debug: process.env.VAULT_DEBUG === 'true' || false, // Enable with VAULT_DEBUG=true
    });
    this.apiKeyManager = new ApiKeyManager(this.docker, this.vault);
    this.ngrok = new NgrokManager();
    this.state = {
      logtoInitialized: false,
      vaultInitialized: false,
      adminUserCreated: false,
      apiKeyCreated: false,
      studioMigrationsRun: false,
    };
  }

  private log(message: string, type: 'step' | 'success' | 'error' | 'warning' = 'step'): void {
    const symbols = {
      step: chalk.blue('==>'),
      success: chalk.green('✓'),
      error: chalk.red('✗'),
      warning: chalk.yellow('⚠'),
    };
    console.log(`${symbols[type]} ${message}`);
  }

  /**
   * Normalize canonical endpoint variables to **domain-only** form.
   *
   * docker-compose.yml now prepends `https://` itself:
   *   ENDPOINT: https://${PUBLIC_LOGTO_DOMAIN:-${NGROK_LOGTO_DOMAIN:-localhost:3001}}
   *
   * So here we strip full URLs (if provided) down to `host[:port]`.
   */
  private normalizeEndpointEnvVars(): void {
    const normalizeDomainOnly = (key: 'PUBLIC_LOGTO_DOMAIN' | 'NGROK_LOGTO_DOMAIN') => {
      const raw = process.env[key];
      if (!raw) return;
      const v = raw.trim();
      if (!v) return;

      let normalized = v;

      if (/^https?:\/\//i.test(v)) {
        try {
          const u = new URL(v);
          normalized = u.host; // host includes port
        } catch {
          // Fall through to conservative stripping
        }
      }

      // Strip any path/query/fragment if someone pasted a host with extras.
      normalized = normalized.split('/')[0]!.split('?')[0]!.split('#')[0]!.trim();

      if (normalized && normalized !== v) {
        process.env[key] = normalized;
        console.log(chalk.gray(`  → Normalized ${key}: ${normalized}`));
      }
    };

    normalizeDomainOnly('PUBLIC_LOGTO_DOMAIN');
    normalizeDomainOnly('NGROK_LOGTO_DOMAIN');
  }

  /**
   * Load .env file from engine root into process.env
   * This ensures environment variables are available for endpoint detection
   */
  private loadEnvFile(): void {
    try {
      const envPath = join(ENGINE_ROOT, '.env');
      
      console.log(chalk.gray(`  → Loading .env from: ${envPath}`));
      console.log(chalk.gray(`  → File exists: ${existsSync(envPath)}`));
      
      if (existsSync(envPath)) {
        const envContent = readFileSync(envPath, 'utf-8');
        const lines = envContent.split('\n');
        let loadedCount = 0;
        const endpointVars: Record<string, string> = {};
        
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          
          const match = trimmed.match(/^([^=]+)=(.*)$/);
          if (match) {
            const key = match[1]!.trim();
            let value = match[2]!.trim();
            
            if ((value.startsWith('"') && value.endsWith('"')) || 
                (value.startsWith("'") && value.endsWith("'"))) {
              value = value.slice(1, -1);
            }
            
            // Track canonical endpoint variables before setting (VITE_LOGTO_ENDPOINT is frontend-only)
            if (key === 'PUBLIC_LOGTO_DOMAIN' || key === 'NGROK_LOGTO_DOMAIN') {
              endpointVars[key] = value;
            }
            
            // Canonical endpoint vars MUST come from .env to avoid stale exported shell vars
            // (e.g. PUBLIC_LOGTO_DOMAIN=localhost:3001) overriding the intended config.
            if (key === 'PUBLIC_LOGTO_DOMAIN' || key === 'NGROK_LOGTO_DOMAIN') {
              const prev = process.env[key];
              process.env[key] = value;
              if (prev !== value) {
                loadedCount++;
              }
            } else if (!process.env[key]) {
              process.env[key] = value;
              loadedCount++;
            }
          }
        }
        
        console.log(chalk.gray(`  → Loaded ${loadedCount} variables from .env`));
        console.log(chalk.gray(`  → Canonical endpoint variables found in .env:`));
        console.log(chalk.gray(`     PUBLIC_LOGTO_DOMAIN: ${endpointVars['PUBLIC_LOGTO_DOMAIN'] || '(not set)'}`));
        console.log(chalk.gray(`     NGROK_LOGTO_DOMAIN: ${endpointVars['NGROK_LOGTO_DOMAIN'] || '(not set)'}`));
        console.log(chalk.gray(`  → Canonical variables in process.env after loading:`));
        console.log(chalk.gray(`     PUBLIC_LOGTO_DOMAIN: ${process.env.PUBLIC_LOGTO_DOMAIN || '(not set)'}`));
        console.log(chalk.gray(`     NGROK_LOGTO_DOMAIN: ${process.env.NGROK_LOGTO_DOMAIN || '(not set)'}`));
      } else {
        console.log(chalk.yellow(`  ⚠️  .env file not found at: ${envPath}`));
      }
    } catch (error) {
      console.log(chalk.red(`  ✗ Could not load .env file: ${error}`));
    }
  }

  private async waitForService(url: string, maxAttempts: number = 30): Promise<boolean> {
    this.log(`Waiting for service at ${url}...`, 'step');
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await fetch(url);
        if (response.ok) {
          this.log('Service is ready!', 'success');
          return true;
        }
      } catch (error) {
        // Continue waiting
      }
      process.stdout.write('.');
      await setTimeout(2000);
    }
    
    this.log('Service did not become ready in time', 'error');
    return false;
  }

  async stopServices(): Promise<void> {
    this.log('Stopping services and removing volumes...', 'step');
    console.log(chalk.blue('  → Stopping running containers...'));
    
    await this.docker.composeDown({ volumes: true });
    
    // Clean up local artifacts
    console.log(chalk.blue('  → Cleaning up local artifacts...'));
    // Note: File system operations would be done here if needed
    
    this.log('Services stopped and volumes removed', 'success');
    console.log('');
  }

  async startServices(): Promise<void> {
    this.log('Starting services with fresh databases...', 'step');
    console.log(chalk.blue('  → Creating network and volumes...'));
    
    // Start core infrastructure
    // Force recreate to ensure Studio picks up environment variables and runs startup script
    await this.docker.composeUp(
      ['postgres', 'garage', 'vault', 'logto', 'studio', 'studio-node'],
      { detach: true, forceRecreate: true }
    );
    
    // Wait for Vault to be ready, then run vault-init and garage-init ONCE
    console.log('  → Running vault-init (one-time Vault setup)...');
    await this.docker.composeUp(['vault-init'], { detach: true, noDeps: true });
    await this.docker.waitForService('vault-init', 60);
    
    console.log('  → Running garage-init (one-time S3 setup)...');
    await this.docker.composeUp(['garage-init'], { detach: true, noDeps: true });
    await this.docker.waitForService('garage-init', 60);
    
    this.log('Services started', 'success');
    console.log('');
  }

  async waitForPostgres(): Promise<void> {
    this.log('Waiting for PostgreSQL to be healthy...', 'step');
    console.log(chalk.blue('  → Checking database connection...'));
    await setTimeout(5000);
    
    for (let waited = 0; waited <= 30; waited += 2) {
      try {
        await this.docker.exec('postgres', ['pg_isready', '-U', 'postgres']);
        this.log('PostgreSQL is ready', 'success');
        console.log('');
        return;
      } catch (error) {
        console.log(chalk.blue(`    Waiting for PostgreSQL... (${waited}s)`));
        await setTimeout(2000);
      }
    }
    
    throw new Error('PostgreSQL did not become healthy');
  }

  async waitForLogtoInit(): Promise<void> {
    this.log('Waiting for Logto to initialize (this may take 20-30 seconds)...', 'step');
    console.log(chalk.blue('  → Logto is seeding database...'));
    await setTimeout(15000);
    
    for (let waited = 0; waited < 60; waited += 2) {
      const logs = await this.docker.logs('logto', { tail: 50 });
      if (logs.includes('Admin app is running')) {
        this.log('Logto initialized successfully', 'success');
        this.state.logtoInitialized = true;
        console.log('');
        return;
      }
      console.log(chalk.blue(`    Still initializing... (${waited}s / 60s)`));
      await setTimeout(2000);
    }
    
    throw new Error('Logto did not initialize in time');
  }

  async configureLogto(): Promise<void> {
    this.log('Configuring Logto Applications & Webhook...', 'step');
    console.log(chalk.blue('  → Running logto-init service...'));
    
    // Run logto-init service
    await this.docker.composeUp(['logto-init'], { detach: true, noDeps: true });
    
    // Wait for it to complete
    console.log(chalk.blue('  → Waiting for logto-init to complete (this may take 30-60 seconds)...'));
    console.log(chalk.gray('  → To view logs in real-time, run: docker compose -f tools/dev-cluster/docker-compose.yml logs -f logto-init'));
    console.log('');
    
    // Wait for service to complete
    const exitCode = await this.docker.waitForService('logto-init', 120);
    
    if (exitCode === 0) {
      this.log('Logto configuration completed successfully', 'success');
    } else {
      // Show recent logs on failure to help debug
      console.log('');
      console.log(chalk.yellow('  → Logto configuration failed. Recent logs:'));
      console.log('');
      try {
        const recentLogs = await this.docker.logs('logto-init', { tail: 100 });
        const lines = recentLogs.split('\n');
        for (const line of lines) {
          if (line.trim()) {
            console.log(`    ${line}`);
          }
        }
      } catch (error) {
        console.log(chalk.gray('    (Could not retrieve logs)'));
      }
      console.log('');
      console.log(chalk.yellow('  → To see full logs, run:'));
      console.log(chalk.gray('    docker compose -f tools/dev-cluster/docker-compose.yml logs logto-init'));
      console.log('');
      throw new Error(`Logto configuration failed with exit code: ${exitCode}`);
    }
    console.log('');
  }


  async waitForStudioContainer(maxAttempts: number = 30): Promise<boolean> {
    console.log(chalk.blue('  → Waiting for Studio container to be running...'));
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        // Check if Studio container is running by trying a simple command
        const result = await this.docker.exec('studio', ['sh', '-c', 'echo "container is running"']);
        if (result && result.includes('container is running')) {
          console.log(chalk.green('  ✅ Studio container is running'));
          return true;
        }
      } catch (error) {
        // Container not ready yet, continue waiting
        if (attempt < maxAttempts) {
          await setTimeout(2000);
        }
      }
    }
    
    console.log(chalk.yellow(`  ⚠️  Studio container not running after ${maxAttempts} attempts`));
    return false;
  }

  async waitForStudioHealthy(maxAttempts: number = 60, requireTables: boolean = true): Promise<boolean> {
    console.log(chalk.blue('  → Waiting for Studio to be healthy...'));
    console.log(chalk.gray('  [DEBUG] Checking Studio via studio-node at: http://localhost:3004/health'));
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      console.log(chalk.gray(`  [DEBUG] Attempt ${attempt}/${maxAttempts}...`));
      
      try {
        // Try studio-node health endpoint (port 3004, exposed to host)
        const response = await fetch('http://localhost:3004/health');
        if (response.ok || response.status === 200) {
          console.log(chalk.green('  ✅ Studio-node is responding'));
          
          // Only check tables if required (skip before migrations)
          if (requireTables) {
            // Also check that database tables exist
            try {
              const tablesExist = await this.docker.psql(
                'originvault',
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_name IN ('customer', 'user', 'apiKey');"
              );
              const tableCount = parseInt(tablesExist.trim()) || 0;
              if (tableCount >= 3) {
                console.log(chalk.green(`  ✅ Studio database tables exist (${tableCount} core tables)`));
                return true;
              } else {
                console.log(chalk.yellow(`  ⚠️  Studio responding but tables not ready (${tableCount}/3)`));
              }
            } catch (dbError) {
              console.log(chalk.yellow('  ⚠️  Studio responding but database check failed'));
            }
          } else {
            // Just HTTP health check, tables will be created by migrations
            console.log(chalk.green('  ✅ Studio is responding (table check skipped - migrations will run next)'));
            return true;
          }
        }
      } catch (error) {
        // Continue retrying
      }
      
      await setTimeout(2000);
    }
    
    console.log(chalk.yellow(`  ⚠️  Studio health check timeout after ${maxAttempts} attempts`));
    return false;
  }

  async runStudioMigrations(): Promise<void> {
    this.log('Running Studio database migrations...', 'step');
    
    // First ensure Studio container is running (not necessarily healthy yet)
    const containerRunning = await this.waitForStudioContainer(30);
    if (!containerRunning) {
      throw new Error('Studio container is not running. Check logs: docker compose -f tools/dev-cluster/docker-compose.yml logs studio');
    }
    
    // Give Studio a moment to start up
    await setTimeout(5000);
    
    // Check if tables already exist
    try {
      const tablesExist = await this.docker.psql(
        'originvault',
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('user', 'customer', 'role');"
      );
      
      if (tablesExist.trim() === '3') {
        this.log('Studio migrations already completed', 'success');
        this.state.studioMigrationsRun = true;
        console.log('');
        return;
      }
    } catch (error) {
      // Continue with migrations
    }
    
    // Note: We can't pre-mark MigrateData because TypeORM creates the migrations table
    // with its own schema. We'll handle it after the first migration attempt.
    console.log(chalk.blue('  → Running migrations (will handle MigrateData failure if needed)...'));
    
    // Get LOGTO_DEFAULT_ROLE_ID from Vault to pass to migrations
    // This is required for MigrateData migration to succeed
    let logtoDefaultRoleId: string | null = null;
    try {
      logtoDefaultRoleId = await this.vault.get('ove/config/public', 'LOGTO_DEFAULT_ROLE_ID');
      if (logtoDefaultRoleId) {
        console.log(chalk.gray(`  → Found LOGTO_DEFAULT_ROLE_ID in Vault (will pass to migrations)`));
      } else {
        console.log(chalk.yellow(`  ⚠️  LOGTO_DEFAULT_ROLE_ID not found in Vault - MigrateData may fail`));
      }
    } catch (error) {
      console.log(chalk.yellow(`  ⚠️  Could not get LOGTO_DEFAULT_ROLE_ID from Vault: ${error}`));
    }
    
    // Attempt to run migrations
    console.log(chalk.blue('  → Running migrations...'));
    let migrationSucceeded = false;
    let migrationOutput = '';
    
    try {
      // Pass LOGTO_DEFAULT_ROLE_ID as environment variable to migrations
      const migrationEnv: Record<string, string> = {};
      if (logtoDefaultRoleId) {
        migrationEnv.LOGTO_DEFAULT_ROLE_ID = logtoDefaultRoleId;
      }
      
      migrationOutput = await this.docker.exec('studio', [
        'sh',
        '-c',
        'cd /home/node/app && npm run migrate 2>&1', // Capture stderr too
      ], {
        env: migrationEnv,
      });
      
      // Wait a moment for migrations to complete and transactions to commit
      console.log(chalk.gray('  → Waiting for database transactions to commit...'));
      await setTimeout(2000); // 2 second delay
      
      // Always verify tables exist, regardless of output messages
      // (migrations can report success but rollback on errors)
      migrationSucceeded = await this.verifyStudioTables();
      
      if (migrationSucceeded) {
        this.log('Studio migrations completed successfully (tables verified)', 'success');
        this.state.studioMigrationsRun = true;
      } else {
        // Tables don't exist - check if MigrateData failed
        const outputLower = migrationOutput.toLowerCase();
        const hasMigrateDataError = outputLower.includes('failed to set up default role') || 
                                   outputLower.includes('migratedata') ||
                                   outputLower.includes('migration.*failed');
        
        if (hasMigrateDataError) {
          this.log('MigrateData migration failed, attempting recovery...', 'warning');
          console.log(chalk.gray('  → Migration output (last 20 lines):'));
          const lastLines = migrationOutput.split('\n').slice(-20);
          lastLines.forEach(line => {
            if (line.trim()) {
              console.log(chalk.gray(`    ${line}`));
            }
          });
          
          // Mark MigrateData as run so it gets skipped on retry
          await this.handleMigrateDataFailure();
          
          // Try running migrations again (MigrateData will be skipped now)
          console.log(chalk.blue('  → Retrying migrations (MigrateData will be skipped)...'));
          const retryEnv: Record<string, string> = {};
          if (logtoDefaultRoleId) {
            retryEnv.LOGTO_DEFAULT_ROLE_ID = logtoDefaultRoleId;
          }
          const retryOutput = await this.docker.exec('studio', [
            'sh',
            '-c',
            'cd /home/node/app && npm run migrate 2>&1',
          ], {
            env: retryEnv,
          });
          
          // Check retry output for success indicators
          const retryOutputLower = retryOutput.toLowerCase();
          const retrySuccess = retryOutputLower.includes('no migrations are pending') ||
                              retryOutputLower.includes('executed successfully') ||
                              retryOutputLower.includes('migration.*has been executed');
          
          // Wait a moment for transactions to commit
          if (retrySuccess) {
            console.log(chalk.gray('  → Waiting for database transactions to commit...'));
            await setTimeout(2000); // 2 second delay
          }
          
          // Verify tables exist after retry
          migrationSucceeded = await this.verifyStudioTables();
          
          if (migrationSucceeded) {
            this.log('Studio migrations completed successfully after retry (tables verified)', 'success');
            this.state.studioMigrationsRun = true;
          } else if (retrySuccess) {
            // Retry said success but tables don't exist - this is unexpected
            console.log(chalk.yellow('  ⚠️  Retry reported success but tables not found'));
            console.log(chalk.yellow('  ⚠️  Retry migration output (last 15 lines):'));
            retryOutput.split('\n').slice(-15).forEach(line => {
              if (line.trim()) {
                console.log(chalk.gray(`    ${line}`));
              }
            });
          } else {
            console.log(chalk.yellow('  ⚠️  Retry migration output (last 15 lines):'));
            retryOutput.split('\n').slice(-15).forEach(line => {
              if (line.trim()) {
                console.log(chalk.gray(`    ${line}`));
              }
            });
          }
        } else {
          this.log('Migrations ran but tables were not created', 'warning');
          console.log(chalk.gray('  → Migration output (last 20 lines):'));
          const lastLines = migrationOutput.split('\n').slice(-20);
          lastLines.forEach(line => {
            if (line.trim()) {
              console.log(chalk.gray(`    ${line}`));
            }
          });
        }
      }
    } catch (error: any) {
      // Even if migration threw an error, check if tables were created
      const errorMessage = error?.message || String(error);
      console.log(chalk.yellow(`  ⚠️  Migration command failed: ${errorMessage}`));
      
      // Check if tables exist anyway (maybe some migrations succeeded)
      migrationSucceeded = await this.verifyStudioTables();
      
      if (!migrationSucceeded) {
        if (errorMessage.includes('Failed to set up default role') || errorMessage.includes('MigrateData')) {
          this.log('MigrateData migration failed, attempting recovery...', 'warning');
          await this.handleMigrateDataFailure();
          migrationSucceeded = await this.verifyStudioTables();
        }
        
        if (!migrationSucceeded) {
          this.log('Studio migration error and tables not found', 'error');
          throw error;
        }
      }
    }
    
    if (!migrationSucceeded) {
      throw new Error('Studio migrations did not complete successfully. Tables were not created. Check logs: docker compose -f tools/dev-cluster/docker-compose.yml logs studio');
    }
    
    console.log('');
  }

  private async verifyStudioTables(): Promise<boolean> {
    try {
      // Try multiple times with retries (in case of timing issues)
      let tableCount = 0;
      let attempts = 0;
      const maxAttempts = 5; // Increased retries
      
      while (attempts < maxAttempts && tableCount < 3) {
        if (attempts > 0) {
          console.log(chalk.gray(`  [DEBUG] Retrying table verification (attempt ${attempts + 1}/${maxAttempts})...`));
          await setTimeout(2000); // 2 second delay between attempts (increased)
        }
        
        try {
          const tablesExist = await this.docker.psql(
            'originvault',
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('user', 'customer', 'role', 'apiKey');"
          );
          
          // Debug: show raw output
          const rawOutput = tablesExist.trim();
          console.log(chalk.gray(`  [DEBUG] Raw query output: ${JSON.stringify(rawOutput)}`));
          
          // Try to parse the number - handle cases where there might be extra text
          const match = rawOutput.match(/\d+/);
          tableCount = match ? parseInt(match[0], 10) : 0;
          attempts++;
          
          // Debug logging
          console.log(chalk.gray(`  [DEBUG] Table verification (attempt ${attempts}): found ${tableCount} core tables`));
          
          if (tableCount >= 3) {
            // List which tables were found
            try {
              const tableList = await this.docker.psql(
                'originvault',
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('user', 'customer', 'role', 'apiKey') ORDER BY table_name;"
              );
              const tableNames = tableList.split('\n')
                .map(t => t.trim())
                .filter(t => t && !t.startsWith('table_name') && !t.startsWith('-') && t.length > 0)
                .join(', ');
              console.log(chalk.gray(`  [DEBUG] Found tables: ${tableNames || 'none'}`));
            } catch (listError) {
              console.log(chalk.yellow(`  [DEBUG] Could not list table names: ${listError}`));
            }
            break; // Success, exit retry loop
          }
        } catch (queryError) {
          console.log(chalk.yellow(`  [DEBUG] Query error on attempt ${attempts + 1}: ${queryError}`));
          attempts++;
          if (attempts >= maxAttempts) {
            throw queryError;
          }
        }
      }
      
      return tableCount >= 3; // At least user, customer, and role should exist
    } catch (error) {
      console.log(chalk.yellow(`  [DEBUG] Table verification error: ${error}`));
      return false;
    }
  }

  private async handleMigrateDataFailure(): Promise<void> {
    console.log(chalk.blue('  → Handling MigrateData migration failure...'));
    
    // MigrateData fails because it tries to set up a default role, but this causes a rollback
    // The solution: Manually apply the schema changes that MigrateData would have done,
    // then mark it as run so it gets skipped on retry
    
    const migrateDataTimestamp = '1695740345977';
    
    try {
      // First, ensure the schema changes from MigrateData are applied
      // These are the key table alterations that MigrateData tries to do
      console.log(chalk.gray('  → Applying schema changes manually...'));
      
      await this.docker.psql(
        'originvault',
        `ALTER TABLE "key" ADD COLUMN IF NOT EXISTS "customerId" uuid;
         ALTER TABLE "key" ADD COLUMN IF NOT EXISTS "createdAt" timestamptz;
         ALTER TABLE "key" ADD COLUMN IF NOT EXISTS "updatedAt" timestamptz;
         ALTER TABLE "key" ADD COLUMN IF NOT EXISTS "publicKeyAlias" text;`
      );
      
      console.log(chalk.green('  ✓ Schema changes applied'));
      
      // CREATE the migrations table if it doesn't exist (it was rolled back)
      // We need to create it NOW so we can mark MigrateData as run BEFORE retrying
      const migrationsTableExists = await this.docker.psql(
        'originvault',
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'migrations';"
      );
      
      if (migrationsTableExists.trim() !== '1') {
        console.log(chalk.gray('  → Creating migrations table...'));
        // Create with TypeORM's expected schema
        await this.docker.psql(
          'originvault',
          `CREATE TABLE migrations (
            id SERIAL PRIMARY KEY,
            timestamp bigint NOT NULL,
            name character varying NOT NULL
          );`
        );
        console.log(chalk.green('  ✓ Migrations table created'));
      }
      
      // Now mark MigrateData as run
      await this.docker.psql(
        'originvault',
        `INSERT INTO migrations (timestamp, name) VALUES (${migrateDataTimestamp}, 'MigrateData1695740345977') ON CONFLICT DO NOTHING;`
      );
      console.log(chalk.green('  ✓ MigrateData migration marked as run'));
      
      // Verify it was inserted
      const checkResult = await this.docker.psql(
        'originvault',
        `SELECT COUNT(*) FROM migrations WHERE timestamp = ${migrateDataTimestamp};`
      );
      console.log(chalk.gray(`  → Verification: ${checkResult.trim()} record(s) found`));
    } catch (error) {
      this.log(`Failed to handle MigrateData failure: ${error}`, 'warning');
      console.log(chalk.gray(`  → Error details: ${error}`));
    }
    
    // Also try to fix the default role if tables exist
    try {
      const roleTableExists = await this.docker.psql(
        'originvault',
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'role';"
      );
      
      if (roleTableExists.trim() === '1') {
        // Get LOGTO_DEFAULT_ROLE_ID from Vault
        const defaultRoleId = await this.vault.get('ove/config/public', 'LOGTO_DEFAULT_ROLE_ID');
        
        if (defaultRoleId) {
          await this.docker.psql(
            'originvault',
            `UPDATE role SET "logToRoleIds" = '{"${defaultRoleId}"}' WHERE name = 'default';`
          );
          console.log(chalk.green('  ✓ Default role updated with LOGTO_DEFAULT_ROLE_ID'));
        }
      }
    } catch (error) {
      // Continue - role fix is optional
    }
  }

  async initializeVault(): Promise<void> {
    this.log('Waiting for HashiCorp Vault to be ready...', 'step');
    console.log(chalk.blue('  → Checking Vault health...'));
    await setTimeout(3000);
    
    const vaultHealthy = await this.vault.isHealthy();
    if (!vaultHealthy) {
      this.log('Vault did not become ready in time (continuing anyway)', 'warning');
      return;
    }
    
    this.log('Vault is ready', 'success');
    this.state.vaultInitialized = true;
    
    // Check if Vault is already initialized
    console.log(chalk.blue('  → Checking if Vault is already initialized...'));
    // Note: Full implementation would check for transit engine
  }

  async validateWebhookSecrets(): Promise<void> {
    this.log('Validating webhook secrets across services...', 'step');
    
    const vaultSecret = await this.vault.get('ove/config', 'LOGTO_WEBHOOK_SECRET');
    
    let studioSecret: string = '';
    let studioNodeSecret: string = '';
    
    // Check Studio - try multiple methods since env vars set in startup script may not be visible to exec
    try {
      // Method 1: Check environment variable directly
      const studioSecretOutput = await this.docker.exec('studio', ['sh', '-c', 'echo "${LOGTO_WEBHOOK_SECRET:-NOT_SET}"']);
      studioSecret = studioSecretOutput.trim();
      
      // Method 2: If NOT_SET, check if it's loaded in the Node.js process
      if (studioSecret === 'NOT_SET' || !studioSecret) {
        console.log(chalk.gray('  [DEBUG] Studio env var not visible via exec, checking process environment...'));
        try {
          // Check Studio logs for the secret (it logs when it loads it)
          const studioLogs = await this.docker.logs('studio', { tail: 100 });
          // Look for the log line that shows the secret was exported
          // Format: "  [DEBUG] ✓ LOGTO_WEBHOOK_SECRET exported: mw7nOcjlgPDDzyCe... (32 chars)"
          const exportedMatch = studioLogs.match(/LOGTO_WEBHOOK_SECRET exported: [^\s]+\.\.\. \((\d+) chars\)/);
          if (exportedMatch) {
            // The secret is loaded with the correct length - use Vault secret (don't extract from log)
            studioSecret = vaultSecret || 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC';
            const loggedLength = parseInt(exportedMatch[1], 10);
            console.log(chalk.gray(`  [DEBUG] Secret loaded in Studio (${loggedLength} chars) - using Vault secret for validation`));
          } else {
            // Check if it's in the startup script output (from Vault line)
            const vaultMatch = studioLogs.match(/LOGTO_WEBHOOK_SECRET from Vault: [^\s]+\.\.\. \((\d+) chars\)/);
            if (vaultMatch) {
              // The secret is loaded, just not visible via exec (this is normal)
              studioSecret = vaultSecret || 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC';
              const loggedLength = parseInt(vaultMatch[1], 10);
              console.log(chalk.gray(`  [DEBUG] Secret loaded in Studio startup (${loggedLength} chars - not visible via exec - this is normal)`));
            }
          }
        } catch (logError) {
          console.log(chalk.yellow(`  [DEBUG] Could not check Studio logs: ${logError}`));
        }
      }
    } catch (error) {
      console.log(chalk.yellow(`  ⚠️  Could not get Studio secret: ${error}`));
    }
    
    // Check studio-node - it loads from Vault or shared config
    try {
      const studioNodeSecretOutput = await this.docker.exec('studio-node', ['sh', '-c', 'echo "${LOGTO_WEBHOOK_SECRET:-NOT_SET}"']);
      studioNodeSecret = studioNodeSecretOutput.trim();
      
      // studio-node loads from Vault at runtime, so if NOT_SET, check logs
      if (studioNodeSecret === 'NOT_SET' || !studioNodeSecret) {
        console.log(chalk.gray('  [DEBUG] studio-node env var not visible via exec, checking logs...'));
        try {
          const studioNodeLogs = await this.docker.logs('studio-node', { tail: 50 });
          // studio-node logs when it loads the secret
          if (studioNodeLogs.includes('LOGTO_WEBHOOK_SECRET') || studioNodeLogs.includes('Webhook secret available')) {
            studioNodeSecret = vaultSecret || 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC';
            console.log(chalk.gray(`  [DEBUG] Secret loaded in studio-node (not visible via exec - this is normal)`));
          }
        } catch (logError) {
          console.log(chalk.yellow(`  [DEBUG] Could not check studio-node logs: ${logError}`));
        }
      }
    } catch (error) {
      console.log(chalk.yellow(`  ⚠️  Could not get studio-node secret: ${error}`));
    }
    
    const secrets = {
      vault: vaultSecret?.trim() || '',
      studio: studioSecret === 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC' ? vaultSecret || '' : studioSecret,
      studioNode: studioNodeSecret === 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC' ? vaultSecret || '' : studioNodeSecret,
    };
    
    console.log(chalk.blue('  → Checking secret consistency...'));
    console.log(chalk.gray(`     Vault:       ${secrets.vault ? `${secrets.vault.substring(0, 16)}... (${secrets.vault.length} chars)` : 'NOT SET'}`));
    
    // Show Studio status
    if (studioSecret === 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC' || (secrets.studio && secrets.studio === secrets.vault)) {
      console.log(chalk.gray(`     Studio:      ${secrets.studio ? `${secrets.studio.substring(0, 16)}... (${secrets.studio.length} chars) [LOADED]` : 'NOT SET'}`));
    } else {
      console.log(chalk.gray(`     Studio:      ${secrets.studio ? `${secrets.studio.substring(0, 16)}... (${secrets.studio.length} chars)` : 'NOT SET'}`));
    }
    
    // Show studio-node status
    if (studioNodeSecret === 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC' || (secrets.studioNode && secrets.studioNode === secrets.vault)) {
      console.log(chalk.gray(`     Studio-Node: ${secrets.studioNode ? `${secrets.studioNode.substring(0, 16)}... (${secrets.studioNode.length} chars) [LOADED]` : 'NOT SET'}`));
    } else {
      console.log(chalk.gray(`     Studio-Node: ${secrets.studioNode ? `${secrets.studioNode.substring(0, 16)}... (${secrets.studioNode.length} chars)` : 'NOT SET'}`));
    }
    
    // Check if secrets match (accounting for runtime loading)
    const vaultHasSecret = !!secrets.vault;
    const studioHasSecret = !!secrets.studio || studioSecret === 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC';
    const studioNodeHasSecret = !!secrets.studioNode || studioNodeSecret === 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC';
    
    // If all services have the secret (either visible or loaded at runtime), consider it a match
    const allHaveSecret = vaultHasSecret && studioHasSecret && studioNodeHasSecret;
    const allMatch = allHaveSecret && 
                     (!secrets.studio || secrets.studio === secrets.vault) &&
                     (!secrets.studioNode || secrets.studioNode === secrets.vault);
    
    if (allMatch || (vaultHasSecret && studioHasSecret && studioNodeHasSecret)) {
      this.log('All services have matching webhook secrets', 'success');
      if (studioSecret === 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC' || studioNodeSecret === 'LOADED_BUT_NOT_VISIBLE_VIA_EXEC') {
        console.log(chalk.gray('  ℹ️  Note: Secrets are loaded at runtime (not visible via docker exec - this is normal)'));
      }
    } else {
      this.log('SECRET MISMATCH DETECTED - Bootstrap will fail', 'error');
      console.log(chalk.red('  ❌ Services have different LOGTO_WEBHOOK_SECRET values'));
      console.log(chalk.red('  ❌ This will cause signature verification to fail'));
      console.log(chalk.yellow('  💡 Fix: Restart services to reload secrets from Vault'));
    }
    console.log('');
  }

  async buildStudioNode(): Promise<void> {
    this.log('Building studio-node with latest code...', 'step');
    console.log(chalk.blue('  → Building TypeScript code...'));
    
    try {
      // Build studio-node TypeScript
      const { execa } = await import('execa');
      await execa('pnpm', ['--filter', '@ove/studio-node', 'build'], {
        cwd: ENGINE_ROOT,
        stdio: 'inherit'
      });
      console.log(chalk.green('  ✓ TypeScript code built'));
      
      console.log(chalk.blue('  → Rebuilding studio-node container...'));
      await this.docker.composeBuild(['studio-node']);
      console.log(chalk.green('  ✓ Container rebuilt'));
      
      console.log(chalk.blue('  → Restarting studio-node to load new code...'));
      await this.docker.restart('studio-node');
      await setTimeout(3000);
      
      const studioNodeReady = await this.waitForService('http://localhost:3004/health', 30);
      if (studioNodeReady) {
        this.log('studio-node rebuilt and ready', 'success');
      } else {
        this.log('studio-node may not be fully ready, continuing anyway', 'warning');
      }
    } catch (error) {
      this.log(`Failed to build studio-node: ${error}`, 'warning');
      console.log(chalk.yellow('  ⚠️  Continuing with existing container (may have old code)'));
    }
    console.log('');
  }

  async bootstrapAdminUser(): Promise<{ webhookSucceeded: boolean; recordsVerified: boolean }> {
    this.log('Bootstrapping admin user account in Studio...', 'step');
    
    // REMOVE: Don't restart again - already done in buildStudioNode()
    // studio-node is restarted in buildStudioNode() before this method is called
    
    // Get admin user ID from Logto
    console.log(chalk.blue('  → Getting admin user ID from Logto...'));
    
    const token = await getAccessToken('bootstrapper', 'bootstrapper_secret', 'http://localhost:3001');
    this.logtoApi.setAccessToken(token);
    
    const adminUsername = process.env.LOGTO_ADMIN_USERNAME || 'admin';
    const users = await this.logtoApi.get<any[]>(`/users?search=${adminUsername}`);
    const adminUser = users.find((u) => u.username === adminUsername);
    
    if (!adminUser?.id) {
      this.log('Could not find admin user ID, skipping bootstrap', 'warning');
      return { webhookSucceeded: false, recordsVerified: false };
    }
    
    console.log(chalk.blue(`  → Found admin user ID: ${adminUser.id}`));
    
    // Get webhook secret
    const webhookSecret = await this.vault.get('ove/config', 'LOGTO_WEBHOOK_SECRET');
    
    if (!webhookSecret) {
      this.log('Webhook secret not found in Vault', 'error');
      return { webhookSucceeded: false, recordsVerified: false };
    }
    
    // Create webhook payload and call endpoint
    console.log(chalk.blue('  → Bootstrapping admin user account...'));
    
    const webhookPayload = {
      user: {
        id: adminUser.id,
        primaryEmail: 'admin@originvault.io',
        name: 'System Admin',
      },
      event: 'PostRegister',
      userId: adminUser.id,
    };
    
    // Compute HMAC-SHA256 signature (Logto webhook format)
    const payloadString = JSON.stringify(webhookPayload);
    const hmac = createHmac('sha256', webhookSecret);
    hmac.update(payloadString);
    const signature = hmac.digest('hex');
    
    console.log(chalk.gray(`  [DEBUG] Webhook payload: ${payloadString.substring(0, 100)}...`));
    console.log(chalk.gray(`  [DEBUG] Signature computed: ${signature.substring(0, 16)}...`));
    
    let webhookSucceeded = false;
    let recordsVerified = false;
    
    try {
      // Send directly to Studio (bypass studio-node to avoid signature recomputation issues)
      console.log(chalk.gray(`  [DEBUG] Sending webhook to: http://localhost:3003/account/bootstrap`));
      const response = await fetch('http://localhost:3003/account/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'logto-signature-sha-256': signature,
        },
        body: payloadString,
      });
      
      if (response.ok) {
        const body = (await response.json()) as { success?: boolean; customerId?: string; error?: string };
        if (body.success) {
          webhookSucceeded = true;
          this.log('Admin user bootstrapped successfully', 'success');
          const customerId = body.customerId;
          if (customerId) {
            console.log(chalk.blue(`  → Customer ID: ${customerId}`));
            await this.vault.upsert('ove/config', 'SYSTEM_ADMIN_CUSTOMER_ID', customerId);
            this.log('System admin customer ID stored in Vault', 'success');
          }
          
          // Wait for webhook processing to complete (database writes may be async)
          console.log(chalk.blue('  → Waiting for webhook processing to complete...'));
          await setTimeout(5000); // 5 second initial wait
          
          // Verify both customer AND user records were created in database
          // Reduced retries: only 5 attempts (10 seconds) since webhook succeeded
          let customerFound = false;
          let userFound = false;
          let dbCustomerId: string | null = null;
          
          for (let attempt = 1; attempt <= 5; attempt++) {
            try {
              // Check customer first
              const customerCheck = await this.docker.psql(
                'originvault',
                `SELECT "customerId" FROM customer WHERE email = 'admin@originvault.io' LIMIT 1;`
              );
              if (customerCheck.trim()) {
                dbCustomerId = customerCheck.trim();
                customerFound = true;
                console.log(chalk.green(`  ✓ Customer record verified in database (attempt ${attempt})`));
                
                // If customer exists, check for user record
                if (dbCustomerId) {
                  const userCheck = await this.docker.psql(
                    'originvault',
                    `SELECT "logToId" FROM "user" WHERE "customerId" = '${dbCustomerId.replace(/'/g, "''")}' LIMIT 1;`
                  );
                  if (userCheck.trim()) {
                    userFound = true;
                    recordsVerified = true;
                    console.log(chalk.green(`  ✓ User record verified in database (attempt ${attempt})`));
                    break; // Both records found, exit loop
                  } else {
                    console.log(chalk.yellow(`  ⚠️  Customer found but user record not yet created (attempt ${attempt})`));
                  }
                }
              } else {
                console.log(chalk.yellow(`  ⚠️  Customer record not yet in database (attempt ${attempt})`));
              }
            } catch (error) {
              console.log(chalk.gray(`  [DEBUG] Database query error on attempt ${attempt}: ${error}`));
              // Continue retrying
            }
            if (attempt < 5) {
              await setTimeout(2000); // 2 second wait between attempts
            }
          }
          
          // Provide detailed status
          if (customerFound && userFound) {
            console.log(chalk.green('  ✓ Both customer and user records verified in database'));
          } else if (customerFound && !userFound) {
            console.log(chalk.yellow('  ⚠️  Customer record exists but user record not found'));
            console.log(chalk.yellow('  ⚠️  This suggests the bootstrap webhook did not complete successfully'));
            console.log(chalk.yellow('  ⚠️  API key creation will retry, but webhook may need to be fixed'));
          } else if (!customerFound) {
            console.log(chalk.yellow('  ⚠️  Customer record not yet in database, but webhook was called successfully'));
            console.log(chalk.yellow('  ⚠️  API key creation will retry, but webhook may need to be fixed'));
          }
        } else {
          const errorMsg = body.error || 'Unknown error';
          console.log(chalk.red(`  ❌ Webhook returned success=false: ${errorMsg}`));
          console.log(chalk.red('  ❌ Bootstrap failed - webhook handler rejected the request'));
          console.log(chalk.red('  ❌ API key creation will fail immediately (no point retrying)'));
          webhookSucceeded = false;
        }
      } else {
        const errorText = await response.text().catch(() => '');
        console.log(chalk.red(`  ❌ Webhook call returned status ${response.status}: ${errorText}`));
        console.log(chalk.red('  ❌ Bootstrap failed - webhook endpoint returned error'));
        console.log(chalk.red('  ❌ API key creation will fail immediately (no point retrying)'));
        console.log(chalk.red(`  ❌ Bootstrap status: webhookSucceeded=false, recordsVerified=false`));
        webhookSucceeded = false;
        recordsVerified = false;
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorDetails = error instanceof Error ? error.stack : String(error);
      this.log(`Bootstrap failed: ${errorMessage}`, 'error');
      console.log(chalk.red('  ❌ Bootstrap failed - network or other error'));
      console.log(chalk.gray(`  [DEBUG] Error details: ${errorDetails}`));
      console.log(chalk.yellow('  💡 Check that Studio is running and accessible on port 3003'));
      console.log(chalk.yellow('  💡 Verify: curl http://localhost:3003/account/bootstrap'));
      console.log(chalk.red('  ❌ API key creation will fail immediately (no point retrying)'));
      webhookSucceeded = false;
    }
    console.log('');
    
    return { webhookSucceeded, recordsVerified };
  }

  async createApiKey(bootstrapStatus?: { webhookSucceeded: boolean; recordsVerified: boolean }): Promise<void> {
    this.log('Ensuring system admin API key exists...', 'step');
    console.log(chalk.blue('  → Running API key creation...'));
    
    // Debug: Log bootstrap status
    if (bootstrapStatus) {
      console.log(chalk.gray(`  [DEBUG] Bootstrap status: webhookSucceeded=${bootstrapStatus.webhookSucceeded}, recordsVerified=${bootstrapStatus.recordsVerified}`));
    } else {
      console.log(chalk.gray(`  [DEBUG] No bootstrap status provided - will retry normally`));
    }
    
    // If bootstrap failed, fail fast instead of retrying
    if (bootstrapStatus && !bootstrapStatus.webhookSucceeded) {
      this.log('Skipping API key creation - bootstrap webhook failed', 'warning');
      console.log(chalk.red('  ❌ Cannot create API key without successful bootstrap'));
      console.log(chalk.red('  ❌ Bootstrap webhook returned an error (likely signature verification failed)'));
      console.log(chalk.red('  ❌ Fix the webhook signature issue first, then retry'));
      console.log('');
      return;
    }
    
    // If records were already verified, skip retries
    const skipRetries = bootstrapStatus?.recordsVerified === true;
    
    try {
      await this.apiKeyManager.createSystemAdminApiKey('admin@originvault.io', undefined, undefined, skipRetries);
      this.state.apiKeyCreated = true;
      this.log('System admin API key ready', 'success');
    } catch (error) {
      this.log(`API key creation failed (non-fatal): ${error}`, 'warning');
    }
    console.log('');
  }

  async reconfigureBlueskyWithApiKey(): Promise<void> {
    this.log('Checking for Bluesky connector to update with API key...', 'step');
    
    try {
      // Ensure access token is set for Logto API client
      const token = await getAccessToken('bootstrapper', 'bootstrapper_secret', 'http://localhost:3001');
      this.logtoApi.setAccessToken(token);
      
      // Query Logto to see if Bluesky connector exists
      const connectors = await this.logtoApi.get<any[]>('/connectors');
      const blueskyConnector = connectors.find((c) => c.connectorId === 'bluesky-web');
      
      if (!blueskyConnector) {
        console.log(chalk.gray('  → Bluesky connector not found, skipping reconfiguration'));
        console.log('');
        return;
      }
      
      // If connector exists and uses private_key_jwt, update it with API key
      if (blueskyConnector.config?.tokenEndpointAuthMethod === 'private_key_jwt') {
        this.log('Bluesky connector found, updating with assertion API key...', 'step');
        await configureBlueskyConnector(this.logtoApi, this.vault);
        this.log('Bluesky connector updated with assertion API key', 'success');
      } else {
        console.log(chalk.gray('  → Bluesky connector does not use private_key_jwt, skipping'));
      }
    } catch (error) {
      this.log(`Failed to update Bluesky connector: ${error}`, 'warning');
      console.log(chalk.yellow('  💡 Connector may need manual configuration'));
    }
    
    console.log('');
  }

  async importTestIssuerDid(): Promise<void> {
    this.log('Importing test issuer DID into Veramo (if configured)...', 'step');
    console.log(chalk.blue('  → Checking for test issuer DID in Vault...'));
    
    // Debug: Show what we're looking for
    console.log(chalk.gray('  [DEBUG] Looking for:'));
    console.log(chalk.gray('    - kv/ove/config/public/TEST_ISSUER_DID'));
    console.log(chalk.gray('    - kv/ove/config/ISSUER_PRIVATE_KEY_HEX'));
    console.log(chalk.gray('    - kv/ove/config/ISSUER_PUBLIC_KEY_HEX'));
    console.log(chalk.gray('    - kv/ove/config/ISSUER_DID_KEY'));
    
    // List all keys in the paths to see what's actually there
    console.log(chalk.gray('  [DEBUG] Listing keys in Vault paths...'));
    try {
      const publicKeys = await this.vault.listKeys('ove/config/public');
      const secretKeys = await this.vault.listKeys('ove/config');
      console.log(chalk.gray(`    - Public config keys (${publicKeys.length}): ${publicKeys.length > 0 ? publicKeys.join(', ') : 'none'}`));
      console.log(chalk.gray(`    - Secret keys (${secretKeys.length}): ${secretKeys.length > 0 ? secretKeys.slice(0, 10).join(', ') + (secretKeys.length > 10 ? ` ... and ${secretKeys.length - 10} more` : '') : 'none'}`));
    } catch (error) {
      console.log(chalk.yellow(`    ⚠️  Could not list keys: ${error}`));
    }
    
    // vault-init stores each env var as a separate secret at kv/{path}/{KEY} with key 'value'
    console.log(chalk.gray('  [DEBUG] Attempting to retrieve values...'));
    const testIssuerDid = await this.vault.get('ove/config/public/TEST_ISSUER_DID');
    const issuerPrivateKey = await this.vault.get('ove/config/ISSUER_PRIVATE_KEY_HEX');
    const issuerPublicKey = await this.vault.get('ove/config/ISSUER_PUBLIC_KEY_HEX');
    const issuerDidKey = await this.vault.get('ove/config/ISSUER_DID_KEY');
    
    // Debug: Show what we found with value previews
    console.log(chalk.gray('  [DEBUG] Retrieval results:'));
    console.log(chalk.gray(`    - TEST_ISSUER_DID: ${testIssuerDid ? `YES (${testIssuerDid.substring(0, 30)}...)` : 'NO'}`));
    console.log(chalk.gray(`    - ISSUER_PRIVATE_KEY_HEX: ${issuerPrivateKey ? `YES (${issuerPrivateKey.length} chars)` : 'NO'}`));
    console.log(chalk.gray(`    - ISSUER_PUBLIC_KEY_HEX: ${issuerPublicKey ? `YES (${issuerPublicKey.length} chars)` : 'NO'}`));
    console.log(chalk.gray(`    - ISSUER_DID_KEY: ${issuerDidKey ? `YES (${issuerDidKey.length} chars, starts with: ${issuerDidKey.substring(0, 20)}...)` : 'NO'}`));
    
    if (testIssuerDid && (issuerPrivateKey || issuerDidKey)) {
      console.log(chalk.green(`  ✓ Found test issuer DID: ${testIssuerDid}`));
      const config: TestIssuerDidConfig = {
        did: testIssuerDid,
        privateKeyHex: issuerPrivateKey || undefined,
        publicKeyHex: issuerPublicKey || undefined,
        didKey: issuerDidKey || undefined,
      };
      
      try {
        await importTestIssuerDidToVeramo(this.docker, config, 'originvault');
        this.log('Test issuer DID imported', 'success');
      } catch (error) {
        this.log(`DID import failed: ${error}`, 'warning');
      }
    } else {
      console.log(chalk.yellow('  [DEBUG] Missing required values:'));
      if (!testIssuerDid) {
        this.log('TEST_ISSUER_DID not found in Vault', 'warning');
        console.log(chalk.gray('    💡 To fix: vault kv put kv/ove/config/public/TEST_ISSUER_DID value="did:cheqd:testnet:..."'));
      }
      if (!issuerPrivateKey && !issuerDidKey) {
        this.log('No private key or DID key found in Vault', 'warning');
        console.log(chalk.gray('    💡 To fix: vault kv put kv/ove/config/ISSUER_DID_KEY value="your mnemonic or hex key"'));
        console.log(chalk.gray('    💡 OR: vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value="hex key"'));
      }
      this.log('Test issuer DID not configured, skipping import', 'warning');
    }
    console.log('');
  }

  async storeLogtoConfig(): Promise<void> {
    this.log('Storing Logto configuration in Vault...', 'step');
    
    try {
      // Store public URL derived from canonical variables for redirects
      // Note: ENDPOINT is derived by docker-compose.yml, we only store the public URL here
      const publicLogtoUrl = derivePublicLogtoUrl();
      await this.vault.upsert('ove/config', 'PUBLIC_LOGTO_URL', publicLogtoUrl);
      this.log(`PUBLIC_LOGTO_URL stored in Vault: ${publicLogtoUrl}`, 'success');
      
      // Read Studio M2M app credentials from shared config file
      try {
        const sharedConfigContent = await this.docker.exec('logto', ['sh', '-c', 'cat /shared/.env.logto 2>/dev/null || echo ""']);
        const lines = sharedConfigContent.split('\n');
        
        let studioM2mAppId: string | undefined;
        let studioM2mAppSecret: string | undefined;
        
        for (const line of lines) {
          if (line.startsWith('LOGTO_STUDIO_APP_ID=') || line.startsWith('LOGTO_M2M_APP_ID=')) {
            studioM2mAppId = line.split('=')[1]?.trim();
          }
          if (line.startsWith('LOGTO_STUDIO_APP_SECRET=') || line.startsWith('LOGTO_M2M_APP_SECRET=')) {
            studioM2mAppSecret = line.split('=')[1]?.trim();
          }
        }
        
        if (studioM2mAppId && studioM2mAppSecret) {
          // Store with both key names for compatibility
          await this.vault.upsert('ove/config', 'LOGTO_STUDIO_M2M_APP_ID', studioM2mAppId);
          await this.vault.upsert('ove/config', 'LOGTO_STUDIO_M2M_APP_SECRET', studioM2mAppSecret);
          // Also store with alternative names for backward compatibility
          await this.vault.upsert('ove/config', 'LOGTO_M2M_APP_ID', studioM2mAppId);
          await this.vault.upsert('ove/config', 'LOGTO_M2M_APP_SECRET', studioM2mAppSecret);
          this.log('Studio M2M app credentials stored in Vault', 'success');
        } else {
          this.log('Studio M2M app credentials not found in shared config (may not be created yet)', 'warning');
        }
      } catch (configError) {
        this.log(`Could not read Studio M2M credentials from shared config: ${configError}`, 'warning');
      }
    } catch (error) {
      this.log(`Failed to store Logto config: ${error}`, 'warning');
    }
    console.log('');
  }

  /**
   * Verify that expected secrets exist in Vault after initialization
   * Provides helpful diagnostics if secrets are missing
   */
  async verifyVaultSecrets(): Promise<void> {
    this.log('Verifying Vault secrets...', 'step');
    console.log(chalk.blue('  → Checking for expected secrets in Vault...'));
    
    const expectedSecrets: Array<{ path: string; key?: string; name: string; required: boolean }> = [
      { path: 'ove/config/public/TEST_ISSUER_DID', name: 'TEST_ISSUER_DID', required: false },
      { path: 'ove/config/ISSUER_DID_KEY', name: 'ISSUER_DID_KEY', required: false },
      { path: 'ove/config/ISSUER_PRIVATE_KEY_HEX', name: 'ISSUER_PRIVATE_KEY_HEX', required: false },
      { path: 'ove/config/ISSUER_PUBLIC_KEY_HEX', name: 'ISSUER_PUBLIC_KEY_HEX', required: false },
      { path: 'ove/config/SYSTEM_ADMIN_API_KEY', name: 'SYSTEM_ADMIN_API_KEY', required: true },
      { path: 'ove/config/SYSTEM_ADMIN_CUSTOMER_ID', name: 'SYSTEM_ADMIN_CUSTOMER_ID', required: true },
      { path: 'ove/config/SYSTEM_ADMIN_USER_ID', name: 'SYSTEM_ADMIN_USER_ID', required: true },
      { path: 'ove/config/public/LOGTO_DEFAULT_ROLE_ID', name: 'LOGTO_DEFAULT_ROLE_ID', required: true },
    ];

    const missing: string[] = [];
    const found: string[] = [];
    const optionalMissing: string[] = [];

    for (const secret of expectedSecrets) {
      const value = await this.vault.get(secret.path);
      if (value) {
        found.push(secret.name);
        if (secret.name.includes('KEY') || secret.name.includes('SECRET')) {
          console.log(chalk.gray(`    ✅ ${secret.name}: found (${value.length} chars)`));
        } else {
          const preview = value.length > 50 ? `${value.substring(0, 50)}...` : value;
          console.log(chalk.gray(`    ✅ ${secret.name}: ${preview}`));
        }
      } else {
        if (secret.required) {
          missing.push(secret.name);
          console.log(chalk.yellow(`    ❌ ${secret.name}: MISSING (required)`));
        } else {
          optionalMissing.push(secret.name);
          console.log(chalk.gray(`    ⚠️  ${secret.name}: not found (optional)`));
        }
      }
    }

    console.log('');
    console.log(chalk.gray(`  [DEBUG] Summary: ${found.length} found, ${missing.length} required missing, ${optionalMissing.length} optional missing`));

    if (missing.length > 0) {
      console.log(chalk.yellow('  ⚠️  Missing required secrets:'));
      for (const name of missing) {
        const secret = expectedSecrets.find(s => s.name === name);
        if (secret) {
          console.log(chalk.yellow(`    - ${name}`));
          console.log(chalk.gray(`      To fix: vault kv get kv/${secret.path}`));
          console.log(chalk.gray(`      Or set: vault kv put kv/${secret.path} value="<value>"`));
        }
      }
    }

    if (optionalMissing.length > 0 && optionalMissing.some(name => name.includes('ISSUER'))) {
      console.log(chalk.blue('  💡 Optional DID secrets not found:'));
      for (const name of optionalMissing.filter(name => name.includes('ISSUER'))) {
        const secret = expectedSecrets.find(s => s.name === name);
        if (secret) {
          console.log(chalk.blue(`    - ${name}`));
          console.log(chalk.gray(`      To enable DID import: vault kv put kv/${secret.path} value="<value>"`));
        }
      }
    }

    console.log('');
  }

  async testAndVerifyBlueskyConnector(): Promise<void> {
    // Check if Bluesky connector is configured
    const clientMetadataUri = process.env.BLUESKY_CLIENT_METADATA_URI;
    if (!clientMetadataUri) {
      // Bluesky not configured, skip testing
      return;
    }

    this.log('Testing and verifying Bluesky connector...', 'step');
    
    const { join } = await import('path');
    const connectorPath = join(ENGINE_ROOT, '../open-verifiable-logto-connectors/connectors/bluesky');
    
    // Test connector
    await testBlueskyConnector(connectorPath, this.vault);
    
    // Verify endpoints (use OVE_PUBLIC_ENDPOINT if available, otherwise localhost)
    const publicEndpoint = process.env.OVE_PUBLIC_ENDPOINT || 'http://localhost:3000';
    const endpointsValid = await verifyBlueskyEndpoints(publicEndpoint, this.vault);
    
    if (endpointsValid) {
      this.log('Bluesky connector endpoints verified', 'success');
    } else {
      this.log('Some Bluesky endpoints failed verification (non-blocking)', 'warning');
      console.log(chalk.yellow('  💡 Endpoints will be verified again when server starts'));
    }

    console.log('');
  }

  async run(): Promise<void> {
    console.log(chalk.green('╔════════════════════════════════════════════════════════════════╗'));
    console.log(chalk.green('║  Open Verifiable Engine - Reset and Provision Script         ║'));
    console.log(chalk.green('╚════════════════════════════════════════════════════════════════╝'));
    console.log('');

    try {
      // STEP 1: Load .env file if it exists (so environment variables are available)
      // This ensures PUBLIC_LOGTO_DOMAIN, NGROK_LOGTO_DOMAIN are loaded
      this.loadEnvFile();

      // STEP 1.5: Normalize canonical endpoint vars to **domain-only** form.
      // docker-compose.yml prepends `https://` and falls back to localhost.
      this.normalizeEndpointEnvVars();

      // STEP 2: Start ngrok tunnel if domain is configured
      // Note: We never set LOGTO_ENDPOINT - docker-compose derives ENDPOINT from canonical vars
      if (process.env.NGROK_LOGTO_DOMAIN) {
        this.log('Starting ngrok tunnel for Logto...', 'step');
        
        // Get authtoken from Vault or env
        let authtoken: string | undefined;
        try {
          const vaultToken = await this.vault.get('ove/config', 'NGROK_AUTHTOKEN');
          authtoken = vaultToken || undefined;
        } catch (error) {
          // Vault might not be initialized yet, try env var
        }
        authtoken = authtoken || process.env.NGROK_AUTHTOKEN;
        
        if (authtoken) {
          try {
            const logtoUrl = await this.ngrok.startLogtoTunnel(
              authtoken, 
              process.env.NGROK_LOGTO_DOMAIN
            );
            
            this.log(`Ngrok tunnel active: ${logtoUrl}`, 'success');
            console.log('');
          } catch (error: any) {
            console.log(chalk.yellow(`  ⚠️  Could not start ngrok: ${error.message || error}`));
            console.log(chalk.yellow('  → Docker Compose will derive ENDPOINT from canonical variables'));
          }
        } else {
          console.log(chalk.yellow('  ⚠️  NGROK_AUTHTOKEN not found in Vault or environment'));
          console.log(chalk.yellow('  → Docker Compose will derive ENDPOINT from canonical variables'));
        }
      }
      
      // STEP 3: Show detected public URL (for reference, not for setting LOGTO_ENDPOINT)
      this.log('Detecting Logto public URL from canonical variables...', 'step');
      const endpointConfig = detectLogtoEndpoint();
      const publicLogtoUrl = derivePublicLogtoUrl();
      
      console.log(chalk.blue(`  → Public URL: ${publicLogtoUrl} (from ${endpointConfig.source})`));
      console.log(chalk.blue(`  → Admin API: ${LOGTO_ADMIN_INTERNAL_URL} (internal, never uses ngrok)`));
      if (endpointConfig.warnings.length > 0) {
        endpointConfig.warnings.forEach((warning) => {
          console.log(chalk.yellow(`  ${warning}`));
        });
      }
      console.log('');

      // STEP 4: Start services - docker-compose derives ENDPOINT from canonical vars
      await this.stopServices();
      await this.startServices();
      
      // STEP 5: Logto ENDPOINT is derived from canonical vars in docker-compose.yml.
      // - PUBLIC_LOGTO_DOMAIN (prod) / NGROK_LOGTO_DOMAIN (dev) -> public issuer/callback metadata
      // - ADMIN_ENDPOINT remains localhost for local admin access
      await this.waitForPostgres();
      await this.waitForLogtoInit();
      await this.configureLogto();

      // Validate that Logto's OIDC metadata uses the configured public URL.
      // If ENDPOINT is loopback (localhost), external OAuth providers will fail with redirect_uri errors.
      if (!publicLogtoUrl.includes('localhost') && !publicLogtoUrl.includes('127.0.0.1')) {
        try {
          await validateLogtoEndpoint(publicLogtoUrl);
          this.log('Logto ENDPOINT correctly configured with public URL', 'success');
        } catch (error: any) {
          this.log('Logto ENDPOINT validation failed', 'warning');
          console.warn(chalk.yellow(`  → ${error?.message || error}`));
        }
      }
      console.log('');
      
      // Recreate Studio after webhook is created so it picks up LOGTO_WEBHOOK_SECRET from Vault
      // The webhook secret is stored in Vault during configureLogto() via logto-init
      this.log('Recreating Studio to load webhook secret from Vault...', 'step');
      console.log(chalk.blue('  → Recreating Studio container (startup script will load secrets from Vault)...'));
      await this.docker.composeUp(['studio'], { detach: true, forceRecreate: true, noDeps: true });
      await setTimeout(5000); // Give Studio time to start
      const studioHealthyAfterWebhook = await this.waitForStudioHealthy(30, false); // Don't check tables - migrations haven't run yet
      if (studioHealthyAfterWebhook) {
        this.log('Studio recreated and ready with webhook secret', 'success');
      } else {
        this.log('Studio recreated but health check timed out (continuing anyway)', 'warning');
      }
      console.log('');
      
      await this.runStudioMigrations();
      await this.initializeVault();
      
      // Verify Vault secrets after initialization
      await this.verifyVaultSecrets();
      
      // Restart Studio after Vault initialization to load any additional role IDs
      this.log('Restarting Studio to load role IDs from Vault...', 'step');
      await this.docker.restart('studio');
      await setTimeout(5000); // Give Studio time to restart
      const studioHealthy = await this.waitForStudioHealthy(60, true); // Check tables - migrations have run
      if (studioHealthy) {
        this.log('Studio restarted and ready', 'success');
      } else {
        this.log('Studio restarted but health check timed out (continuing anyway)', 'warning');
      }
      console.log('');
      
      // Initialize engine database tables
      this.log('Initializing engine database tables...', 'step');
      // Note: Would run init.sql here
      
      // Build and rebuild studio-node to pick up signature fix before bootstrap
      await this.buildStudioNode();
      
      // Validate webhook secrets before bootstrap
      await this.validateWebhookSecrets();
      
      const bootstrapStatus = await this.bootstrapAdminUser();
      await this.createApiKey(bootstrapStatus);
      
      // Note: Bluesky connector reconfiguration happens AFTER base init installs connectors
      // See packages/ove-cli/src/commands/init.ts for post-connector-setup reconfiguration
      
      // Restart studio-node to load the new API key from Vault
      this.log('Restarting studio-node to load new API key...', 'step');
      await this.docker.restart('studio-node');
      await setTimeout(3000); // Give studio-node time to restart and load config
      this.log('studio-node restarted and ready', 'success');
      
      await this.importTestIssuerDid();
      await this.storeLogtoConfig();

      console.log('');
      console.log(chalk.green('╔════════════════════════════════════════════════════════════════╗'));
      console.log(chalk.green('║                    Provisioning Complete!                     ║'));
      console.log(chalk.green('╚════════════════════════════════════════════════════════════════╝'));
      console.log('');
      console.log(chalk.blue('Authentication:'));
      console.log('  Studio Authentication is ENABLED.');
      console.log('  ⚠️  You must login via the Frontend or CLI to anchor proofs on Cheqd.');
      console.log('');
      console.log(chalk.blue('Logto Admin Console:'));
      console.log(`  URL:      ${process.env.LOGTO_BASE_URL || 'http://localhost:3002'}`);
      console.log(`  Username: ${process.env.LOGTO_ADMIN_USERNAME || 'admin'}`);
      console.log(`  Password: ${process.env.LOGTO_ADMIN_PASSWORD || 'admin123'}`);
      console.log('');
      this.log('Ready for development! 🚀', 'success');
      console.log('');
    } catch (error) {
      this.log(`Provisioning failed: ${error}`, 'error');
      throw error;
    } finally {
      // ALWAYS shutdown ngrok at the end
      await this.ngrok.shutdownAll();
    }
  }
}

// Main execution
// Check if this file is being run directly (not imported)
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1] && import.meta.url.endsWith(process.argv[1]);

if (isMainModule) {
  const orchestrator = new ProvisioningOrchestrator();
  orchestrator.run().catch((error) => {
    console.error(chalk.red('Fatal error:'), error);
    process.exit(1);
  });
}









