#!/usr/bin/env tsx
/**
 * External scheduler entrypoint: check Vault-hosted C2PA signing cert expiry,
 * optionally run Vault key rotation (same path as `ove rotate-keys --vault`).
 *
 * Does not update deployment env or restart processes — print `newKeyId` and
 * integrate with your platform (Compose, K8s, etc.).
 *
 * Usage:
 *   SSL_COM_API_KEY=... VAULT_TOKEN=... VAULT_KEY_ID=c2pa-cert-v1 \
 *     pnpm exec tsx scripts/c2pa-scheduled-rotation.ts
 *
 *   # When rotation is required, perform it:
 *   ... pnpm exec tsx scripts/c2pa-scheduled-rotation.ts --apply --yes
 *
 * Exit codes:
 *   0 — Certificate OK, or rotation succeeded
 *   1 — Error (missing env, Vault error, rotation failure)
 *   2 — Rotation needed but --apply not passed (optional signal for wrappers)
 */

import { VaultConfigManager } from '../packages/ove-hashicorp-vault/src/index.js';
import {
  checkRotationNeededFromVault,
  rotateKeys,
  type KeyRotationOptions
} from '../packages/ove-c2pa/src/security/key-rotation.js';

function parseArgs(argv: string[]) {
  const apply = argv.includes('--apply');
  const yes = argv.includes('--yes');
  let currentKeyId: string | undefined;
  let newKeyId: string | undefined;
  let daysBefore = 30;
  let cn = 'Open Verifiable Engine';
  let org = 'Open Verifiable';
  let country = 'US';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--current-key-id' && argv[i + 1]) currentKeyId = argv[++i];
    else if (a === '--new-key-id' && argv[i + 1]) newKeyId = argv[++i];
    else if (a === '--days-before' && argv[i + 1]) daysBefore = Math.max(0, parseInt(argv[++i], 10) || 30);
    else if (a === '--cn' && argv[i + 1]) cn = argv[++i];
    else if (a === '--org' && argv[i + 1]) org = argv[++i];
    else if (a === '--country' && argv[i + 1]) country = argv[++i];
  }
  return { apply, yes, currentKeyId, newKeyId, daysBefore, cn, org, country };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const vaultToken = process.env.VAULT_TOKEN;
  const vaultAddr = process.env.VAULT_ADDR || 'http://localhost:8200';
  const sslComApiKey = process.env.SSL_COM_API_KEY;
  const keyId = args.currentKeyId || process.env.VAULT_KEY_ID || 'c2pa-cert-v1';

  if (!vaultToken) {
    console.error(JSON.stringify({ error: 'VAULT_TOKEN is required' }));
    process.exit(1);
  }

  const vault = new VaultConfigManager({ vaultAddr, vaultToken });
  await vault.initialize();

  const status = await checkRotationNeededFromVault(vault, keyId, args.daysBefore);
  const base = {
    keyId,
    daysRemaining: status.daysRemaining,
    needed: status.needed,
    reason: status.reason
  };

  if (!status.needed) {
    console.log(JSON.stringify({ action: 'none', ...base }));
    process.exit(0);
  }

  console.log(JSON.stringify({ action: 'rotate_required', ...base }));

  if (!args.apply) {
    process.exit(2);
  }

  if (!sslComApiKey) {
    console.error(JSON.stringify({ error: 'SSL_COM_API_KEY is required for --apply' }));
    process.exit(1);
  }

  if (!args.yes) {
    console.error(
      JSON.stringify({
        error: 'Refusing to rotate without --yes (scheduled jobs should pass --yes)'
      })
    );
    process.exit(1);
  }

  const rotationOptions: KeyRotationOptions = {
    currentKeyId: args.currentKeyId || keyId,
    newKeyId: args.newKeyId,
    sslComApiKey,
    vaultManager: vault,
    backupPath: process.env.C2PA_ROTATION_BACKUP_PATH || `archive/${Date.now()}`,
    distinguishedName: { cn: args.cn, o: args.org, c: args.country }
  };

  const result = await rotateKeys(rotationOptions);

  if (!result.success) {
    console.error(JSON.stringify({ action: 'failed', error: result.error }));
    process.exit(1);
  }

  console.log(
    JSON.stringify({
      action: 'rotated',
      oldKeyId: result.oldKeyId,
      newKeyId: result.newKeyId,
      backupPath: result.backupPath,
      nextSteps: [
        `Set VAULT_KEY_ID=${result.newKeyId} for the engine`,
        'Restart the API process or container so it loads the new key'
      ]
    })
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
  process.exit(1);
});
