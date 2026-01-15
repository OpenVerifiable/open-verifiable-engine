import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('execa', () => ({
  execa: vi.fn(),
}));

import { execa } from 'execa';
import { DockerUtils } from '../src/lib/docker-utils.js';

describe('DockerUtils --env-file integration', () => {
  let docker: DockerUtils;
  const mockExeca = vi.mocked(execa);

  beforeEach(() => {
    vi.clearAllMocks();
    docker = new DockerUtils('/path/to/compose');
    mockExeca.mockResolvedValue({
      stdout: '',
      stderr: '',
      exitCode: 0,
    } as any);
  });

  it('should pass --env-file to docker compose up', async () => {
    await docker.composeUp(['logto'], { detach: true });

    expect(mockExeca).toHaveBeenCalledWith(
      'docker',
      expect.arrayContaining([
        'compose',
        '--env-file',
        expect.stringContaining('.env'),
        'up',
        '-d',
        'logto',
      ]),
      expect.any(Object)
    );
  });

  it('should pass --env-file to docker compose down', async () => {
    await docker.composeDown({ volumes: true });

    expect(mockExeca).toHaveBeenCalledWith(
      'docker',
      expect.arrayContaining([
        'compose',
        '--env-file',
        expect.stringContaining('.env'),
        'down',
        '-v',
      ]),
      expect.any(Object)
    );
  });

  it('should resolve env-file path relative to compose directory', async () => {
    const composeDir = '/home/user/apps/OpenVerifiable/open-verifiable-engine/tools/dev-cluster';
    const docker = new DockerUtils(composeDir);

    await docker.composeUp(['logto']);

    const call = mockExeca.mock.calls[0];
    const args = call?.[1] as string[];
    const envFileIndex = args.indexOf('--env-file');
    const envFilePath = args[envFileIndex + 1];

    expect(envFilePath).toMatch(/open-verifiable-engine\/\.env$/);
  });
});


















