# Vault Configuration Migration Guide

## Overview

This project has migrated from `.env` files to **HashiCorp Vault** for secure configuration management. All secrets and configuration values are now stored in Vault's KV store, with automatic fallback to environment variables for development.

## Why Vault Instead of .env Files?

### Security Benefits
- **Centralized Secrets Management**: All secrets in one secure location
- **Access Control**: Fine-grained policies for who can read/write secrets
- **Audit Logging**: Every secret access is logged
- **Secret Rotation**: Easy to rotate secrets without code changes
- **Encryption at Rest**: Vault encrypts all stored secrets
- **No Secrets in Code/Repos**: No risk of committing secrets to git

### Operational Benefits
- **Dynamic Configuration**: Update config without restarting services
- **Environment Separation**: Different secrets per environment (dev/staging/prod)
- **Integration**: Works with Kubernetes, Consul, and other orchestration tools
- **Backup & Recovery**: Centralized backup of all configuration

## Architecture

### Vault Storage Layout

```
kv/
├── ove/
│   ├── config/              # Secrets (passwords, keys, tokens)
│   │   ├── NGROK_AUTHTOKEN
│   │   ├── ENCRYPTION_KEY
│   │   ├── OVE_S3_SECRET_KEY
│   │   └── ...
│   └── config/
│       └── public/          # Non-secret configuration
│           ├── OVE_PUBLIC_ENDPOINT
│           ├── OVE_S3_ENDPOINT
│           └── ...
└── ove/keys/                # Cryptographic keys (managed separately)
    └── ove-metadata-encryption
```

### Configuration Loading Priority

1. **Vault KV Store** (production)
2. **Environment Variables** (development fallback)
3. **Default Values** (hardcoded in code)

## Setup

### 1. Start Vault (Development)

The dev cluster includes Vault. Start it with:

```bash
cd tools/dev-cluster
docker-compose up vault vault-init
```

Vault will be available at `http://localhost:8200` with token `dev-root-token`.

### 2. Initialize Vault

The `init-vault.sh` script automatically:
- Enables Transit and KV engines
- Creates signing keys
- Migrates `.env` file values to Vault

```bash
# The script runs automatically when vault-init container starts
# Or run manually:
docker-compose exec vault-init /init-vault.sh
```

### 3. Store Configuration in Vault

#### Using Vault CLI

```bash
# Set Vault address and token
export VAULT_ADDR=http://localhost:8200
export VAULT_TOKEN=dev-root-token

# Store a secret
vault kv put kv/ove/config/NGROK_AUTHTOKEN value="your-token-here"

# Store public config
vault kv put kv/ove/config/public/OVE_PUBLIC_ENDPOINT value="https://api.example.com"

# Read a value
vault kv get kv/ove/config/NGROK_AUTHTOKEN
```

#### Using the Vault UI

1. Open `http://localhost:8200/ui`
2. Login with token: `dev-root-token`
3. Navigate to `kv` → `ove` → `config`
4. Create/edit secrets

### 4. Configure Application

Set Vault connection in environment (or use defaults):

```bash
export VAULT_ADDR=http://localhost:8200
export VAULT_TOKEN=dev-root-token
```

The application will automatically:
- Connect to Vault on startup
- Load all configuration from Vault
- Fall back to `.env` if Vault is unavailable (development only)

## Migration from .env

### Automatic Migration

The `init-vault.sh` script automatically reads your `.env` file and stores values in Vault:

```bash
# Your .env file is automatically detected and migrated
# Secrets go to: kv/ove/config/{KEY}
# Public config goes to: kv/ove/config/public/{KEY}
```

### Manual Migration

If you need to manually migrate specific values:

```bash
# Read from .env and write to Vault
source .env
vault kv put kv/ove/config/ENCRYPTION_KEY value="$ENCRYPTION_KEY"
vault kv put kv/ove/config/public/OVE_PUBLIC_ENDPOINT value="$OVE_PUBLIC_ENDPOINT"
```

## Usage in Code

### Basic Usage

```typescript
import { getConfig, ConfigKeys } from './config.js';

// Get a configuration value
const dbUrl = await getConfig(ConfigKeys.OVE_DB_URL, 'postgres://localhost:5432/db');

// Get a secret (marked as secret for logging)
const apiKey = await getConfig(ConfigKeys.CHEQD_STUDIO_API_KEY, '', true);
```

### Configuration Keys

All configuration keys are defined in `ConfigKeys`:

```typescript
import { ConfigKeys } from './config.js';

await getConfig(ConfigKeys.OVE_DB_URL);
await getConfig(ConfigKeys.ENCRYPTION_KEY, '', true); // secret
```

## Production Setup

### 1. Secure Vault Deployment

**⚠️ Development token is NOT for production!**

For production:

1. **Use Vault in Production Mode**:
   ```bash
   vault server -config=/etc/vault.d/vault.hcl
   ```

2. **Enable TLS/HTTPS**:
   ```hcl
   listener "tcp" {
     address = "0.0.0.0:8200"
     tls_cert_file = "/etc/vault.d/cert.pem"
     tls_key_file = "/etc/vault.d/key.pem"
   }
   ```

3. **Use Proper Authentication**:
   - AppRole (recommended for applications)
   - Kubernetes Service Account
   - AWS IAM
   - Azure AD

4. **Set Up Policies**:
   ```hcl
   path "kv/data/ove/config/*" {
     capabilities = ["read"]
   }
   ```

### 2. Application Configuration

Set production Vault connection:

```bash
export VAULT_ADDR=https://vault.example.com
export VAULT_TOKEN=<app-role-token>  # Or use AppRole auth
export NODE_ENV=production
```

The application will:
- ✅ Only use Vault (no .env fallback in production)
- ✅ Fail fast if Vault is unavailable
- ✅ Use secure token authentication

## Troubleshooting

### Vault Connection Issues

```bash
# Check Vault status
vault status

# Test connection
curl http://localhost:8200/v1/sys/health

# Check token
vault token lookup
```

### Configuration Not Found

1. **Check Vault path**:
   ```bash
   vault kv list kv/ove/config/
   ```

2. **Verify value exists**:
   ```bash
   vault kv get kv/ove/config/OVE_DB_URL
   ```

3. **Check application logs** for fallback messages

### Development Fallback

If Vault is unavailable in development, the app will:
- Log a warning
- Fall back to `.env` file
- Continue operating normally

## Best Practices

1. **Never Commit Secrets**: Use Vault for all secrets
2. **Use Separate Environments**: Different Vault instances/paths for dev/staging/prod
3. **Rotate Secrets Regularly**: Use Vault's secret rotation features
4. **Monitor Access**: Review Vault audit logs
5. **Use Policies**: Restrict access with Vault policies
6. **Backup Vault**: Regular backups of Vault data

## Migration Checklist

- [x] Vault service running in dev cluster
- [x] Vault initialization script created
- [x] Configuration manager package created
- [x] server-cloud updated to use Vault config
- [ ] ove-cli updated to use Vault config
- [ ] Production Vault deployment configured
- [ ] Secrets migrated to production Vault
- [ ] Monitoring and alerting configured

## Related Documentation

- [HashiCorp Vault Documentation](https://www.vaultproject.io/docs)
- [Vault KV Secrets Engine](https://www.vaultproject.io/docs/secrets/kv)
- [Vault Policies](https://www.vaultproject.io/docs/concepts/policies)
- [ADR 022: Key Management Architecture](./governance/adrs/022-key-management-architecture.md)







