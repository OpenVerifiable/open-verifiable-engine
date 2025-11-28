import { execa } from 'execa';
import { Pool } from 'pg';
import type { OVEConfig } from '../config.js';
import { seedSystemRegistries } from '@ove/storage';
import { setupConnectors } from './connector-setup.js';
import { setupPythonDependencies } from './python-setup.js';

export interface InitOptions {
  skipPrompts?: boolean;
}

export interface InitResult {
  success: boolean;
  config: OVEConfig;
  error?: string;
}

export async function runInit(
  config: OVEConfig,
  engineRoot: string,
  options: InitOptions = {}
): Promise<InitResult> {
  try {
    // Set environment variables for the script
    const env = {
      LOGTO_ADMIN_USERNAME: config.adminUsername,
      LOGTO_ADMIN_PASSWORD: config.adminPassword
    };
    
    // Run the reset-and-provision script with live output
    await execa('bash', ['-c', './scripts/reset-and-provision.sh'], {
      cwd: engineRoot,
      env: { ...process.env, ...env },
      stdio: 'inherit' // Show output in real-time
    });
    
    // Seed system registries after database is initialized
    const dbUrl = process.env.OVE_DB_URL || 'postgres://postgres:password@localhost:5432/originvault';
    const pool = new Pool({ connectionString: dbUrl });
    
    try {
      // Use a placeholder engine DID for now (in production, this would come from DID creation)
      const engineDid = process.env.OVE_ENGINE_DID || 'did:web:localhost:ove-engine';
      await seedSystemRegistries(pool, engineDid);
    } catch (seedError) {
      console.warn('⚠️  Failed to seed system registries:', seedError);
      // Don't fail init if seeding fails (registries can be created manually)
    } finally {
      await pool.end();
    }
    
    // Trigger connector setup if not skipped
    if (!options.skipPrompts) {
      try {
        await setupConnectors(engineRoot, options);
      } catch (connectorError: any) {
        console.warn('⚠️  Connector setup failed or was cancelled:', connectorError.message || connectorError);
        // We don't fail the whole init process if connector setup fails
      }
    }

    // Setup Python dependencies for PDF signing
    try {
      await setupPythonDependencies(engineRoot, options);
    } catch (pythonError: any) {
      console.warn('⚠️  Python setup failed or was cancelled:', pythonError.message || pythonError);
      // Don't fail init if Python setup fails - PDF signing is optional
    }
    
    // Update config with initialization info
    // Note: In a future iteration, we should parse the script output or read the generated
    // .env.logto file to capture the actual App IDs.
    const updatedConfig: OVEConfig = {
      ...config,
      initialized: true,
      lastReset: new Date().toISOString(),
      spaAppId: 'ov-put-web-app' 
    };
    
    return {
      success: true,
      config: updatedConfig
    };
  } catch (error: any) {
    return {
      success: false,
      config,
      error: error.message || 'Unknown error during initialization'
    };
  }
}

export function validateInitConfig(config: Partial<OVEConfig>): { valid: boolean; error?: string } {
  if (!config.adminUsername || config.adminUsername.length === 0) {
    return { valid: false, error: 'Username cannot be empty' };
  }
  
  if (!config.adminPassword || config.adminPassword.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters' };
  }
  
  return { valid: true };
}
