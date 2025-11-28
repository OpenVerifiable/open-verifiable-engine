import { execa } from 'execa';
import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import path from 'node:path';
import fs from 'node:fs/promises';

const LOGTO_BASE_URL = 'http://localhost:3002';
const LOGTO_API_URL = 'http://localhost:3001';

const STANDARD_CONNECTORS = [
  'Google',
  'GitHub',
  'Facebook',
  'Discord',
  'LinkedIn'
] as const;

const CUSTOM_CONNECTORS = [
  'Adobe',
  'Patreon',
  'Telegram'
] as const;

const SETUP_URLS: Record<string, string> = {
  Google: 'https://console.cloud.google.com/apis/credentials',
  GitHub: 'https://github.com/settings/developers',
  Facebook: 'https://developers.facebook.com/apps',
  Discord: 'https://discord.com/developers/applications',
  LinkedIn: 'https://www.linkedin.com/developers/apps'
};

const CONNECTOR_IDS: Record<string, string> = {
  Google: '@logto/connector-google',
  GitHub: '@logto/connector-github',
  Facebook: '@logto/connector-facebook',
  Discord: '@logto/connector-discord',
  LinkedIn: '@logto/connector-linkedin',
  Adobe: '@openverifiable/logto-connector-adobe',
  Patreon: '@openverifiable/logto-connector-patreon',
  Telegram: '@cheqd/connector-telegram'
};

export interface ConnectorConfig {
  clientId?: string;
  clientSecret?: string;
  botToken?: string;
  origin?: string;
  redirectUri?: string;
}

/**
 * Main entry point for connector setup
 */
export async function setupConnectors(engineRoot: string, options: { skipPrompts?: boolean } = {}): Promise<void> {
  if (options.skipPrompts) {
    return;
  }

  console.log(chalk.blue('╔════════════════════════════════════════════════════════════════╗'));
  console.log(chalk.blue('║  Social Connector Setup Helper                                 ║'));
  console.log(chalk.blue('╚════════════════════════════════════════════════════════════════╝'));
  console.log('');

  const { setupNow } = await inquirer.prompt([{
    type: 'confirm',
    name: 'setupNow',
    message: 'Do you want to set up social connectors now?',
    default: false
  }]);

  if (!setupNow) {
    return;
  }

  const { setupCustom } = await inquirer.prompt([{
    type: 'confirm',
    name: 'setupCustom',
    message: 'Do you want to install custom connectors (Adobe, Patreon, Telegram)?',
    default: true
  }]);

  if (setupCustom) {
    await setupCustomConnectors(engineRoot);
  }

  while (true) {
    const choices = [
      ...STANDARD_CONNECTORS,
      new inquirer.Separator(),
      ...CUSTOM_CONNECTORS,
      new inquirer.Separator(),
      'Finish'
    ];

    const { connector } = await inquirer.prompt([{
      type: 'list',
      name: 'connector',
      message: 'Select a connector to configure:',
      choices,
      pageSize: 15
    }]);

    if (connector === 'Finish') {
      break;
    }

    await configureConnector(connector, engineRoot);
  }
}

/**
 * Install custom connectors from the open-verifiable-logto-connectors repo
 */
export async function setupCustomConnectors(engineRoot: string): Promise<void> {
  const spinner = ora('Setting up custom connectors...').start();
  
  try {
    // Try to find the connectors repo
    let connectorsPath = path.resolve(engineRoot, '../open-verifiable-logto-connectors');
    
    try {
      await fs.access(connectorsPath);
    } catch {
      spinner.stop();
      const { pathInput } = await inquirer.prompt([{
        type: 'input',
        name: 'pathInput',
        message: 'Could not find open-verifiable-logto-connectors. Please enter the path:',
        default: '/home/luke-nispel/apps/OpenVerifiable/open-verifiable-logto-connectors'
      }]);
      connectorsPath = pathInput;
      spinner.start();
    }

    spinner.text = 'Copying connectors to Logto container...';
    
    const composeDir = path.resolve(engineRoot, 'tools/dev-cluster');
    
    // Get container name
    const { stdout: containerName } = await execa('docker', ['compose', 'ps', '-q', 'logto'], { 
      cwd: composeDir,
      reject: false 
    });
    
    if (!containerName || !containerName.trim()) {
      throw new Error('Logto container not found. Is the cluster running?');
    }

    const containerId = containerName.trim();
    
    // Create temp dir in container
    await execa('docker', ['exec', containerId, 'mkdir', '-p', '/tmp/custom-connectors']);

    // Copy connectors from host to container
    const connectorsSource = path.join(connectorsPath, 'connectors');
    await execa('docker', ['cp', connectorsSource, `${containerId}:/tmp/custom-connectors/`]);
    
    // Determine where Logto is installed in the container
    let targetDir = '/etc/logto/packages/connectors';
    try {
      await execa('docker', ['exec', containerId, 'test', '-d', '/etc/logto/packages/connectors']);
    } catch {
      // Try alternative location
      try {
        await execa('docker', ['exec', containerId, 'test', '-d', '/app/packages/connectors']);
        targetDir = '/app/packages/connectors';
      } catch {
        throw new Error('Could not find Logto connectors directory in container');
      }
    }

    spinner.text = `Installing connectors to ${targetDir}...`;
    // Move files to the connectors directory
    await execa('docker', ['exec', containerId, 'sh', '-c', `cp -r /tmp/custom-connectors/connectors/* ${targetDir}/ 2>/dev/null || true`]);
    
    spinner.text = 'Linking connectors...';
    // Run `logto connector link` inside the container
    // We need to be in the Logto root (2 levels up from packages/connectors)
    const workDir = path.dirname(path.dirname(targetDir));
    await execa('docker', ['exec', '-w', workDir, containerId, 'npm', 'run', 'cli', 'connector', 'link'], {
      reject: false // Don't fail if linking fails (connectors might already be linked)
    });
    
    // Cleanup
    await execa('docker', ['exec', containerId, 'rm', '-rf', '/tmp/custom-connectors']);

    spinner.succeed('Custom connectors installed and linked!');
  } catch (error: any) {
    spinner.fail(`Failed to setup custom connectors: ${error.message}`);
    throw error;
  }
}

