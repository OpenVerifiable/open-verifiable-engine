#!/usr/bin/env node

/**
 * Simple test runner to verify webapp tests
 */

import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('🧪 Running webapp tests...');

try {
  // Check if vitest is available
  try {
    execSync('npx vitest --version', { stdio: 'pipe' });
    console.log('✅ Vitest is available');
  } catch (error) {
    console.log('❌ Vitest not found, trying to install...');
    execSync('pnpm add -D vitest @vitest/coverage-v8', { stdio: 'inherit' });
  }

  // Run tests
  console.log('🚀 Running tests...');
  execSync('npx vitest run --reporter=verbose', { 
    stdio: 'inherit',
    cwd: __dirname
  });

  console.log('✅ All tests passed!');

} catch (error) {
  console.error('❌ Tests failed:', error.message);
  process.exit(1);
}
