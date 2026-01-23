#!/usr/bin/env node
/**
 * Wrapper script for ove CLI
 * Runs the TypeScript source file using tsx
 */

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const sourcePath = join(__dirname, 'ove.ts');

// Try to find tsx in various locations
let tsxPath = 'tsx'; // Try PATH first

// Check for tsx in local node_modules
const localTsx = join(__dirname, '..', 'node_modules', '.bin', 'tsx');
if (existsSync(localTsx)) {
  tsxPath = localTsx;
}

// Spawn tsx with the source file
const child = spawn(tsxPath, [sourcePath, ...process.argv.slice(2)], {
  stdio: 'inherit',
  cwd: process.cwd()
});

child.on('exit', (code) => {
  process.exit(code || 0);
});

child.on('error', (err) => {
  console.error(`Error running ove: ${err.message}`);
  console.error('Make sure tsx is installed: npm install -g tsx or pnpm add -D tsx');
  process.exit(1);
});

