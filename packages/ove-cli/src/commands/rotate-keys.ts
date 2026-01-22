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
    .action(async (cmdOptions) => {
      try {
        // Check mode
        if (cmdOptions.check) {
          await checkRotation();
          return;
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

/**
 * Check if rotation is needed
 */
async function checkRotation(): Promise<void> {
  const spinner = ora('Checking certificate expiry...').start();
  
  try {
    const certPath = process.env.C2PA_CERT_PATH || 'examples/certificate.pem';
    
    if (!existsSync(certPath)) {
      spinner.fail(chalk.red('Certificate not found'));
      console.error(`❌ Certificate not found at: ${certPath}`);
      return;
    }
    
    const { checkRotationNeeded: doCheck } = await getRotationFunctions();
    const result = await doCheck(certPath);
    
    spinner.stop();
    
    console.log(chalk.blue('\n📅 Certificate Status'));
    console.log(chalk.blue('='.repeat(60)));
    console.log(`Days remaining: ${result.daysRemaining}`);
    console.log(`Rotation needed: ${result.needed ? chalk.yellow('YES') : chalk.green('NO')}`);
    console.log(`Reason: ${result.reason}`);
    
    if (result.needed) {
      console.log(chalk.yellow('\n⚠️  Rotation recommended'));
      console.log('   Run: ove rotate-keys --vault');
    } else {
      console.log(chalk.green('\n✅ Certificate is valid'));
      console.log(`   Next rotation recommended: ${result.daysRemaining - 30} days`);
    }
    
  } catch (error) {
    spinner.fail(chalk.red('Failed to check certificate'));
    console.error(error);
  }
}

/**
 * Export the command
 */
export default createRotateKeysCommand;

