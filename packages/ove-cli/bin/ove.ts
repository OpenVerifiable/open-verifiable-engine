#!/usr/bin/env node

/**
 * Open Verifiable Engine CLI Wrapper
 * 
 * This script delegates to the CLI in the open-verifiable-id-cli repository.
 * The CLI is maintained in the separate open-verifiable-id-cli repository.
 * 
 * Exception: sync-env command is handled directly by ove-cli
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// Resolve to the engine root (3 levels up from packages/ove-cli/bin)
const ENGINE_ROOT = join(__dirname, '../../..');

// Check if this is the sync-env command (handle it directly)
const args = process.argv.slice(2);
const isSyncEnvCommand = args[0] === 'sync-env';
const isDoctorCommand = args[0] === 'doctor';

if (isSyncEnvCommand) {
  // Handle sync-env command directly
  (async () => {
    try {
      const { runSyncEnv } = await import('../src/commands/sync-env.js');
      
      // Parse options
      const options: any = {
        dryRun: args.includes('--dry-run'),
        verbose: args.includes('--verbose'),
        readLogto: !args.includes('--no-read-logto'),
        deriveUrls: !args.includes('--no-derive-urls')
      };
      
      const result = await runSyncEnv(ENGINE_ROOT, options);
      process.exit(result.success ? 0 : 1);
    } catch (error: any) {
      console.error('Error running sync-env:', error.message);
      process.exit(1);
    }
  })();
} else if (isDoctorCommand) {
  // Handle doctor command directly
  (async () => {
    try {
      const { runDoctor } = await import('../src/commands/doctor.js');
      const result = await runDoctor(ENGINE_ROOT);
      process.exit(result.ok ? 0 : 1);
    } catch (error: any) {
      console.error('Error running doctor:', error.message);
      process.exit(1);
    }
  })();
} else {
  // Delegate to id-cli for all other commands
  // Navigate up to find sibling repo
  // We check multiple possible locations
  const possiblePaths = [
    join(ENGINE_ROOT, '../open-verifiable-id-cli', 'bin', 'ove.js'),               // Sibling of engine root
    join(ENGINE_ROOT, 'packages/open-verifiable-id-cli', 'bin', 'ove.js'),         // Inside packages (if monorepo changed)
    join(ENGINE_ROOT, '../..', 'open-verifiable-id-cli', 'bin', 'ove.js'),         // If nested deeper
  ];

  let cliPath = possiblePaths.find(p => existsSync(p));

  // If not found, try the old location (backward compatibility)
  if (!cliPath) {
    const oldPath = join(ENGINE_ROOT, 'packages', 'ove-cli', 'bin', 'ove.js');
    if (existsSync(oldPath)) {
      cliPath = oldPath;
    }
  }

  if (!cliPath) {
    console.error('Error: CLI not found.');
    console.error('Checked locations:');
    possiblePaths.forEach(p => console.error(`  - ${p}`));
    console.error('Make sure the open-verifiable-id-cli repository is cloned alongside the engine.');
    process.exit(1);
  }

  // Set ENGINE_ROOT environment variable so CLI can detect it
  process.env.OVE_ENGINE_ROOT = ENGINE_ROOT;

  const cliDir = dirname(dirname(cliPath));

  // Spawn the CLI using its own dev script (handles TS compilation)
  const cliProcess = spawn('npm', ['run', 'dev', '--', ...args], {
    stdio: 'inherit',
    cwd: cliDir
  });

  cliProcess.on('exit', (code) => {
    process.exit(code || 0);
  });

  cliProcess.on('error', (error) => {
    console.error('Error running CLI:', error.message);
    process.exit(1);
  });
}
