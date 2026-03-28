/**
 * renew-cert — Check C2PA signing certificate expiry and rotate via SSL.com when needed.
 * Intended for cron / CI: exits 0 when no action or rotation succeeded.
 */

import chalk from 'chalk';
import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { VaultConfigManager } from '@ove/hashicorp-vault';
import type { KeyRotationOptions } from '@ove/c2pa';

export interface RenewCertOptions {
  /** Prefer Vault (default if VAULT_TOKEN is set and --file not passed) */
  vault?: boolean;
  /** Prefer file-based cert path */
  file?: boolean;
  /** PEM file path (file mode). Default: C2PA_CERT_PATH or examples/certificate.pem */
  certPath?: string;
  /** Current Vault key id. Default: VAULT_KEY_ID or c2pa-cert-v1 */
  currentKeyId?: string;
  /** Explicit new key id (optional; otherwise derived from current id) */
  newKeyId?: string;
  /** Days before notAfter to trigger rotation */
  days?: string;
  /** Only print status; do not call SSL.com or write Vault */
  dryRun?: boolean;
  /** Skip confirmation (required for non-interactive rotation) */
  yes?: boolean;
  /** Certificate DN (passed to rotation) */
  cn?: string;
  org?: string;
  country?: string;
  backupPath?: string;
}

async function getRotationFunctions() {
  const module = await import('@ove/c2pa');
  return {
    checkRotationNeededFromPem: module.checkRotationNeededFromPem,
    checkRotationNeeded: module.checkRotationNeeded,
    rotateKeys: module.rotateKeys
  };
}

/** Walk up from this module until examples/certificate.pem exists (works from src/ or dist/). */
function resolveDefaultCertificatePath(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 10; i++) {
    const candidate = join(dir, 'examples/certificate.pem');
    if (existsSync(candidate)) {
      return candidate;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return 'examples/certificate.pem';
}

export async function renewCertCommand(options: RenewCertOptions): Promise<void> {
  const daysBefore = Math.max(0, parseInt(options.days ?? '30', 10) || 30);
  const dryRun = Boolean(options.dryRun);
  const sslComApiKey = process.env.SSL_COM_API_KEY;
  const vaultAddr = process.env.VAULT_ADDR || 'http://localhost:8200';
  const vaultToken = process.env.VAULT_TOKEN;
  const password = process.env.C2PA_KEY_PASSWORD;

  const useVault =
    options.vault || (Boolean(vaultToken) && !options.file && !options.certPath);

  const { checkRotationNeededFromPem, checkRotationNeeded, rotateKeys } =
    await getRotationFunctions();

  const dn = {
    cn: options.cn || 'Open Verifiable Engine',
    o: options.org || 'Open Verifiable',
    c: options.country || 'US'
  };

  const currentKeyId = options.currentKeyId || process.env.VAULT_KEY_ID || 'c2pa-cert-v1';

  let status: { needed: boolean; daysRemaining: number; reason: string };

  if (useVault) {
    if (!vaultToken) {
      console.error(chalk.red('❌ VAULT_TOKEN is required for Vault mode'));
      process.exit(1);
    }
    const vault = new VaultConfigManager({
      vaultAddr,
      vaultToken,
      enableEnvFallback: false
    });
    const ok = await vault.initialize();
    if (!ok || !vault.isVaultAvailable()) {
      console.error(chalk.red('❌ Could not connect to Vault'));
      process.exit(1);
    }

    const certPem = await vault.get(`${currentKeyId}-certificate`, undefined, false);
    if (!certPem || !certPem.includes('BEGIN CERTIFICATE')) {
      console.error(
        chalk.red(
          `❌ No certificate PEM at Vault key "${currentKeyId}-certificate". Check VAULT_KEY_ID.`
        )
      );
      process.exit(1);
    }

    status = checkRotationNeededFromPem(certPem, daysBefore);
  } else {
    const certPath =
      options.certPath ||
      process.env.C2PA_CERT_PATH ||
      resolveDefaultCertificatePath();
    if (!existsSync(certPath)) {
      console.error(chalk.red(`❌ Certificate file not found: ${certPath}`));
      process.exit(1);
    }
    status = await checkRotationNeeded(certPath, daysBefore);
  }

  console.log(chalk.blue('\n📅 C2PA signing certificate'));
  console.log(chalk.blue('='.repeat(60)));
  console.log(`Days until expiry: ${status.daysRemaining}`);
  console.log(`Rotation needed: ${status.needed ? chalk.yellow('yes') : chalk.green('no')}`);
  console.log(`Reason: ${status.reason}`);

  if (!status.needed) {
    console.log(chalk.green('\n✅ No renewal required.'));
    return;
  }

  if (dryRun) {
    console.log(
      chalk.yellow(
        '\n⏭️  Dry run: would rotate signing key. Run without --dry-run to provision a new certificate.'
      )
    );
    return;
  }

  if (!sslComApiKey) {
    console.error(chalk.red('\n❌ SSL_COM_API_KEY is required to renew'));
    process.exit(1);
  }

  const confirmRenew =
    options.yes || process.env.OVE_RENEW_CERT_YES === '1' || process.env.OVE_RENEW_CERT_YES === 'true';
  if (!confirmRenew) {
    console.error(
      chalk.red(
        '\n❌ Non-interactive renewal requires --yes (or set OVE_RENEW_CERT_YES=1)'
      )
    );
    process.exit(1);
  }

  const rotationOptions: KeyRotationOptions = {
    currentKeyId,
    newKeyId: options.newKeyId,
    sslComApiKey,
    backupPath: options.backupPath || `archive/c2pa-renew-${Date.now()}`,
    distinguishedName: dn
  };

  if (useVault) {
    const vault = new VaultConfigManager({
      vaultAddr,
      vaultToken: vaultToken!,
      enableEnvFallback: false
    });
    await vault.initialize();
    rotationOptions.vaultManager = vault;
  } else {
    rotationOptions.password = password;
    if (!password) {
      console.error(chalk.red('❌ C2PA_KEY_PASSWORD is required for file-based renewal'));
      process.exit(1);
    }
  }

  console.log(chalk.blue('\n🔄 Rotating C2PA signing key...'));
  const result = await rotateKeys(rotationOptions);

  if (!result.success) {
    console.error(chalk.red(`\n❌ Renewal failed: ${result.error ?? 'unknown error'}`));
    process.exit(1);
  }

  console.log(chalk.green('\n✅ Renewal completed.'));
  if (result.newKeyId) {
    console.log(chalk.yellow(`\nSet VAULT_KEY_ID=${result.newKeyId} and restart the API service.`));
  }
}
