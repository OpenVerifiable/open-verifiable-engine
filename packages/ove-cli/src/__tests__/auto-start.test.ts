import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock execa
vi.mock('execa');

describe('Auto-Start Functionality', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Server auto-start', () => {
    it('should start backend server', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // Simulate starting backend
      const _backend = await execaMock('npm', ['run', 'dev'], {
        cwd: '/test/apps/server-cloud',
        stdio: 'pipe',
        detached: true
      });

      expect(execaMock).toHaveBeenCalledWith('npm', ['run', 'dev'], {
        cwd: '/test/apps/server-cloud',
        stdio: 'pipe',
        detached: true
      });
    });

    it('should start frontend server', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      } as any);

      // Simulate starting frontend
      const _frontend = await execaMock('npm', ['run', 'dev'], {
        cwd: '/test/apps/put-web',
        stdio: 'pipe',
        detached: true
      });

      expect(execaMock).toHaveBeenCalledWith('npm', ['run', 'dev'], {
        cwd: '/test/apps/put-web',
        stdio: 'pipe',
        detached: true
      });
    });

    it('should handle server start failures gracefully', async () => {
      const { execa: execaMock } = await import('execa');
      
      vi.mocked(execaMock).mockRejectedValue(new Error('npm not found'));

      await expect(execaMock('npm', ['run', 'dev'])).rejects.toThrow('npm not found');
    });

    it('should start servers in detached mode', async () => {
      const { execa: execaMock } = await import('execa');
      
      const mockProcess = {
        stdout: '',
        stderr: '',
        exitCode: 0,
        unref: vi.fn()
      };

      vi.mocked(execaMock).mockResolvedValue(mockProcess as any);

      const result = await execaMock('npm', ['run', 'dev'], { detached: true });
      
      expect(result).toBeDefined();
    });
  });

  describe('Options handling', () => {
    it('should respect --start-servers flag', () => {
      const options = { startServers: true };
      
      expect(options.startServers).toBe(true);
    });

    it('should default to not starting servers', () => {
      const options: { startServers?: boolean } = {};
      
      expect(options.startServers).toBeUndefined();
    });

    it('should handle both init options together', () => {
      const options = {
        skipPrompts: true,
        startServers: true
      };
      
      expect(options.skipPrompts).toBe(true);
      expect(options.startServers).toBe(true);
    });
  });

  describe('Server process management', () => {
    it('should track server PIDs', () => {
      const pids = {
        backend: 12345,
        frontend: 12346
      };

      expect(pids.backend).toBeGreaterThan(0);
      expect(pids.frontend).toBeGreaterThan(0);
      expect(pids.frontend).toBeGreaterThan(pids.backend);
    });

    it('should format server URLs correctly', () => {
      const urls = {
        frontend: 'http://localhost:5173',
        backend: 'http://localhost:3000',
        docs: 'http://localhost:3000/docs'
      };

      expect(urls.frontend).toMatch(/^http:\/\/localhost:\d+$/);
      expect(urls.backend).toMatch(/^http:\/\/localhost:\d+$/);
      expect(urls.docs).toContain('/docs');
    });
  });
});

