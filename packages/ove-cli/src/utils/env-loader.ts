import { readFileSync, existsSync } from 'fs';
import { join, parse } from 'path';
import inquirer from 'inquirer';
import chalk from 'chalk';

/**
 * Simple .env file parser
 */
function parseEnvFile(filePath: string): Record<string, string> {
  const env: Record<string, string> = {};
  
  if (!existsSync(filePath)) {
    return env;
  }
  
  try {
    const content = readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    
    for (const line of lines) {
      const trimmed = line.trim();
      // Skip empty lines and comments
      if (!trimmed || trimmed.startsWith('#')) {
        continue;
      }
      
      // Parse KEY=VALUE format
      const match = trimmed.match(/^([^=:#]+)=(.*)$/);
      if (match) {
        const key = match[1].trim();
        let value = match[2].trim();
        
        // Remove quotes if present
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        
        env[key] = value;
      }
    }
  } catch (error) {
    console.warn(chalk.yellow(`Warning: Could not parse .env file: ${error instanceof Error ? error.message : 'Unknown error'}`));
  }
  
  return env;
}

/**
 * Find .env file in current directory or parent directories
 */
export function findEnvFile(startPath: string = process.cwd()): string | null {
  let currentPath = startPath;
  const root = parse(currentPath).root;
  
  while (currentPath !== root) {
    const envPath = join(currentPath, '.env');
    if (existsSync(envPath)) {
      return envPath;
    }
    currentPath = join(currentPath, '..');
  }
  
  // Also check in engine root if OVE_ENGINE_ROOT is set
  if (process.env.OVE_ENGINE_ROOT) {
    const engineEnvPath = join(process.env.OVE_ENGINE_ROOT, '.env');
    if (existsSync(engineEnvPath)) {
      return engineEnvPath;
    }
  }
  
  return null;
}

/**
 * Prompt user if they want to use a .env file and get the path
 * Returns the path to the .env file, or null if user doesn't want to use one
 */
export async function promptForEnvFile(): Promise<string | null> {
  const { useEnv } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'useEnv',
      message: 'Do you want to load secrets from a .env file?',
      default: true
    }
  ]);
  
  if (!useEnv) {
    return null;
  }
  
  // Find default .env file path
  const defaultEnvPath = findEnvFile() || '.env';
  
  const { envPath } = await inquirer.prompt([
    {
      type: 'input',
      name: 'envPath',
      message: 'Enter path to .env file:',
      default: defaultEnvPath,
      validate: (input: string) => {
        if (!input || input.trim().length === 0) {
          return 'Path cannot be empty';
        }
        return true;
      }
    }
  ]);
  
  return envPath.trim();
}

/**
 * Load environment variables from .env file
 */
export function loadEnvFile(customPath?: string): Record<string, string> {
  const envPath = customPath || findEnvFile();
  
  if (!envPath) {
    return {};
  }
  
  if (!existsSync(envPath)) {
    console.warn(chalk.yellow(`Warning: .env file not found at: ${envPath}`));
    return {};
  }
  
  console.log(chalk.gray(`Loading environment variables from: ${envPath}`));
  return parseEnvFile(envPath);
}

/**
 * Get a secret value, checking .env first, then prompting if not found
 */
export async function getSecret(
  envVars: Record<string, string>,
  envKey: string,
  promptConfig: {
    message: string;
    type?: 'input' | 'password';
    validate?: (input: string) => boolean | string;
    default?: string;
  }
): Promise<string> {
  // Check if value exists in env vars
  if (envVars[envKey] && envVars[envKey].trim()) {
    return envVars[envKey].trim();
  }
  
  // Also check process.env as fallback
  if (process.env[envKey] && process.env[envKey].trim()) {
    return process.env[envKey].trim();
  }
  
  // Prompt user for the secret
  const { value } = await inquirer.prompt([
    {
      type: promptConfig.type || 'input',
      name: 'value',
      message: promptConfig.message,
      validate: promptConfig.validate,
      default: promptConfig.default
    }
  ]);
  
  return value;
}

/**
 * Get multiple secrets with .env support
 */
export async function getSecrets(
  secrets: Array<{
    envKey: string;
    promptConfig: {
      message: string;
      type?: 'input' | 'password';
      validate?: (input: string) => boolean | string;
      default?: string;
    };
  }>,
  useEnvFile: boolean = true,
  envFilePath?: string
): Promise<Record<string, string>> {
  let envVars: Record<string, string> = {};
  
  if (useEnvFile) {
    envVars = loadEnvFile(envFilePath);
  }
  
  const results: Record<string, string> = {};
  
  for (const secret of secrets) {
    results[secret.envKey] = await getSecret(envVars, secret.envKey, secret.promptConfig);
  }
  
  return results;
}