/**
 * Configure a single connector with OAuth credentials
 */
export async function configureConnector(connector: string, engineRoot: string): Promise<void> {
  console.log(chalk.cyan(`\nConfiguring ${connector}...`));
  
  if (CUSTOM_CONNECTORS.includes(connector as any)) {
    console.log(chalk.yellow(`Note: ${connector} is a custom connector.`));
  } else {
    const url = SETUP_URLS[connector];
    if (url) {
      console.log(`Open this URL to create credentials: ${chalk.blue(url)}`);
    }
  }

  let questions: inquirer.Question[] = [];
  
  if (connector === 'Telegram') {
    questions = [
      {
        type: 'password',
        name: 'botToken',
        message: 'Telegram Bot Token:',
        validate: (input: string) => input.length > 0 ? true : 'Token is required'
      },
      {
        type: 'input',
        name: 'origin',
        message: 'Origin (e.g. http://localhost:5173):',
        default: 'http://localhost:5173'
      }
    ];
  } else {
    questions = [
      {
        type: 'input',
        name: 'clientId',
        message: `${connector} Client ID:`,
        validate: (input: string) => input.length > 0 ? true : 'Client ID is required'
      },
      {
        type: 'password',
        name: 'clientSecret',
        message: `${connector} Client Secret:`,
        validate: (input: string) => input.length > 0 ? true : 'Client Secret is required'
      }
    ];

    if (connector === 'Adobe' || connector === 'Patreon') {
      questions.push({
        type: 'input',
        name: 'redirectUri',
        message: 'Redirect URI:',
        default: 'http://localhost:3001/callback'
      });
    }
  }

  const answers = await inquirer.prompt(questions) as ConnectorConfig;
  
  const spinner = ora('Saving configuration...').start();
  try {
    await saveConnectorConfig(connector, answers, engineRoot);
    spinner.succeed(`${connector} configured successfully!`);
  } catch (err: any) {
    spinner.fail(`Failed to configure ${connector}: ${err.message}`);
    throw err;
  }
}

/**
 * Save connector configuration via Logto API
 */
export async function saveConnectorConfig(
  connector: string, 
  config: ConnectorConfig, 
  engineRoot: string
): Promise<void> {
  const connectorId = CONNECTOR_IDS[connector];
  if (!connectorId) {
    throw new Error(`Unknown connector: ${connector}`);
  }
  
  const appSecret = await getAppSecret(engineRoot);
  const accessToken = await getAccessToken(appSecret);

  const payload = {
    connectorId,
    config: config
  };

  const response = await fetch(`${LOGTO_API_URL}/api/connectors`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const text = await response.text();
    // 422 often means it's already configured or invalid config
    throw new Error(`API Error (${response.status}): ${text}`);
  }
}

/**
 * Get the admin app secret from the database
 */
export async function getAppSecret(engineRoot: string): Promise<string> {
  const composeDir = path.resolve(engineRoot, 'tools/dev-cluster');
  const { stdout } = await execa('docker', [
    'compose', 
    'exec', 
    '-T', 
    'postgres', 
    'bash', 
    '-c', 
    "PGPASSWORD=password psql -A -t -U postgres -d originvault -c \"SELECT secret FROM applications WHERE id = 'm-admin';\""
  ], { 
    cwd: composeDir,
    reject: false
  });
  
  const secret = stdout.trim();
  if (!secret) {
    throw new Error('Could not retrieve Admin App Secret from database');
  }
  return secret;
}

/**
 * Get an access token for the Logto Admin API
 */
export async function getAccessToken(appSecret: string): Promise<string> {
  const response = await fetch(`${LOGTO_API_URL}/oidc/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: 'm-admin',
      client_secret: appSecret,
      resource: 'https://admin.logto.app/api',
      scope: 'all'
    })
  });
  
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to get access token: ${response.status} ${text}`);
  }
  
  const data = await response.json() as { access_token?: string };
  if (!data.access_token) {
    throw new Error('No access token in response');
  }
  return data.access_token;
}

