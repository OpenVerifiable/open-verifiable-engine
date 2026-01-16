/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Provision Certificate Command
 * 
 * Provisions test certificate from SSL.com API
 */

import chalk from 'chalk';
import ora from 'ora';
import { provisionTestCertificate } from '../conformance/provision-test-cert.js';

export async function provisionCertCommand(options: {
  apiKey?: string;
  vaultKeyId: string;
  saveFiles?: boolean;
}) {
  console.log(chalk.bold.cyan('\n🔐 OVE Certificate Provisioning\n'));

  const apiKey = options.apiKey || process.env.SSL_COM_API_KEY;
  
  if (!apiKey) {
    console.error(chalk.red('❌ SSL.com API key required'));
    console.log('   Set: SSL_COM_API_KEY environment variable');
    console.log('   Or use: --api-key=<key>');
    process.exit(1);
  }

  // Load conformance config for DN
  let subject = { cn: 'Test Product', o: 'Test Org', c: 'US' };
  try {
    const { readFile } = await import('node:fs/promises');
    const config = JSON.parse(await readFile('.ove-conformance.json', 'utf8'));
    subject = {
      cn: config.product.distinguishedName.cn,
      o: config.product.distinguishedName.o,
      c: config.product.distinguishedName.c
    };
    console.log(chalk.gray(`📋 Using DN from .ove-conformance.json`));
  } catch {
    console.log(chalk.yellow('⚠️  No config file, using defaults'));
  }

  const spinner = ora('Provisioning certificate...').start();

  try {
    await provisionTestCertificate({
      apiKey,
      vaultKeyId: options.vaultKeyId,
      subject,
      saveToFiles: options.saveFiles
    });
    
    spinner.succeed(chalk.green('Certificate provisioned successfully!'));
    console.log(chalk.gray(`\n   Vault key ID: ${options.vaultKeyId}`));
    console.log(chalk.gray(`   Next: ove server --port 3000\n`));
  } catch (error) {
    spinner.fail(chalk.red('Certificate provisioning failed'));
    console.error(chalk.red('\nError:'), (error as Error).message);
    process.exit(1);
  }
}

