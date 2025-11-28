#!/usr/bin/env node

/**
 * Open Verifiable Engine CLI Wrapper
 * 
 * This script delegates to the CLI in the open-verifiable-id-cli repository.
 * The CLI is maintained in the separate open-verifiable-id-cli repository.
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// Resolve to the engine root (3 levels up from packages/ove-cli/bin)
const ENGINE_ROOT = join(__dirname, '../../..');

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
const cliProcess = spawn('npm', ['run', 'dev', '--', ...process.argv.slice(2)], {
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
