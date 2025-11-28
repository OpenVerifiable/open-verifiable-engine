#!/usr/bin/env node

// Shim to run TypeScript file directly
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Always run the TypeScript source directly
const tsFile = join(__dirname, 'ove.ts');

// Use dynamic import to run the TypeScript file
await import(tsFile);

