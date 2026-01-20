import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { runDoctor } from '../commands/doctor.js';

describe('ove doctor', () => {
  let root: string;

  beforeEach(() => {
    root = join(tmpdir(), `ove-cli-doctor-${Date.now()}`);
    mkdirSync(root, { recursive: true });
    mkdirSync(join(root, 'apps', 'put-web'), { recursive: true });

    // Silence output for tests
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (existsSync(root)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('should report missing env files', async () => {
    const result = await runDoctor(root);
    expect(result.ok).toBe(false);
    expect(result.issues.join('\n')).toMatch(/Missing engine \.env/);
    expect(result.issues.join('\n')).toMatch(/Missing put-web \.env\.local/);
  });

  it('should report VITE_LOGTO_APP_ID mismatch between engine and put-web', async () => {
    writeFileSync(join(root, '.env'), 'VITE_LOGTO_APP_ID="engine_app"\n');
    writeFileSync(join(root, 'apps', 'put-web', '.env.local'), 'VITE_LOGTO_APP_ID="put_web_app"\n');

    const result = await runDoctor(root);
    expect(result.ok).toBe(false);
    expect(result.issues.join('\n')).toMatch(/VITE_LOGTO_APP_ID mismatch/);
  });

  it('should be ok when app ids match and files exist', async () => {
    writeFileSync(join(root, '.env'), 'VITE_LOGTO_APP_ID="same"\n');
    writeFileSync(join(root, 'apps', 'put-web', '.env.local'), 'VITE_LOGTO_APP_ID="same"\n');

    const result = await runDoctor(root);
    expect(result.ok).toBe(true);
    expect(result.issues.length).toBe(0);
  });
});




















