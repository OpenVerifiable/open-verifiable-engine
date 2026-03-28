#!/usr/bin/env tsx
/**
 * OVE CLI - Open Verifiable Engine Command Line Interface
 * 
 * C2PA conformance automation and engine management.
 */

import { Command } from 'commander';
import chalk from 'chalk';

const program = new Command();

program
  .name('ove')
  .description('Open Verifiable Engine - C2PA conformance automation')
  .version('1.0.0');

// Certificate provisioning command
program
  .command('provision-cert')
  .description('Provision test certificate from SSL.com')
  .option('--api-key <key>', 'SSL.com API key')
  .option('--vault-key-id <id>', 'Vault key ID', 'test-cert')
  .option('--save-files', 'Save backup to files')
  .action(async (options) => {
    const { provisionCertCommand } = await import('../src/commands/provision-cert.js');
    await provisionCertCommand(options);
  });

// Documentation generation command
program
  .command('generate-docs')
  .description('Generate C2PA conformance documentation')
  .option('--config <path>', 'Config file path', '.ove-conformance.json')
  .option('--output <dir>', 'Output directory', 'docs')
  .action(async (options) => {
    const { generateDocsCommand } = await import('../src/commands/generate-docs.js');
    await generateDocsCommand(options);
  });

// Evidence collection command
program
  .command('collect-evidence')
  .description('Collect conformance evidence from codebase')
  .option('--packages-dir <dir>', 'Packages directory', 'packages')
  .option('--output <file>', 'Output file', 'docs/EVIDENCE.md')
  .action(async (options) => {
    const { collectEvidenceCommand } = await import('../src/commands/collect-evidence.js');
    await collectEvidenceCommand(options);
  });

// Packaging command
program
  .command('package')
  .description('Package C2PA conformance submission')
  .option('--output <file>', 'Output file', 'c2pa-submission.zip')
  .action(async (options) => {
    const { packageCommand } = await import('../src/commands/package.js');
    await packageCommand(options);
  });

// Server command
program
  .command('server')
  .description('Start C2PA API server')
  .option('--port <port>', 'Server port', '3000')
  .option('--host <host>', 'Server host', '0.0.0.0')
  .action(async (options) => {
    const { serverCommand } = await import('../src/commands/server.js');
    await serverCommand(options);
  });

// Init command (enhanced)
program
  .command('init')
  .description('Initialize C2PA conformance setup (interactive)')
  .option('--interactive', 'Interactive mode', true)
  .action(async (options) => {
    const { initCommand } = await import('../src/commands/init.js');
    await initCommand(options);
  });

// Start command (new - smart server)
program
  .command('start')
  .description('Start C2PA API server (auto-configured)')
  .option('--port <port>', 'Server port', '3000')
  .option('--host <host>', 'Server host', '0.0.0.0')
  .action(async (options) => {
    const { startCommand } = await import('../src/commands/start.js');
    await startCommand(options);
  });

// Conformance command (new - status check)
program
  .command('conformance')
  .alias('check')
  .description('Check C2PA conformance status')
  .action(async () => {
    const { conformanceCommand } = await import('../src/commands/conformance.js');
    await conformanceCommand();
  });

// Scheduled / automated C2PA signing cert check + renewal (cron, CI)
program
  .command('renew-cert')
  .description(
    'Check signing certificate expiry; renew via SSL.com when within --days threshold (use with cron)'
  )
  .option('--vault', 'Use Vault for cert source and storage (default if VAULT_TOKEN is set)')
  .option('--file', 'Use PEM file instead of Vault (needs --cert-path or C2PA_CERT_PATH)')
  .option('--cert-path <path>', 'Path to signing certificate PEM (file mode)')
  .option('--current-key-id <id>', 'Vault key id (default: VAULT_KEY_ID or c2pa-cert-v1)')
  .option('--new-key-id <id>', 'Explicit new Vault key id after rotation')
  .option('--days <n>', 'Renew if notAfter is within this many days', '30')
  .option('--dry-run', 'Print status only; do not call SSL.com or write Vault')
  .option('--yes', 'Confirm non-interactive renewal (required unless dry-run)')
  .option('--cn <name>', 'Certificate Common Name', 'Open Verifiable Engine')
  .option('--org <name>', 'Organization name', 'Open Verifiable')
  .option('--country <code>', 'Country code', 'US')
  .option('--backup-path <path>', 'Backup directory for previous key material')
  .action(async (cmdOptions) => {
    const { renewCertCommand } = await import('../src/commands/renew-cert.js');
    await renewCertCommand(cmdOptions);
  });

// Key rotation command (O.2 requirement)
program
  .command('rotate-keys')
  .description('Rotate C2PA signing keys (zero-downtime with Vault)')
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
  .action(async (options) => {
    const { createRotateKeysCommand } = await import('../src/commands/rotate-keys.js');
    const cmd = createRotateKeysCommand();
    await cmd.parseAsync(process.argv, { from: 'user' });
  });

// Error handling
program.exitOverride((err) => {
  if (err.code !== 'commander.help') {
    console.error(chalk.red('Error:'), err.message);
    process.exit(1);
  }
  process.exit(0);
});

// Parse arguments
program.parse();
