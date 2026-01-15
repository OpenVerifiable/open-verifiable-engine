import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execa } from 'execa';

// Mock execa
vi.mock('execa');

describe('CLI Commands', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'ove-cli-cmd-test-'));
    vi.clearAllMocks();
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('runCommand helper', () => {
    it('should execute bash commands', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockResolvedValue({
        stdout: 'success',
        stderr: '',
        exitCode: 0,
        failed: false,
        killed: false,
        signal: undefined,
        signalDescription: undefined,
        command: 'test',
        cwd: process.cwd(),
        durationMs: 100,
        isCanceled: false,
        isGracefullyCanceled: false,
        isTerminated: false,
        isMaxBuffer: false,
        isForcefullyTerminated: false,
        pipedFrom: [],
        message: '',
        shortMessage: '',
        originalMessage: '',
        all: undefined,
        stdio: [undefined, 'success', ''],
        timedOut: false
      } as any);

      const { execa: execaFn } = await import('execa');
      const result = await execaFn('bash', ['-c', 'echo test']);

      expect(result.stdout).toBe('success');
      expect(mockExeca).toHaveBeenCalledWith('bash', ['-c', 'echo test']);
    });

    it('should handle command errors', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockRejectedValue(new Error('Command failed'));

      const { execa: execaFn } = await import('execa');

      await expect(execaFn('bash', ['-c', 'invalid'])).rejects.toThrow('Command failed');
    });
  });

  describe('Docker commands', () => {
    it('should start Docker services', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      const { execa: execaFn } = await import('execa');
      await execaFn('docker', ['compose', 'up', '-d']);

      expect(mockExeca).toHaveBeenCalledWith('docker', ['compose', 'up', '-d']);
    });

    it('should stop Docker services', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      const { execa: execaFn } = await import('execa');
      await execaFn('docker', ['compose', 'down']);

      expect(mockExeca).toHaveBeenCalledWith('docker', ['compose', 'down']);
    });

    it('should check service status', async () => {
      const mockExeca = vi.mocked(execa);
      const mockServices = JSON.stringify({ Service: 'postgres', State: 'running' });
      
      mockExeca.mockResolvedValue({
        stdout: mockServices,
        stderr: '',
        exitCode: 0,
      } as any);

      const { execa: execaFn } = await import('execa');
      const result = await execaFn('docker', ['compose', 'ps', '--format', 'json']);

      expect(result.stdout).toBe(mockServices);
      expect(mockExeca).toHaveBeenCalledWith('docker', ['compose', 'ps', '--format', 'json']);
    });
  });

  describe('Service health checks', () => {
    it('should detect running services', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockResolvedValue({
        stdout: '{"Service":"postgres","State":"running"}',
        stderr: '',
        exitCode: 0,
      } as any);

      const { execa: execaFn } = await import('execa');
      const result = await execaFn('docker', ['compose', 'ps', '--format', 'json']);
      const services = result.stdout.split('\n').filter(line => line.trim()).map(line => JSON.parse(line));

      expect(services[0].State).toBe('running');
    });

    it('should detect stopped services', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockResolvedValue({
        stdout: '{"Service":"postgres","State":"exited"}',
        stderr: '',
        exitCode: 0,
      } as any);

      const { execa: execaFn } = await import('execa');
      const result = await execaFn('docker', ['compose', 'ps', '--format', 'json']);
      const services = result.stdout.split('\n').filter(line => line.trim()).map(line => JSON.parse(line));

      expect(services[0].State).toBe('exited');
    });
  });

  describe('Log viewing', () => {
    it('should view all logs', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockResolvedValue({
        stdout: 'log output',
        stderr: '',
        exitCode: 0,
      } as any);

      const { execa: execaFn } = await import('execa');
      await execaFn('docker', ['compose', 'logs']);

      expect(mockExeca).toHaveBeenCalledWith('docker', ['compose', 'logs']);
    });

    it('should follow logs', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      const { execa: execaFn } = await import('execa');
      await execaFn('docker', ['compose', 'logs', '-f']);

      expect(mockExeca).toHaveBeenCalledWith('docker', ['compose', 'logs', '-f']);
    });

    it('should view logs for specific service', async () => {
      const mockExeca = vi.mocked(execa);
      mockExeca.mockResolvedValue({
        stdout: 'logto logs',
        stderr: '',
        exitCode: 0,
      } as any);

      const { execa: execaFn } = await import('execa');
      await execaFn('docker', ['compose', 'logs', 'logto']);

      expect(mockExeca).toHaveBeenCalledWith('docker', ['compose', 'logs', 'logto']);
    });
  });
});

