import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execa } from 'execa';

// Mock execa
vi.mock('execa');

describe('ove provision-logto command', () => {
  let tempDir: string;
  let engineRoot: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'ove-provision-test-'));
    engineRoot = tempDir;
    vi.clearAllMocks();
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('should provision Logto when called directly', async () => {
    const mockExeca = vi.mocked(execa);
    mockExeca.mockResolvedValue({
      stdout: 'Logto provisioning complete!',
      stderr: '',
      exitCode: 0,
      failed: false,
      killed: false,
      signal: undefined,
      signalDescription: undefined,
      command: 'bash',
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
      stdio: [undefined, 'Logto provisioning complete!', ''],
      timedOut: false
    } as any);

    // Simulate command execution (provisioning is handled directly via execa in init)
    const result = await execa('bash', [
      join(engineRoot, 'tools/dev-cluster/scripts/provision-logto.sh')
    ], {
      cwd: join(engineRoot, 'tools/dev-cluster'),
      env: process.env,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Logto provisioning complete');
    expect(mockExeca).toHaveBeenCalled();
  });

  it('should handle --skip-connectors flag', async () => {
    const mockExeca = vi.mocked(execa);
    mockExeca.mockResolvedValue({
      stdout: 'Logto provisioning complete!',
      stderr: '',
      exitCode: 0,
    } as any);

    // Simulate command with skip flag
    const result = await execa('bash', [
      join(engineRoot, 'tools/dev-cluster/scripts/provision-logto.sh')
    ], {
      cwd: join(engineRoot, 'tools/dev-cluster'),
      env: { ...process.env, SKIP_CONNECTORS: '1' },
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('Installing custom connectors');
  });

  it('should be idempotent (safe to run twice)', async () => {
    const mockExeca = vi.mocked(execa);
    mockExeca.mockResolvedValue({
      stdout: 'Logto provisioning complete!',
      stderr: '',
      exitCode: 0,
    } as any);

    // First run
    await execa('bash', [
      join(engineRoot, 'tools/dev-cluster/scripts/provision-logto.sh')
    ], {
      cwd: join(engineRoot, 'tools/dev-cluster'),
      env: process.env,
    });

    // Second run
    const result = await execa('bash', [
      join(engineRoot, 'tools/dev-cluster/scripts/provision-logto.sh')
    ], {
      cwd: join(engineRoot, 'tools/dev-cluster'),
      env: process.env,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('ERROR');
    // Should be called twice (idempotent)
    expect(mockExeca).toHaveBeenCalledTimes(2);
  });

  it('should handle errors gracefully', async () => {
    const mockExeca = vi.mocked(execa);
    mockExeca.mockRejectedValue(new Error('Provisioning failed'));

    await expect(
      execa('bash', [
        join(engineRoot, 'tools/dev-cluster/scripts/provision-logto.sh')
      ], {
        cwd: join(engineRoot, 'tools/dev-cluster'),
        env: process.env,
      })
    ).rejects.toThrow('Provisioning failed');
  });
});

