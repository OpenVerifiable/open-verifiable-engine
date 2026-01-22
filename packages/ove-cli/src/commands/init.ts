/**
 * Init Command - Interactive C2PA Setup
 * 
 * Guides user through complete setup with prompts
 */

import chalk from 'chalk';
import inquirer from 'inquirer';
import ora from 'ora';
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { provisionCertificate } from '../conformance/provision-cert-service.js';
import { checkCertificateExists } from '../conformance/vault-utils.js';

export async function initCommand(options: { interactive?: boolean } = {}) {
  console.log(chalk.bold.cyan('\n🚀 OVE C2PA Initialization\n'));
  console.log(chalk.gray('This will guide you through setting up your C2PA Generator Product.\n'));

  // Check if already initialized
  if (existsSync('.ove-conformance.json')) {
    const { overwrite } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'overwrite',
        message: 'Configuration already exists. Overwrite?',
        default: false
      }
    ]);
    
    if (!overwrite) {
      console.log(chalk.yellow('\nℹ️  Initialization cancelled.'));
      return;
    }
  }

  // Interactive prompts
  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'productName',
      message: 'Product name:',
      validate: (input: string) => input.length > 0 || 'Product name required'
    },
    {
      type: 'input',
      name: 'organization',
      message: 'Organization (legal name):',
      validate: (input: string) => input.length > 0 || 'Organization required'
    },
    {
      type: 'input',
      name: 'country',
      message: 'Country (2-letter ISO code):',
      default: 'US',
      validate: (input: string) => {
        if (!/^[A-Z]{2}$/.test(input)) {
          return 'Must be 2 uppercase letters (e.g., US, CA, GB)';
        }
        return true;
      }
    },
    {
      type: 'list',
      name: 'hosting',
      message: 'Hosting provider:',
      choices: ['ovhcloud', 'aws', 'gcp', 'azure', 'docker', 'self-hosted'],
      default: 'docker'
    },
    {
      type: 'confirm',
      name: 'vault',
      message: 'Use HashiCorp Vault for key storage?',
      default: false
    },
    {
      type: 'confirm',
      name: 'provisionCert',
      message: 'Provision SSL.com certificate now? (uses test API key automatically)',
      default: true
    }
  ]);

  const spinner = ora('Creating configuration...').start();

  try {
    // Generate configuration
    const config = {
      $schema: './c2pa-conformance.schema.json',
      product: {
        name: answers.productName,
        version: '1.0.0',
        organization: answers.organization,
        distinguishedName: {
          cn: `${answers.productName} C2PA Generator`,
          o: answers.organization,
          c: answers.country
        },
        description: `C2PA Level 1 conforming generator product`
      },
      implementation: {
        class: 'backend',
        targetLevel: 1,
        capabilities: {
          generator: ['image/jpeg', 'image/png'],
          validator: ['image/jpeg', 'image/png']
        }
      },
      security: {
        keyStorage: {
          method: answers.vault ? 'vault-kv' : 'file-encrypted',
          encryption: 'aes-256-gcm',
          accessControl: answers.vault ? 'vault-policy' : 'process-isolation'
        },
        certificates: {
          provider: 'ssl.com',
          enrollmentMethod: 'manual'
        },
        hosting: {
          provider: answers.hosting,
          region: 'local',
          deployment: 'docker'
        },
        vulnerabilityManagement: {
          scanFrequency: 'weekly',
          remediationSLA: {
            critical: 30,
            high: 90,
            medium: 180
          },
          tools: ['trivy', 'npm-audit']
        }
      },
      automation: {
        documentGeneration: true,
        evidenceCollection: true
      }
    };

    // Write configuration
    await writeFile('.ove-conformance.json', JSON.stringify(config, null, 2));
    spinner.text = 'Configuration created';

    // Ensure examples directory
    await mkdir('examples', { recursive: true });

    // Automatic certificate provisioning
    if (answers.provisionCert) {
      const vaultKeyId = 'test-cert';
      
      try {
        spinner.text = 'Checking for existing certificate...';
        
        // Check if certificate already exists
        let shouldProvision = true;
        try {
          const exists = await checkCertificateExists(vaultKeyId);
          if (exists) {
            shouldProvision = false;
            spinner.text = 'Certificate already exists in Vault';
          }
        } catch (error) {
          // Vault might not be running yet, that's okay - we'll start it
          shouldProvision = true;
        }
        
        if (shouldProvision) {
          spinner.text = 'Provisioning SSL.com certificate...';
          
          // Determine API key: use custom if set, otherwise test key
          const apiKey = process.env.SSL_COM_API_KEY || undefined;
          if (apiKey) {
            console.log(chalk.gray('\n   Using custom API key from SSL_COM_API_KEY'));
          } else {
            console.log(chalk.gray('\n   Using test API key (for development/testing)'));
          }
          
          const subject = {
            cn: config.product.distinguishedName.cn,
            o: config.product.distinguishedName.o,
            c: config.product.distinguishedName.c
          };
          
          const result = await provisionCertificate({
            vaultKeyId,
            subject,
            apiKey
          });
          
          spinner.text = 'Certificate provisioned successfully';
          console.log(chalk.green(`\n   ✅ Certificate issued (Serial: ${result.serialNumber})`));
          console.log(chalk.gray(`   Stored in Vault: kv/ove/config/C2PA_*_${vaultKeyId}\n`));
        } else {
          console.log(chalk.green(`\n   ✅ Certificate already exists in Vault (${vaultKeyId})\n`));
        }
      } catch (error) {
        spinner.text = 'Certificate provisioning failed';
        console.log(chalk.yellow(`\n   ⚠️  Certificate provisioning failed: ${(error as Error).message}`));
        console.log(chalk.gray('   You can provision manually later with:'));
        console.log(chalk.cyan('   npm run ove provision-cert --vault-key-id=test-cert\n'));
        // Continue with initialization even if provisioning fails
      }
    } else {
      // Setup encrypted key for non-Vault mode
      if (!existsSync('examples/private_key.encrypted.json')) {
        spinner.text = 'Setting up encrypted key...';
        console.log(chalk.gray('\n📝 Note: Using example certificate'));
        console.log(chalk.gray('   For production, provision real certificate:\n'));
        console.log(chalk.gray('   npm run ove provision-cert --api-key=YOUR_KEY\n'));
      }
    }

    spinner.succeed(chalk.green('Initialization complete!'));

    // Show next steps
    console.log(chalk.bold('\n✨ Next steps:\n'));
    console.log(chalk.gray('1. Review configuration:'));
    console.log(chalk.cyan('   cat .ove-conformance.json\n'));
    console.log(chalk.gray('2. Start the server:'));
    console.log(chalk.cyan('   npm run ove start\n'));
    console.log(chalk.gray('3. Test signing:'));
    console.log(chalk.cyan('   curl -F "file=@image.png" http://localhost:3000/v1/sign -o signed.png\n'));
    console.log(chalk.gray('4. Check conformance status:'));
    console.log(chalk.cyan('   npm run ove conformance\n'));

  } catch (error) {
    spinner.fail(chalk.red('Initialization failed'));
    console.error(chalk.red('\nError:'), (error as Error).message);
    process.exit(1);
  }
}
