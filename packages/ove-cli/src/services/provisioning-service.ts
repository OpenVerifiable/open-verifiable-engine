import { join } from 'path';
import { execa } from 'execa';

export interface ProvisionOptions {
  skipConnectors?: boolean;
  connectorsOnly?: boolean;
  force?: boolean;
}

/**
 * DockerUtils interface for type safety
 */
interface DockerUtils {
  exec(service: string, command: string[], options?: { env?: Record<string, string>; stdin?: string }): Promise<string>;
  psql(database: string, query: string, options?: { host?: string }): Promise<string>;
}

/**
 * ProvisioningService - Manages Logto provisioning state
 */
export class ProvisioningService {
  private docker: DockerUtils | null = null;

  constructor(
    private engineRoot: string
  ) {}

  /**
   * Lazy load DockerUtils to avoid import issues
   */
  private async getDocker(): Promise<DockerUtils> {
    if (!this.docker) {
      const dockerUtilsPath = join(this.engineRoot, 'tools/dev-cluster/dist/lib/docker-utils.js');
      const { DockerUtils: DockerUtilsClass } = await import(dockerUtilsPath);
      const composeDir = join(this.engineRoot, 'tools/dev-cluster');
      this.docker = new DockerUtilsClass(composeDir) as DockerUtils;
    }
    return this.docker;
  }

  /**
   * Check if Logto is already provisioned
   */
  async isLogtoProvisioned(): Promise<boolean> {
    try {
      // Check connector count
      const connectors = await this.getConnectorCount();
      
      // Check database endpoint
      const dbEndpoint = await this.getDbEndpoint();
      
      // Provisioned if we have connectors AND endpoint
      return connectors >= 2 && dbEndpoint.length > 0;
    } catch {
      return false;
    }
  }

  /**
   * Get count of custom connectors installed
   */
  private async getConnectorCount(): Promise<number> {
    try {
      const docker = await this.getDocker();
      const result = await docker.exec('logto', [
        'npm',
        '--prefix',
        '/etc/logto',
        'list'
      ]);
      
      const lines = result.split('\n');
      return lines.filter((line: string) => line.includes('@openverifiable/connector')).length;
    } catch {
      return 0;
    }
  }

  /**
   * Get database endpoint value
   */
  private async getDbEndpoint(): Promise<string> {
    try {
      const docker = await this.getDocker();
      const result = await docker.psql(
        'logto',
        "SELECT value->>'endpoint' FROM systems WHERE key='oidc';"
      );
      return result.trim();
    } catch {
      return '';
    }
  }

  /**
   * Provision Logto
   */
  async provisionLogto(options?: ProvisionOptions): Promise<void> {
    const scriptsDir = join(this.engineRoot, 'tools/dev-cluster/scripts');
    const composeDir = join(this.engineRoot, 'tools/dev-cluster');
    const provisionScript = join(scriptsDir, 'provision-logto.sh');

    const env = {
      ...process.env,
      SKIP_CONNECTORS: options?.skipConnectors ? '1' : '0',
    };

    await execa('bash', [provisionScript], {
      cwd: composeDir,
      env,
      stdio: 'inherit',
    });
  }

  /**
   * Provision Logto only if needed
   */
  async provisionIfNeeded(options?: ProvisionOptions): Promise<boolean> {
    if (await this.isLogtoProvisioned() && !options?.force) {
      return false; // Already provisioned
    }
    
    await this.provisionLogto(options);
    return true; // Provisioned
  }
}

