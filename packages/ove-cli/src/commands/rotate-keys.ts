/**
 * CLI Command: Rotate Keys
 * 
 * Usage:
 *   ove rotate-keys [options]
 *   ove rotate-keys --vault
 *   ove rotate-keys --file
 *   ove rotate-keys --emergency
 *   ove rotate-keys --check
 */

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import { existsSync } from 'fs';
import type { KeyRotationOptions } from '@ove/c2pa';
import { VaultConfigManager } from '@ove/hashicorp-vault';

// Import rotation functions dynamically to avoid build issues
async function getRotationFunctions() {
  const module = await import('@ove/c2pa');
  return {
    rotateKeys: module.rotateKeys,
    checkRotationNeeded: module.checkRotationNeeded,
    checkRotationNeededFromVault: module.checkRotationNeededFromVault,
    emergencyRotation: module.emergencyRotation
  };
}

export function createRotateKeysCommand(): Command {
  const command = new Command('rotate-keys');
  
  command
    .description('Rotate C2PA signing keys (O.2 requirement)')
    .option('--vault', 'Use Vault-based rotation (zero downtime)')
    .option('--file', 'Use file-based rotation (brief downtime)')
    .option('--emergency', 'Emergency rotation (key compromise)')
    .option('--check', 'Check if rotation is needed')
    .option('--current-key-id <id>', 'Current Vault key ID')
    .option('--new-key-id <id>', 'New Vault key ID')
    .option('--cn <name>', 'Certificate Common Name', 'Open Verifiable Engine')
    .option('--org <name>', 'Organization name', 'Open Verifiable')
    .option('--country <code>', 'Country code', 'US')
    .option('--backup-path <path>', 'Backup directory path')
    .option('--yes', 'Skip confirmation prompts')
    .option(
      '--vault-cert',
      'With --check, load the PEM from Vault at C2PA_CERTIFICATE_{VAULT_KEY_ID} (requires VAULT_TOKEN)'
    )
    .option(
      '--days-before <days>',
      'With --check, treat expiry within this many days as needing rotation',
      '30'
    )
    .action(async (cmdOptions) => {
      try {
        // Check mode
        if (cmdOptions.check) {
          await checkRotation(cmdOptions);
          return;
        }

        if (cmdOptions.vaultCert) {
          console.error(chalk.red('❌ --vault-cert is only valid with --check'));
          process.exit(1);
        }
        
        // Get environment variables
        const vaultToken = process.env.VAULT_TOKEN;
        const vaultAddr = process.env.VAULT_ADDR || 'http://localhost:8200';
        const sslComApiKey = process.env.SSL_COM_API_KEY;
        const password = process.env.C2PA_KEY_PASSWORD;
        
        // Determine method
        const useVault = cmdOptions.vault || (vaultToken && !cmdOptions.file);
        const isEmergency = cmdOptions.emergency;
        
        // Validate prerequisites
        if (!sslComApiKey) {
          console.error(chalk.red('❌ SSL_COM_API_KEY environment variable is required'));
          process.exit(1);
        }
        
        if (useVault && !vaultToken) {
          console.error(chalk.red('❌ VAULT_TOKEN environment variable is required for Vault rotation'));
          process.exit(1);
        }
        
        if (!useVault && !password) {
          console.error(chalk.red('❌ C2PA_KEY_PASSWORD environment variable is required for file-based rotation'));
          process.exit(1);
        }
        
        // Show summary
        console.log(chalk.blue('\n🔐 Key Rotation Summary'));
        console.log(chalk.blue('='.repeat(60)));
        console.log(`Method: ${useVault ? chalk.green('Vault (Zero Downtime)') : chalk.yellow('File-based (Brief Downtime)')}`);
        console.log(`Type: ${isEmergency ? chalk.red('EMERGENCY') : chalk.green('Scheduled')}`);
        console.log(`Common Name: ${cmdOptions.cn}`);
        console.log(`Organization: ${cmdOptions.org}`);
        console.log(`Country: ${cmdOptions.country}`);
        
        // Confirm
        if (!cmdOptions.yes) {
          const { confirm } = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirm',
            message: 'Proceed with key rotation?',
            default: false
          }]);
          
          if (!confirm) {
            console.log(chalk.yellow('\n⚠️  Rotation cancelled'));
            return;
          }
        }
        
        // Prepare options
        const rotationOptions: KeyRotationOptions = {
          currentKeyId: cmdOptions.currentKeyId,
          newKeyId: cmdOptions.newKeyId,
          password: password,
          sslComApiKey: sslComApiKey,
          backupPath: cmdOptions.backupPath || `archive/${Date.now()}`,
          distinguishedName: {
            cn: cmdOptions.cn,
            o: cmdOptions.org,
            c: cmdOptions.country
          }
        };
        
        // Add Vault manager if using Vault
        if (useVault) {
          const vault = new VaultConfigManager({
            vaultAddr,
            vaultToken: vaultToken!
          });
          await vault.initialize();
          rotationOptions.vaultManager = vault;
        }
        
        // Perform rotation
        const spinner = ora('Rotating keys...').start();
        const { rotateKeys: doRotateKeys, emergencyRotation: doEmergencyRotation } = await getRotationFunctions();
        
        const result = isEmergency
          ? await doEmergencyRotation(rotationOptions)
          : await doRotateKeys(rotationOptions);
        
        if (result.success) {
          spinner.succeed(chalk.green('Key rotation completed successfully!'));
          
          console.log(chalk.blue('\n📋 Rotation Details:'));
          if (result.oldKeyId) console.log(`   Old Key: ${result.oldKeyId}`);
          if (result.newKeyId) console.log(`   New Key: ${result.newKeyId}`);
          if (result.backupPath) console.log(`   Backup: ${result.backupPath}`);
          
          console.log(chalk.yellow('\n⚠️  Action Required:'));
          if (useVault) {
            console.log(`   1. Update .env: VAULT_KEY_ID=${result.newKeyId}`);
            console.log('   2. Restart: docker compose restart c2pa-server');
          } else {
            console.log('   1. Rebuild: docker build -t openverifiable/open-verifiable-engine:latest .');
            console.log('   2. Push: docker push openverifiable/open-verifiable-engine:latest');
            console.log('   3. Deploy: docker compose pull && docker compose up -d');
          }
          
        } else {
          spinner.fail(chalk.red('Key rotation failed'));
          console.error(chalk.red(`\n❌ Error: ${result.error}`));
          process.exit(1);
        }
        
      } catch (error) {
        console.error(chalk.red('\n❌ Rotation failed:'), error);
        process.exit(1);
      }
    });
  
  return command;
}

