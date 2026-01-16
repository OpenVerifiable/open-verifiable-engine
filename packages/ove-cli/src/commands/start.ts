/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Start Command - Smart Server Startup
 * 
 * Loads configuration and starts server automatically
 */

import chalk from 'chalk';
import inquirer from 'inquirer';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

export async function startCommand(options: { port: string; host: string }) {
  console.log(chalk.bold.cyan('\n🚀 Starting OVE C2PA Server\n'));

  // Check if initialized
  if (!existsSync('.ove-conformance.json')) {
    console.error(chalk.red('❌ Not initialized'));
    console.log(chalk.gray('   Run: npm run ove init\n'));
    throw new Error('Not initialized. Run: ove init');
  }

  // Check if encrypted key exists
  if (!existsSync('examples/private_key.encrypted.json')) {
    console.error(chalk.red('❌ Encrypted key not found'));
    console.log(chalk.gray('   Run: npm run ove init\n'));
    throw new Error('Encrypted key not found. Run: ove init');
  }

  // Load configuration
  let config;
  try {
    const configContent = await readFile('.ove-conformance.json', 'utf8');
    config = JSON.parse(configContent);
    console.log(chalk.gray(`📋 Loaded config for: ${config.product.name}`));
  } catch (error) {
    console.error(chalk.red('❌ Failed to load config'));
    throw error;
  }

  // Prompt for password if not set
  if (!process.env.C2PA_KEY_PASSWORD) {
    console.log(chalk.yellow('🔐 C2PA key password required\n'));
    const { password } = await inquirer.prompt([
      {
        type: 'password',
        name: 'password',
        message: 'C2PA Key Password:',
        mask: '*'
      }
    ]);
    process.env.C2PA_KEY_PASSWORD = password;
  } else {
    console.log(chalk.gray('🔐 Using C2PA_KEY_PASSWORD from environment'));
  }

  // Set configuration in environment
  process.env.PORT = options.port;
  process.env.HOST = options.host;

  // Display server info
  console.log(chalk.gray(`\n📍 Starting on http://${options.host}:${options.port}`));
  console.log(chalk.gray(`🔐 Key storage: ${config.security.keyStorage.method}`));
  console.log(chalk.gray(`☁️  Hosting: ${config.security.hosting.provider}\n`));

  // Start server
  try {
    const { serverCommand } = await import('./server.js');
    await serverCommand(options);
  } catch (error) {
    console.error(chalk.red('\n❌ Failed to start server'));
    console.error(chalk.red('Error:'), (error as Error).message);
    process.exit(1);
  }
}

