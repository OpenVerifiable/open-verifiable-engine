#!/usr/bin/env tsx
/**
 * CLI: create/list/revoke/rotate API key entries for OVE_API_KEYS_FILE (SHA-256 hashes only).
 *
 * Usage:
 *   pnpm exec tsx scripts/manage-keys.ts create --client my-id --scopes sign,validate --file ./data/api-keys.json
 *   pnpm exec tsx scripts/manage-keys.ts list --file ./data/api-keys.json
 *   pnpm exec tsx scripts/manage-keys.ts revoke --client my-id --file ./data/api-keys.json
 *   pnpm exec tsx scripts/manage-keys.ts rotate --client my-id --scopes sign,validate --file ./data/api-keys.json
 */

import { readFileSync, existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

import {
  appendClientToKeyFile,
  generateApiKey,
  hashApiKey,
  removeClientFromKeyFile,
} from '../src/lib/api-key-store.js';

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    client: { type: 'string' },
    scopes: { type: 'string' },
    file: { type: 'string' },
    rate: { type: 'string', default: '120' },
  },
  allowPositionals: true,
});

const cmd = positionals[0];

function main(): void {
  const file = values.file ?? process.env.OVE_API_KEYS_FILE;
  if (!file) {
    console.error('Set --file or OVE_API_KEYS_FILE');
    process.exit(1);
  }

  if (cmd === 'create') {
    const clientId = values.client;
    if (!clientId) {
      console.error('--client required');
      process.exit(1);
    }
    const scopes = (values.scopes ?? 'sign,validate').split(',').map((s) => s.trim());
    const rateLimitPerMinute = parseInt(values.rate ?? '120', 10);
    const plaintext = generateApiKey('ove_test_sk');
    const keyHashSha256 = hashApiKey(plaintext);
    appendClientToKeyFile(file, {
      clientId,
      keyHashSha256,
      scopes,
      rateLimitPerMinute,
    });
    console.log('Store this key securely (shown once):');
    console.log(plaintext);
    console.log(`Recorded SHA-256 hash for client "${clientId}" in ${file}`);
    return;
  }

  if (cmd === 'list') {
    if (!existsSync(file)) {
      console.log('(no key file)');
      return;
    }
    const raw = readFileSync(file, 'utf8');
    const data = JSON.parse(raw) as {
      clients?: Array<{ clientId: string; scopes?: string[] }>;
    };
    for (const c of data.clients ?? []) {
      console.log(`${c.clientId} scopes=${(c.scopes ?? []).join(',')}`);
    }
    return;
  }

  if (cmd === 'revoke') {
    const clientId = values.client;
    if (!clientId) {
      console.error('--client required');
      process.exit(1);
    }
    const ok = removeClientFromKeyFile(file, clientId);
    if (!ok) {
      console.error(`No entry found for client "${clientId}"`);
      process.exit(1);
    }
    console.log(`Revoked API key for client "${clientId}"`);
    return;
  }

  if (cmd === 'rotate') {
    const clientId = values.client;
    if (!clientId) {
      console.error('--client required');
      process.exit(1);
    }
    const scopes = (values.scopes ?? 'sign,validate').split(',').map((s) => s.trim());
    const rateLimitPerMinute = parseInt(values.rate ?? '120', 10);
    const removed = removeClientFromKeyFile(file, clientId);
    if (!removed) {
      console.error(`No entry found for client "${clientId}" — use create to add a new client`);
      process.exit(1);
    }
    const plaintext = generateApiKey('ove_test_sk');
    const keyHashSha256 = hashApiKey(plaintext);
    appendClientToKeyFile(file, {
      clientId,
      keyHashSha256,
      scopes,
      rateLimitPerMinute,
    });
    console.log('Rotated key. Store this key securely (shown once):');
    console.log(plaintext);
    console.log(`Updated SHA-256 hash for client "${clientId}" in ${file}`);
    return;
  }

  console.error('Commands: create | list | revoke | rotate');
  process.exit(1);
}

main();
