import { execa } from 'execa';
import { join } from 'path';

export interface ServiceOptions {
  infra?: boolean;
  apps?: boolean;
  all?: boolean;
}

export interface ServiceInfo {
  name: string;
  state: string;
  health?: string;
  ports?: string;
}

export async function startServices(composeDir: string, options: ServiceOptions = {}, engineRoot?: string): Promise<boolean> {
  try {
    // Start without Caddy (has port conflicts in dev)
    await execa('docker', ['compose', 'up', '-d', 'postgres', 'master', 'volume', 'filer', 's3', 'logto', 'studio'], { cwd: composeDir });
    
    // If apps flag is set, start the applications
    if ((options.all || options.apps) && engineRoot) {
      // Clean up any existing processes on ports 3000 and 5173
      try {
        await execa('bash', ['-c', 'lsof -ti:3000 | xargs kill -9 2>/dev/null || true'], { cwd: engineRoot });
        await execa('bash', ['-c', 'lsof -ti:5173 | xargs kill -9 2>/dev/null || true'], { cwd: engineRoot });
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch {
        // Ignore cleanup errors
      }
      
      // Use pnpm dev:apps to start both apps with concurrently
      // This runs in the background, so we don't await it
      execa('pnpm', ['dev:apps'], { 
        cwd: engineRoot,
        stdio: 'inherit' // Show output in real-time
      }).catch(() => {
        // Ignore errors - apps might already be running
      });
    }
    
    return true;
  } catch (error) {
    return false;
  }
}

export async function stopServices(composeDir: string): Promise<boolean> {
  try {
    await execa('docker', ['compose', 'down'], { cwd: composeDir });
    return true;
  } catch (error) {
    return false;
  }
}

export async function getServiceStatus(composeDir: string): Promise<ServiceInfo[]> {
  try {
    const { stdout } = await execa('docker', ['compose', 'ps', '--format', 'json'], { cwd: composeDir });
    
    if (!stdout.trim()) {
      return [];
    }
    
    const services = stdout
      .split('\n')
      .filter(line => line.trim())
      .map(line => {
        try {
          const svc = JSON.parse(line);
          return {
            name: svc.Service || svc.name,
            state: svc.State || svc.status,
            health: svc.Health || undefined,
            ports: svc.Ports || undefined
          } as ServiceInfo;
        } catch {
          return null;
        }
      })
      .filter((svc): svc is ServiceInfo => svc !== null);
    
    return services;
  } catch (error) {
    return [];
  }
}

export async function viewLogs(composeDir: string, service?: string, follow: boolean = false): Promise<void> {
  const args = ['compose', 'logs'];
  
  if (follow) {
    args.push('-f');
  }
  
  if (service) {
    args.push(service);
  }
  
  await execa('docker', args, { cwd: composeDir, stdio: 'inherit' });
}

export function isServiceHealthy(service: ServiceInfo): boolean {
  return service.state === 'running' && (!service.health || service.health === 'healthy');
}

export function formatServiceStatus(service: ServiceInfo): string {
  const statusIcon = isServiceHealthy(service) ? '●' : '○';
  return `${statusIcon} ${service.name.padEnd(12)} ${service.state}`;
}