type CheckOpts = {
  vaultCert?: boolean;
  daysBefore?: string;
  currentKeyId?: string;
};

/**
 * Check if rotation is needed (local PEM via C2PA_CERT_PATH, or Vault with --vault-cert)
 */
async function checkRotation(cmdOptions: CheckOpts): Promise<void> {
  const spinner = ora('Checking certificate expiry...').start();
  const daysBefore = Math.max(0, parseInt(cmdOptions.daysBefore ?? '30', 10) || 30);

  try {
    const { checkRotationNeeded: doCheck, checkRotationNeededFromVault: doCheckVault } =
      await getRotationFunctions();

    let result: Awaited<ReturnType<typeof doCheck>>;

    if (cmdOptions.vaultCert) {
      const vaultToken = process.env.VAULT_TOKEN;
      if (!vaultToken) {
        spinner.fail(chalk.red('VAULT_TOKEN required for --vault-cert'));
        console.error(chalk.red('❌ Set VAULT_TOKEN (and VAULT_ADDR if not localhost).'));
        process.exit(1);
      }
      const vaultAddr = process.env.VAULT_ADDR || 'http://localhost:8200';
      const keyId =
        cmdOptions.currentKeyId || process.env.VAULT_KEY_ID || 'c2pa-cert-v1';
      const vault = new VaultConfigManager({ vaultAddr, vaultToken });
      await vault.initialize();
      result = await doCheckVault(vault, keyId, daysBefore);
    } else {
      const certPath = process.env.C2PA_CERT_PATH || 'examples/certificate.pem';

      if (!existsSync(certPath)) {
        spinner.fail(chalk.red('Certificate not found'));
        console.error(`❌ Certificate not found at: ${certPath}`);
        console.error(
          chalk.dim('   For Vault-only deploys use: ove rotate-keys --check --vault-cert')
        );
        process.exit(1);
      }

      result = await doCheck(certPath, daysBefore);
    }

    spinner.stop();

    console.log(chalk.blue('\n📅 Certificate Status'));
    console.log(chalk.blue('='.repeat(60)));
    if (cmdOptions.vaultCert) {
      const keyId =
        cmdOptions.currentKeyId || process.env.VAULT_KEY_ID || 'c2pa-cert-v1';
      console.log(`Source: Vault key id ${keyId} (${keyId}-certificate)`);
    }
    console.log(`Days remaining: ${result.daysRemaining}`);
    console.log(`Rotation needed: ${result.needed ? chalk.yellow('YES') : chalk.green('NO')}`);
    console.log(`Reason: ${result.reason}`);

    if (result.needed) {
      console.log(chalk.yellow('\n⚠️  Rotation recommended'));
      console.log('   Run: ove rotate-keys --vault --yes');
    } else {
      console.log(chalk.green('\n✅ Certificate is valid'));
      const nextHint = result.daysRemaining - daysBefore;
      if (nextHint > 0) {
        console.log(
          chalk.dim(`   Re-check recommended in about ${nextHint} day(s) (before ${daysBefore}-day window)`)
        );
      }
    }
  } catch (error) {
    spinner.fail(chalk.red('Failed to check certificate'));
    console.error(error);
    process.exit(1);
  }
}

/**
 * Export the command
 */
export default createRotateKeysCommand;

