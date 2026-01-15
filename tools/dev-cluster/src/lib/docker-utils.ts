import { execa } from 'execa';
import { setTimeout } from 'timers/promises';
import { join } from 'path';
import type { DockerComposeOptions, PsqlOptions } from './types.js';

/**
 * Docker utilities for executing commands in containers
 * Replaces scattered Docker exec commands across shell scripts
 */
export class DockerUtils {
  constructor(private composeDir: string) {}

  /**
   * Execute a command in a Docker service
   */
  async exec(
    service: string,
    command: string[],
    options?: { env?: Record<string, string>; stdin?: string }
  ): Promise<string> {
    const args = ['compose', 'exec', '-T'];

    if (options?.env) {
      for (const [key, value] of Object.entries(options.env)) {
        args.push('-e', `${key}=${value}`);
      }
    }

    args.push(service, ...command);

    try {
      const { stdout, stderr, exitCode } = await execa('docker', args, {
        cwd: this.composeDir,
        input: options?.stdin,
        reject: false,
      });

      // Combine stdout and stderr for better error visibility
      // (migration errors often go to stderr)
      const combined = stdout + (stderr ? '\n' + stderr : '');
      return combined;
    } catch (error) {
      throw new Error(`Failed to execute command in ${service}: ${error}`);
    }
  }

  /**
   * Execute a PostgreSQL query
   */
  async psql(database: string, query: string, options?: { host?: string }): Promise<string> {
    const host = options?.host || 'postgres';
    // Escape for bash: escape double quotes and backslashes, but preserve single quotes
    // Since we're using double quotes in bash, single quotes inside are fine
    const escapedQuery = query.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

    return this.exec('postgres', [
      'bash',
      '-c',
      `PGPASSWORD=password psql -h ${host} -U postgres -d ${database} -t -A -c "${escapedQuery}"`,
    ]);
  }

  /**
   * Start Docker Compose services
   */
  async composeUp(services: string[], options?: DockerComposeOptions): Promise<void> {
    const args = ['compose'];

    // Explicitly load env vars from repo-root .env when the compose file is in a subdirectory.
    // This prevents Docker Compose from defaulting to localhost ENDPOINT when run from other dirs.
    const envFilePath = options?.envFile || join(this.composeDir, '../../.env');
    args.push('--env-file', envFilePath);

    args.push('up');

    if (options?.detach) {
      args.push('-d');
    }

    if (options?.forceRecreate) {
      args.push('--force-recreate');
    }

    if (options?.noDeps) {
      args.push('--no-deps');
    }

    args.push(...services);

    // Ensure env-file values win over stale exported vars in the parent process.
    const childEnv: Record<string, string> = { ...(process.env as Record<string, string>) };
    delete childEnv.PUBLIC_LOGTO_DOMAIN;
    delete childEnv.NGROK_LOGTO_DOMAIN;
    delete childEnv.PUBLIC_LOGTO_URL;

    try {
      await execa('docker', args, {
        cwd: this.composeDir,
        stdio: 'inherit',
        env: childEnv,
        extendEnv: false,
      });
    } catch (error) {
      throw new Error(`Failed to start services: ${error}`);
    }
  }

  /**
   * Stop Docker Compose services
   */
  async composeDown(options?: DockerComposeOptions): Promise<void> {
    const args = ['compose'];

    const envFilePath = options?.envFile || join(this.composeDir, '../../.env');
    args.push('--env-file', envFilePath);

    args.push('down');

    if (options?.volumes) {
      args.push('-v');
    }

    const childEnv: Record<string, string> = { ...(process.env as Record<string, string>) };
    delete childEnv.PUBLIC_LOGTO_DOMAIN;
    delete childEnv.NGROK_LOGTO_DOMAIN;
    delete childEnv.PUBLIC_LOGTO_URL;

    try {
      await execa('docker', args, {
        cwd: this.composeDir,
        stdio: 'inherit',
        env: childEnv,
        extendEnv: false,
      });
    } catch (error) {
      throw new Error(`Failed to stop services: ${error}`);
    }
  }

  /**
   * Wait for a service to become healthy
   */
  async waitForHealthy(service: string, maxAttempts: number = 30): Promise<boolean> {
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const { stdout } = await execa(
          'docker',
          ['compose', 'ps', '--format', 'json', service],
          {
            cwd: this.composeDir,
            reject: false,
          }
        );

        if (stdout) {
          const statuses = stdout
            .trim()
            .split('\n')
            .filter((line) => line.trim())
            .map((line) => {
              try {
                return JSON.parse(line);
              } catch {
                return null;
              }
            });

          const serviceStatus = statuses.find((s) => s?.Service === service);
          if (serviceStatus) {
            if (serviceStatus.Health === 'healthy' || serviceStatus.State === 'running') {
              return true;
            }
          }
        }
      } catch (error) {
        // Continue waiting
      }

      await setTimeout(2000);
    }

    return false;
  }

  /**
   * Get logs from a service
   */
  async logs(
    service: string,
    options?: { follow?: boolean; tail?: number }
  ): Promise<string> {
    const args = ['compose', 'logs'];

    if (options?.follow) {
      args.push('-f');
    }

    if (options?.tail) {
      args.push('--tail', options.tail.toString());
    }

    args.push(service);

    try {
      const { stdout } = await execa('docker', args, {
        cwd: this.composeDir,
        reject: false,
      });

      return stdout;
    } catch (error) {
      throw new Error(`Failed to get logs from ${service}: ${error}`);
    }
  }

  /**
   * Wait for a service to complete (exit)
   */
  async waitForService(service: string, maxWait: number = 120): Promise<number> {
    for (let i = 0; i < maxWait; i++) {
      try {
        const { stdout } = await execa(
          'docker',
          ['compose', 'ps', '-a', '--format', 'json', service],
          {
            cwd: this.composeDir,
            reject: false,
          }
        );

        if (stdout) {
          const statuses = stdout
            .trim()
            .split('\n')
            .filter((line) => line.trim())
            .map((line) => {
              try {
                return JSON.parse(line);
              } catch {
                return null;
              }
            });

          const serviceStatus = statuses.find((s) => s?.Service === service);
          if (serviceStatus && serviceStatus.State !== 'running') {
            // Service has stopped, return exit code
            return parseInt(serviceStatus.ExitCode || '0', 10);
          }
        }
      } catch (error) {
        // Continue waiting
      }

      await setTimeout(1000);
    }

    throw new Error(`Service ${service} did not complete within ${maxWait} seconds`);
  }

  /**
   * Restart a service
   */
  async restart(service: string): Promise<void> {
    try {
      await execa('docker', ['compose', 'restart', service], {
        cwd: this.composeDir,
      });
    } catch (error) {
      throw new Error(`Failed to restart ${service}: ${error}`);
    }
  }

  /**
   * Build Docker Compose services
   */
  async composeBuild(services: string[]): Promise<void> {
    const args = ['compose', 'build', ...services];
    
    try {
      await execa('docker', args, {
        cwd: this.composeDir,
        stdio: 'inherit', // Show build output
      });
    } catch (error) {
      throw new Error(`Failed to build services: ${error}`);
    }
  }
}


