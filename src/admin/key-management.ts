/**
 * API key management — file-backed store (development/staging).
 * Production may use Vault KV; hashes are always SHA-256 of the secret key string.
 */

export {
  appendClientToKeyFile,
  generateApiKey,
  hashApiKey,
  reloadApiKeyMap,
  type ApiClient,
} from '../lib/api-key-store.js';
