import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

export interface ApiClient {
  clientId: string;
  scopes: string[];
  rateLimitPerMinute: number;
}

interface StoredClient {
  clientId: string;
  keyHashSha256: string;
  scopes: string[];
  rateLimitPerMinute: number;
}

interface KeyStoreFile {
  clients: StoredClient[];
}

let cached: Map<string, ApiClient> | null = null;
/** Snapshot from Vault at last hydrate — merged back on file reload */
let vaultMerged: KeyStoreFile | null = null;

function mergeKeyStoreFileIntoMap(
  map: Map<string, ApiClient>,
  data: KeyStoreFile,
): void {
  for (const c of data.clients ?? []) {
    const hash = c.keyHashSha256.toLowerCase();
    map.set(hash, {
      clientId: c.clientId,
      scopes: c.scopes ?? ['sign', 'validate'],
      rateLimitPerMinute: c.rateLimitPerMinute ?? 120,
    });
  }
}

async function fetchVaultKeyStore(): Promise<KeyStoreFile | null> {
  const addr = process.env.VAULT_ADDR?.replace(/\/$/, '');
  const token = process.env.VAULT_TOKEN;
  const vaultPath = process.env.OVE_API_KEYS_VAULT_KV_PATH;
  const mount = process.env.OVE_API_KEYS_VAULT_MOUNT ?? 'kv';
  if (!addr || !token || !vaultPath) {
    return null;
  }
  const url = `${addr}/v1/${mount}/data/${vaultPath}`;
  try {
    const r = await fetch(url, { headers: { 'X-Vault-Token': token } });
    if (!r.ok) {
      return null;
    }
    const j = (await r.json()) as { data?: { data?: Record<string, unknown> } };
    const d = j.data?.data;
    if (!d) {
      return null;
    }
    if (typeof d.payload === 'string') {
      return JSON.parse(d.payload) as KeyStoreFile;
    }
    if (Array.isArray(d.clients)) {
      return { clients: d.clients as StoredClient[] };
    }
  } catch {
    return null;
  }
  return null;
}

/** Load file + optional Vault KV API keys (same shape as OVE_API_KEYS_FILE). Call once at engine startup. */
export async function hydrateApiKeyStore(): Promise<void> {
  const map = loadFromFile();
  vaultMerged = await fetchVaultKeyStore();
  if (vaultMerged?.clients?.length) {
    mergeKeyStoreFileIntoMap(map, vaultMerged);
  }
  cached = map;
}

function loadFromFile(): Map<string, ApiClient> {
  const map = new Map<string, ApiClient>();
  const file = process.env.OVE_API_KEYS_FILE;
  if (!file || !existsSync(file)) {
    return map;
  }
  try {
    const raw = readFileSync(file, 'utf8');
    const data = JSON.parse(raw) as KeyStoreFile;
    for (const c of data.clients ?? []) {
      const hash = c.keyHashSha256.toLowerCase();
      map.set(hash, {
        clientId: c.clientId,
        scopes: c.scopes ?? ['sign', 'validate'],
        rateLimitPerMinute: c.rateLimitPerMinute ?? 120,
      });
    }
  } catch {
    // ignore parse errors — auth middleware will reject
  }
  return map;
}

export function getApiKeyMap(): Map<string, ApiClient> {
  if (!cached) {
    cached = loadFromFile();
  }
  return cached;
}

export function reloadApiKeyMap(): void {
  const map = loadFromFile();
  if (vaultMerged?.clients?.length) {
    mergeKeyStoreFileIntoMap(map, vaultMerged);
  }
  cached = map;
}

export function hashApiKey(plaintext: string): string {
  return createHash('sha256').update(plaintext, 'utf8').digest('hex');
}

export function generateApiKey(prefix: 'ove_live_sk' | 'ove_test_sk' = 'ove_test_sk'): string {
  const rnd = randomBytes(24).toString('hex');
  return `${prefix}_${rnd}`;
}

export function appendClientToKeyFile(
  filePath: string,
  client: StoredClient,
): void {
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  let data: KeyStoreFile = { clients: [] };
  if (existsSync(filePath)) {
    try {
      data = JSON.parse(readFileSync(filePath, 'utf8')) as KeyStoreFile;
    } catch {
      data = { clients: [] };
    }
  }
  data.clients = data.clients.filter((c) => c.clientId !== client.clientId);
  data.clients.push(client);
  writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  reloadApiKeyMap();
}

export function removeClientFromKeyFile(filePath: string, clientId: string): boolean {
  if (!existsSync(filePath)) {
    return false;
  }
  let data: KeyStoreFile;
  try {
    data = JSON.parse(readFileSync(filePath, 'utf8')) as KeyStoreFile;
  } catch {
    return false;
  }
  const before = data.clients?.length ?? 0;
  data.clients = (data.clients ?? []).filter((c) => c.clientId !== clientId);
  if (data.clients.length === before) {
    return false;
  }
  writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  reloadApiKeyMap();
  return true;
}

export function resolveClientFromApiKey(apiKey: string): ApiClient | null {
  const hash = hashApiKey(apiKey);
  return getApiKeyMap().get(hash) ?? null;
}

export function clientHasScope(client: ApiClient, scope: string): boolean {
  return client.scopes.includes(scope);
}
