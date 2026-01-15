import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

export function createTempEnvFile(vars: Record<string, string | undefined>): {
  path: string;
  cleanup: () => void;
} {
  const dir = mkdtempSync(join(tmpdir(), 'ove-dev-cluster-env-'));
  const path = join(dir, '.env');

  const lines: string[] = [];
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) continue;
    // Keep simple KEY=VALUE lines; values used here are domains/urls without spaces.
    lines.push(`${k}=${v}`);
  }
  // Ensure trailing newline so docker compose reads final line reliably
  writeFileSync(path, lines.join('\n') + '\n', 'utf-8');

  return {
    path,
    cleanup: () => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}


















