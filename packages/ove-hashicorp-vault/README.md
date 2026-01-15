# @ove/hashicorp-vault

HashiCorp Vault Configuration Manager for Open Verifiable Engine.

**Note**: This package manages HashiCorp Vault (infrastructure secrets management), NOT product vaults. See ADR-087 for boundary clarification.

Provides a unified interface for loading configuration from HashiCorp Vault with automatic fallback to environment variables for development.

## Features

- 🔐 **Secure Configuration**: Load secrets from HashiCorp Vault
- 🔄 **Automatic Fallback**: Falls back to `.env` files in development
- 📦 **Caching**: Caches configuration values for performance
- 🎯 **Type-Safe**: TypeScript support with defined configuration keys
- 🚀 **Production Ready**: Secure by default in production mode

## Installation

```bash
pnpm add @ove/hashicorp-vault
```

## Usage

### Basic Usage

```typescript
import { initializeVaultConfig, getVaultConfigManager } from '@ove/hashicorp-vault';

// Initialize at application startup
const manager = await initializeVaultConfig({
  vaultAddr: process.env.VAULT_ADDR || 'http://localhost:8200',
  vaultToken: process.env.VAULT_TOKEN,
});

// Get configuration value
const dbUrl = await manager.get('OVE_DB_URL', 'postgres://localhost:5432/db');

// Get secret (marked as secret for logging)
const apiKey = await manager.get('CHEQD_STUDIO_API_KEY', '', true);
```

### Singleton Pattern

```typescript
import { getVaultConfigManager } from '@ove/hashicorp-vault';

// Get or create singleton instance
const manager = getVaultConfigManager();
await manager.initialize();

// Use throughout your application
const value = await manager.get('CONFIG_KEY');
```

### Configuration Options

```typescript
interface VaultConfigOptions {
  vaultAddr?: string;           // Vault server address
  vaultToken?: string;          // Vault authentication token
  kvMount?: string;              // KV mount path (default: 'kv')
  configPath?: string;          // Config path prefix (default: 'ove/config')
  enableEnvFallback?: boolean;  // Enable .env fallback (auto-detected)
  envPath?: string;             // Custom .env file path
}
```

## Vault Storage Layout

Configuration is stored in Vault's KV v2 engine:

- **Secrets**: `kv/data/ove/config/{KEY}`
- **Public Config**: `kv/data/ove/config/public/{KEY}`

### Storing Configuration

```bash
# Store a secret
vault kv put kv/ove/config/NGROK_AUTHTOKEN value="your-token"

# Store public configuration
vault kv put kv/ove/config/public/OVE_PUBLIC_ENDPOINT value="https://api.example.com"
```

## Development vs Production

### Development Mode

- Falls back to `.env` files if Vault is unavailable
- Logs warnings when using fallback
- Continues operating even if Vault is down

### Production Mode

- Requires Vault to be available
- No `.env` fallback (security)
- Fails fast if Vault is unavailable

Set `NODE_ENV=production` to enable production mode.

## API Reference

### `VaultConfigManager`

#### Methods

- `initialize(): Promise<boolean>` - Initialize Vault connection
- `get(key: string, defaultValue?: string, secret?: boolean): Promise<string | undefined>` - Get config value
- `getMany(keys: string[], defaults?: Record<string, string>): Promise<Record<string, string | undefined>>` - Get multiple values
- `set(key: string, value: string, secret?: boolean): Promise<void>` - Set config value in Vault
- `isVaultAvailable(): boolean` - Check if Vault is available
- `getSource(key: string): 'vault' | 'env' | 'default' | undefined` - Get source of cached value

### Helper Functions

- `initializeVaultConfig(options?: VaultConfigOptions): Promise<VaultConfigManager>` - Initialize and return manager
- `getVaultConfigManager(options?: VaultConfigOptions): VaultConfigManager` - Get or create singleton

## Examples

### Loading Multiple Values

```typescript
const config = await manager.getMany(
  ['OVE_DB_URL', 'OVE_S3_ENDPOINT', 'OVE_S3_BUCKET'],
  {
    OVE_S3_BUCKET: 'default-bucket'
  }
);
```

### Checking Configuration Source

```typescript
const value = await manager.get('SOME_KEY');
const source = manager.getSource('SOME_KEY');
console.log(`Loaded from: ${source}`); // 'vault', 'env', or 'default'
```

### Setting Configuration

```typescript
// Store a new configuration value in Vault
await manager.set('NEW_CONFIG_KEY', 'value', false);
```

## Error Handling

```typescript
try {
  const manager = await initializeVaultConfig();
  if (!manager.isVaultAvailable()) {
    console.warn('Vault unavailable, using .env fallback');
  }
} catch (error) {
  console.error('Failed to initialize Vault config:', error);
  // Application can continue with .env fallback in dev mode
}
```

## See Also

- [Vault Configuration Migration Guide](../../VAULT_CONFIG_MIGRATION.md)
- [HashiCorp Vault Documentation](https://www.vaultproject.io/docs)







