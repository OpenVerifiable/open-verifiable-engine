import { randomBytes } from 'node:crypto';

const DEFAULT_TTL_MS = 30 * 60 * 1000;

interface Entry {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  expiresAt: number;
}

const store = new Map<string, Entry>();

function sweep(): void {
  const now = Date.now();
  for (const [k, v] of store) {
    if (v.expiresAt <= now) {
      store.delete(k);
    }
  }
}

export function registerSignedAsset(
  buffer: Buffer,
  mimeType: string,
  filename: string,
  ttlMs: number = DEFAULT_TTL_MS,
): { token: string; expiresAt: number } {
  sweep();
  const token = randomBytes(24).toString('hex');
  const expiresAt = Date.now() + ttlMs;
  store.set(token, { buffer, mimeType, filename, expiresAt });
  setTimeout(() => {
    store.delete(token);
  }, ttlMs).unref?.();
  return { token, expiresAt };
}

export function takeSignedAsset(token: string): Entry | null {
  sweep();
  const e = store.get(token);
  if (!e || e.expiresAt <= Date.now()) {
    store.delete(token);
    return null;
  }
  store.delete(token);
  return e;
}
