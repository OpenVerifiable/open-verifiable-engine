import { execa } from 'execa';
export async function startServices(composeDir, options = {}) {
    try {
        await execa('docker', ['compose', 'up', '-d'], { cwd: composeDir });
        return true;
    }
    catch (error) {
        return false;
    }
}
export async function stopServices(composeDir) {
    try {
        await execa('docker', ['compose', 'down'], { cwd: composeDir });
        return true;
    }
    catch (error) {
        return false;
    }
}
export async function getServiceStatus(composeDir) {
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
                    health: svc.Health,
                    ports: svc.Ports
                };
            }
            catch {
                return null;
            }
        })
            .filter((svc) => svc !== null);
        return services;
    }
    catch (error) {
        return [];
    }
}
export async function viewLogs(composeDir, service, follow = false) {
    const args = ['compose', 'logs'];
    if (follow) {
        args.push('-f');
    }
    if (service) {
        args.push(service);
    }
    await execa('docker', args, { cwd: composeDir, stdio: 'inherit' });
}
export function isServiceHealthy(service) {
    return service.state === 'running' && (!service.health || service.health === 'healthy');
}
export function formatServiceStatus(service) {
    const statusIcon = isServiceHealthy(service) ? '●' : '○';
    return `${statusIcon} ${service.name.padEnd(12)} ${service.state}`;
}
