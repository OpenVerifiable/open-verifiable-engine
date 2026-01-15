import chalk from 'chalk';
import { join } from 'path';
import { existsSync } from 'fs';
import { parseEnvFileStructured } from '../utils/env-manager.js';

export interface DoctorResult {
  ok: boolean;
  issues: string[];
}

/**
 * Best-effort health checks that catch the most common local dev footguns.
 * Intentionally does not require Docker, Vault, or network access.
 */
export async function runDoctor(engineRoot: string): Promise<DoctorResult> {
  const issues: string[] = [];

  const engineEnvPath = join(engineRoot, '.env');
  const putWebEnvPath = join(engineRoot, 'apps', 'put-web', '.env.local');

  const engineEnv = parseEnvFileStructured(engineEnvPath).variables;
  const putWebEnv = parseEnvFileStructured(putWebEnvPath).variables;

  const engineAppId = engineEnv.get('VITE_LOGTO_APP_ID') || '';
  const putWebAppId = putWebEnv.get('VITE_LOGTO_APP_ID') || '';

  if (!existsSync(engineEnvPath)) {
    issues.push(`Missing engine .env at ${engineEnvPath}`);
  }

  if (!existsSync(putWebEnvPath)) {
    issues.push(`Missing put-web .env.local at ${putWebEnvPath}`);
  }

  if (engineAppId && putWebAppId && engineAppId !== putWebAppId) {
    issues.push(
      `VITE_LOGTO_APP_ID mismatch: engine(.env)=${engineAppId} vs put-web(.env.local)=${putWebAppId}. ` +
        'Run ove init (or ove sync-env) and restart the frontend.'
    );
  }

  if (!engineAppId) {
    issues.push('VITE_LOGTO_APP_ID is missing in engine .env (run ove init).');
  }

  if (!putWebAppId) {
    issues.push('VITE_LOGTO_APP_ID is missing in apps/put-web/.env.local (run ove init or ove sync-env).');
  }

  const ok = issues.length === 0;

  // Output (human-friendly)
  console.log(chalk.blue('🏥 ove doctor'));
  console.log('');

  console.log(chalk.bold('Environment files'));
  console.log(`- .env: ${existsSync(engineEnvPath) ? chalk.green('found') : chalk.red('missing')}`);
  console.log(
    `- apps/put-web/.env.local: ${existsSync(putWebEnvPath) ? chalk.green('found') : chalk.red('missing')}`
  );
  console.log('');

  console.log(chalk.bold('Logto SPA App ID'));
  console.log(`- engine .env: ${engineAppId ? engineAppId : chalk.gray('(missing)')}`);
  console.log(`- put-web .env.local: ${putWebAppId ? putWebAppId : chalk.gray('(missing)')}`);
  console.log('');

  if (ok) {
    console.log(chalk.green('✅ No issues found'));
  } else {
    console.log(chalk.yellow('⚠️  Issues found:'));
    for (const issue of issues) {
      console.log(chalk.yellow(`- ${issue}`));
    }
  }

  return { ok, issues };
}




















