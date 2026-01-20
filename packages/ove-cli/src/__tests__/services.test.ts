import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  startServices,
  stopServices,
  getServiceStatus,
  viewLogs,
  isServiceHealthy,
  formatServiceStatus,
  type ServiceInfo
} from '../commands/services.js';

// Mock execa
vi.mock('execa');

describe('Services Commands', () => {
  const testComposeDir = '/test/compose';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('startServices', () => {
    it('should start Docker services successfully', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await startServices(testComposeDir);

      expect(result).toBe(true);
      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'up', '-d'], {
        cwd: testComposeDir
      });
    });

    it('should return false on Docker error', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Docker not running'));

      const result = await startServices(testComposeDir);

      expect(result).toBe(false);
    });

    it('should handle different service options', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      await startServices(testComposeDir, { infra: true });

      expect(execaMock).toHaveBeenCalled();
    });
  });

  describe('stopServices', () => {
    it('should stop Docker services successfully', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      const result = await stopServices(testComposeDir);

      expect(result).toBe(true);
      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'down'], {
        cwd: testComposeDir
      });
    });

    it('should return false on error', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Failed to stop'));

      const result = await stopServices(testComposeDir);

      expect(result).toBe(false);
    });
  });

  describe('getServiceStatus', () => {
    it('should parse service status correctly', async () => {
      const { execa: execaMock } = await import('execa');
      const mockService = { Service: 'postgres', State: 'running', Health: 'healthy' };
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: JSON.stringify(mockService),
        stderr: '',
        exitCode: 0,
      } as any);

      const services = await getServiceStatus(testComposeDir);

      expect(services).toHaveLength(1);
      expect(services[0].name).toBe('postgres');
      expect(services[0].state).toBe('running');
      expect(services[0].health).toBe('healthy');
    });

    it('should handle multiple services', async () => {
      const { execa: execaMock } = await import('execa');
      const mockServices = [
        { Service: 'postgres', State: 'running' },
        { Service: 'logto', State: 'running' }
      ];
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: mockServices.map(s => JSON.stringify(s)).join('\n'),
        stderr: '',
        exitCode: 0,
      } as any);

      const services = await getServiceStatus(testComposeDir);

      expect(services).toHaveLength(2);
      expect(services[0].name).toBe('postgres');
      expect(services[1].name).toBe('logto');
    });

    it('should return empty array when no services running', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      const services = await getServiceStatus(testComposeDir);

      expect(services).toHaveLength(0);
    });

    it('should handle Docker not running', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('Docker not available'));

      const services = await getServiceStatus(testComposeDir);

      expect(services).toHaveLength(0);
    });

    it('should handle invalid JSON gracefully', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'invalid json\n{"Service":"test","State":"running"}',
        stderr: '',
        exitCode: 0,
      } as any);

      const services = await getServiceStatus(testComposeDir);

      // Should skip invalid JSON and parse valid one
      expect(services).toHaveLength(1);
      expect(services[0].name).toBe('test');
    });
  });

  describe('viewLogs', () => {
    it('should view all logs', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'log output',
        stderr: '',
        exitCode: 0,
      } as any);

      await viewLogs(testComposeDir);

      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'logs'], {
        cwd: testComposeDir,
        stdio: 'inherit'
      });
    });

    it('should follow logs with -f flag', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      await viewLogs(testComposeDir, undefined, true);

      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'logs', '-f'], {
        cwd: testComposeDir,
        stdio: 'inherit'
      });
    });

    it('should filter logs by service', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: 'logto logs',
        stderr: '',
        exitCode: 0,
      } as any);

      await viewLogs(testComposeDir, 'logto');

      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'logs', 'logto'], {
        cwd: testComposeDir,
        stdio: 'inherit'
      });
    });

    it('should combine service and follow flags', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      await viewLogs(testComposeDir, 'postgres', true);

      expect(execaMock).toHaveBeenCalledWith('docker', ['compose', 'logs', '-f', 'postgres'], {
        cwd: testComposeDir,
        stdio: 'inherit'
      });
    });
  });

  describe('isServiceHealthy', () => {
    it('should detect healthy running service', () => {
      const service: ServiceInfo = {
        name: 'postgres',
        state: 'running',
        health: 'healthy'
      };

      expect(isServiceHealthy(service)).toBe(true);
    });

    it('should detect unhealthy running service', () => {
      const service: ServiceInfo = {
        name: 'postgres',
        state: 'running',
        health: 'unhealthy'
      };

      expect(isServiceHealthy(service)).toBe(false);
    });

    it('should detect stopped service', () => {
      const service: ServiceInfo = {
        name: 'postgres',
        state: 'exited'
      };

      expect(isServiceHealthy(service)).toBe(false);
    });

    it('should consider running service without health check as healthy', () => {
      const service: ServiceInfo = {
        name: 'logto',
        state: 'running'
      };

      expect(isServiceHealthy(service)).toBe(true);
    });
  });

  describe('formatServiceStatus', () => {
    it('should format healthy service with filled circle', () => {
      const service: ServiceInfo = {
        name: 'postgres',
        state: 'running',
        health: 'healthy'
      };

      const formatted = formatServiceStatus(service);

      expect(formatted).toContain('●');
      expect(formatted).toContain('postgres');
      expect(formatted).toContain('running');
    });

    it('should format unhealthy service with empty circle', () => {
      const service: ServiceInfo = {
        name: 'postgres',
        state: 'exited'
      };

      const formatted = formatServiceStatus(service);

      expect(formatted).toContain('○');
      expect(formatted).toContain('postgres');
      expect(formatted).toContain('exited');
    });

    it('should pad service names consistently', () => {
      const service1: ServiceInfo = { name: 'db', state: 'running' };
      const service2: ServiceInfo = { name: 'application', state: 'running' };

      const formatted1 = formatServiceStatus(service1);
      const formatted2 = formatServiceStatus(service2);

      // Both should contain padded names and states
      expect(formatted1).toContain('db');
      expect(formatted1).toContain('running');
      expect(formatted2).toContain('application');
      expect(formatted2).toContain('running');
      
      // Service names should be padded
      expect(formatted1.indexOf('running')).toBeGreaterThan(formatted1.indexOf('db'));
      expect(formatted2.indexOf('running')).toBeGreaterThan(formatted2.indexOf('application'));
    });
  });
});

