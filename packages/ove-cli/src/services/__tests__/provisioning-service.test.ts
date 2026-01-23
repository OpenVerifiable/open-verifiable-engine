/**
 * Tests for provisioning service
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProvisioningService } from '../provisioning-service.js';
import { execa } from 'execa';

// Mock execa
vi.mock('execa', () => ({
  execa: vi.fn(),
}));

// Mock path.join
vi.mock('node:path', async () => {
  const actual = await vi.importActual('node:path');
  return {
    ...actual,
    join: (...args: string[]) => args.join('/'),
  };
});

describe('ProvisioningService', () => {
  let service: ProvisioningService;
  const mockEngineRoot = '/test/engine';

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ProvisioningService(mockEngineRoot);
  });

  describe('isLogtoProvisioned', () => {
    it('should return true when connectors and endpoint exist', async () => {
      // Mock DockerUtils
      const mockDocker = {
        exec: vi.fn().mockResolvedValue(`
          @openverifiable/connector-test 1.0.0
          @openverifiable/connector-other 1.0.0
          other-package 1.0.0
        `),
        psql: vi.fn().mockResolvedValue('https://example.com/oidc'),
      };

      // Mock dynamic import
      vi.doMock('/test/engine/tools/dev-cluster/dist/lib/docker-utils.js', () => ({
        DockerUtils: vi.fn().mockImplementation(() => mockDocker),
      }));

      const result = await service.isLogtoProvisioned();

      expect(result).toBe(true);
    });

    it('should return false when connectors count is less than 2', async () => {
      const mockDocker = {
        exec: vi.fn().mockResolvedValue(`
          @openverifiable/connector-test 1.0.0
          other-package 1.0.0
        `),
        psql: vi.fn().mockResolvedValue('https://example.com/oidc'),
      };

      vi.doMock('/test/engine/tools/dev-cluster/dist/lib/docker-utils.js', () => ({
        DockerUtils: vi.fn().mockImplementation(() => mockDocker),
      }));

      const result = await service.isLogtoProvisioned();

      expect(result).toBe(false);
    });

    it('should return false when endpoint is empty', async () => {
      const mockDocker = {
        exec: vi.fn().mockResolvedValue(`
          @openverifiable/connector-test 1.0.0
          @openverifiable/connector-other 1.0.0
        `),
        psql: vi.fn().mockResolvedValue(''),
      };

      vi.doMock('/test/engine/tools/dev-cluster/dist/lib/docker-utils.js', () => ({
        DockerUtils: vi.fn().mockImplementation(() => mockDocker),
      }));

      const result = await service.isLogtoProvisioned();

      expect(result).toBe(false);
    });

    it('should return false when DockerUtils throws error', async () => {
      const mockDocker = {
        exec: vi.fn().mockRejectedValue(new Error('Docker error')),
      };

      vi.doMock('/test/engine/tools/dev-cluster/dist/lib/docker-utils.js', () => ({
        DockerUtils: vi.fn().mockImplementation(() => mockDocker),
      }));

      const result = await service.isLogtoProvisioned();

      expect(result).toBe(false);
    });
  });

  describe('provisionLogto', () => {
    it('should call provision script with correct parameters', async () => {
      (execa as any).mockResolvedValue({ exitCode: 0 });

      await service.provisionLogto();

      expect(execa).toHaveBeenCalledWith(
        'bash',
        ['/test/engine/tools/dev-cluster/scripts/provision-logto.sh'],
        expect.objectContaining({
          cwd: '/test/engine/tools/dev-cluster',
          env: expect.objectContaining({
            SKIP_CONNECTORS: '0',
          }),
          stdio: 'inherit',
        })
      );
    });

    it('should pass skipConnectors option', async () => {
      (execa as any).mockResolvedValue({ exitCode: 0 });

      await service.provisionLogto({ skipConnectors: true });

      expect(execa).toHaveBeenCalledWith(
        'bash',
        expect.any(Array),
        expect.objectContaining({
          env: expect.objectContaining({
            SKIP_CONNECTORS: '1',
          }),
        })
      );
    });

    it('should preserve existing environment variables', async () => {
      const originalEnv = process.env.CUSTOM_VAR;
      process.env.CUSTOM_VAR = 'test-value';

      (execa as any).mockResolvedValue({ exitCode: 0 });

      await service.provisionLogto();

      expect(execa).toHaveBeenCalledWith(
        'bash',
        expect.any(Array),
        expect.objectContaining({
          env: expect.objectContaining({
            CUSTOM_VAR: 'test-value',
            SKIP_CONNECTORS: '0',
          }),
        })
      );

      if (originalEnv) {
        process.env.CUSTOM_VAR = originalEnv;
      } else {
        delete process.env.CUSTOM_VAR;
      }
    });

    it('should handle provision script errors', async () => {
      (execa as any).mockRejectedValue(new Error('Provision failed'));

      await expect(service.provisionLogto()).rejects.toThrow('Provision failed');
    });
  });

  describe('provisionIfNeeded', () => {
    it('should provision when not already provisioned', async () => {
      const mockDocker = {
        exec: vi.fn().mockResolvedValue(''),
        psql: vi.fn().mockResolvedValue(''),
      };

      vi.doMock('/test/engine/tools/dev-cluster/dist/lib/docker-utils.js', () => ({
        DockerUtils: vi.fn().mockImplementation(() => mockDocker),
      }));

      (execa as any).mockResolvedValue({ exitCode: 0 });

      const result = await service.provisionIfNeeded();

      expect(result).toBe(true);
      expect(execa).toHaveBeenCalled();
    });

    it('should skip provisioning when already provisioned', async () => {
      const mockDocker = {
        exec: vi.fn().mockResolvedValue(`
          @openverifiable/connector-test 1.0.0
          @openverifiable/connector-other 1.0.0
        `),
        psql: vi.fn().mockResolvedValue('https://example.com/oidc'),
      };

      vi.doMock('/test/engine/tools/dev-cluster/dist/lib/docker-utils.js', () => ({
        DockerUtils: vi.fn().mockImplementation(() => mockDocker),
      }));

      const result = await service.provisionIfNeeded();

      expect(result).toBe(false);
      expect(execa).not.toHaveBeenCalled();
    });

    it('should force provision when force option is true', async () => {
      const mockDocker = {
        exec: vi.fn().mockResolvedValue(`
          @openverifiable/connector-test 1.0.0
          @openverifiable/connector-other 1.0.0
        `),
        psql: vi.fn().mockResolvedValue('https://example.com/oidc'),
      };

      vi.doMock('/test/engine/tools/dev-cluster/dist/lib/docker-utils.js', () => ({
        DockerUtils: vi.fn().mockImplementation(() => mockDocker),
      }));

      (execa as any).mockResolvedValue({ exitCode: 0 });

      const result = await service.provisionIfNeeded({ force: true });

      expect(result).toBe(true);
      expect(execa).toHaveBeenCalled();
    });

    it('should pass options to provisionLogto', async () => {
      const mockDocker = {
        exec: vi.fn().mockResolvedValue(''),
        psql: vi.fn().mockResolvedValue(''),
      };

      vi.doMock('/test/engine/tools/dev-cluster/dist/lib/docker-utils.js', () => ({
        DockerUtils: vi.fn().mockImplementation(() => mockDocker),
      }));

      (execa as any).mockResolvedValue({ exitCode: 0 });

      await service.provisionIfNeeded({ skipConnectors: true });

      expect(execa).toHaveBeenCalledWith(
        'bash',
        expect.any(Array),
        expect.objectContaining({
          env: expect.objectContaining({
            SKIP_CONNECTORS: '1',
          }),
        })
      );
    });
  });
});


