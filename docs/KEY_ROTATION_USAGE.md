# Key Rotation - Quick Start Guide

Automated key rotation using TypeScript (no bash scripts needed).

## Prerequisites

```bash
# Required environment variables
export SSL_COM_API_KEY=your-ssl-api-key

# For Vault rotation (recommended)
export VAULT_TOKEN=your-vault-token
export VAULT_ADDR=http://localhost:8200

# For file-based rotation
export C2PA_KEY_PASSWORD=your-password
```

## Check if Rotation is Needed

### Local PEM file (development)

Uses `C2PA_CERT_PATH` or defaults to `examples/certificate.pem`.

```bash
pnpm run ove rotate-keys -- --check
```

### Vault (production)

Checks the PEM at `C2PA_CERTIFICATE_{VAULT_KEY_ID}` (same Vault names as the engine signer and conformance provisioning).

```bash
export VAULT_TOKEN=...
export VAULT_KEY_ID=c2pa-cert-v1
pnpm run ove rotate-keys -- --check --vault-cert
```

Optional: `--days-before 45` (lead time in days, default 30), `--current-key-id` to override `VAULT_KEY_ID`.

### Certificate enrollment API (rotation vs conformance)

By default, rotation requests a new cert via the **C2PA test signer** (`https://api.c2patool.io/v1/certificate-requests`), matching `packages/ove-cli` conformance provisioning. To use the legacy **api.ssl.com** code-signing endpoint instead:

```bash
export C2PA_CERT_REQUEST_API=ssl_com
```

Optional overrides: `C2PA_C2PATOOL_API_ENDPOINT`, `C2PA_CERTIFICATE_PROFILE_ID`, `C2PA_CONFORMING_PRODUCT_ID`.

### Scheduled job (external)

The engine does not renew signing certs in-process. Use a cron job, Kubernetes `CronJob`, or CI that can reach Vault and SSL.com:

```bash
# Check only (exit 2 if rotation is required)
pnpm exec tsx scripts/c2pa-scheduled-rotation.ts

# Check and rotate when needed (non-interactive)
pnpm exec tsx scripts/c2pa-scheduled-rotation.ts --apply --yes
```

After a successful rotation, set `VAULT_KEY_ID` to the printed `newKeyId` and restart the API. See `.github/workflows/c2pa-cert-rotation-scheduled.yml.example` for a GitHub Actions template.

**Output (file check):**
```
📅 Certificate Status
═══════════════════════════════════════
Days remaining: 285
Rotation needed: NO
Reason: Certificate valid for 285 more days

✅ Certificate is valid
   Next rotation recommended: 255 days
```

## Rotate Keys - Zero Downtime (Vault)

```bash
# Set environment variables
export SSL_COM_API_KEY=your-api-key
export VAULT_TOKEN=your-vault-token

# Run rotation
npm run ove rotate-keys -- --vault

# Or with custom names
npm run ove rotate-keys -- --vault \
  --cn "Open Verifiable Engine" \
  --org "Open Verifiable" \
  --country "US"
```

**What happens:**
1. ✅ Backs up current key in Vault
2. ✅ Generates new EC P-256 key pair
3. ✅ Creates CSR
4. ✅ Requests certificate from SSL.com
5. ✅ Stores new key in Vault with new ID
6. ✅ Logs rotation event

**Downtime:** 0 seconds

**Then update and restart:**
```bash
# Update .env
echo "VAULT_KEY_ID=c2pa-cert-v2" >> .env

# Rolling restart (zero downtime)
docker compose up -d --no-deps --force-recreate c2pa-server
```

## Rotate Keys - File-Based (Brief Downtime)

```bash
# Set environment variables
export SSL_COM_API_KEY=your-api-key
export C2PA_KEY_PASSWORD=your-password

# Run rotation
npm run ove rotate-keys -- --file
```

**What happens:**
1. ✅ Backs up current files to `archive/`
2. ✅ Generates new key pair
3. ✅ Requests certificate from SSL.com
4. ✅ Encrypts new private key
5. ✅ Saves to `examples/` directory

**Downtime:** ~30 seconds

**Then rebuild and deploy:**
```bash
# Rebuild Docker image
docker build -t ${DOCKER_IMAGE:-originvault/open-verifiable-engine:latest} .

# Push to Docker Hub
docker push ${DOCKER_IMAGE:-originvault/open-verifiable-engine:latest}

# Deploy
docker compose pull
docker compose up -d
```

## Emergency Rotation (Key Compromise)

```bash
# For immediate rotation after key compromise
npm run ove rotate-keys -- --emergency

# With Vault (zero downtime)
npm run ove rotate-keys -- --emergency --vault
```

**Creates emergency key ID:** `c2pa-cert-emergency-[timestamp]`

**⚠️ Important:** After emergency rotation, revoke the old certificate through SSL.com!

## Scheduled Annual Rotation

Add to crontab for annual rotation:

```bash
# Crontab entry (runs Jan 1st at 2am)
0 2 1 1 * cd /opt/open-verifiable-engine && npm run ove rotate-keys -- --vault --yes
```

## Programmatic Usage

You can also use key rotation in your own TypeScript code:

```typescript
import { rotateKeys, checkRotationNeeded } from '@ove/c2pa/security';
import { VaultConfigManager } from '@ove/hashicorp-vault';

// Check if rotation needed
const status = await checkRotationNeeded('examples/certificate.pem');
if (status.needed) {
  console.log(`Rotation needed: ${status.reason}`);
  
  // Perform rotation
  const vault = new VaultConfigManager({
    vaultAddr: process.env.VAULT_ADDR!,
    vaultToken: process.env.VAULT_TOKEN!
  });
  await vault.initialize();
  
  const result = await rotateKeys({
    currentKeyId: 'c2pa-cert-v1',
    newKeyId: 'c2pa-cert-v2',
    vaultManager: vault,
    sslComApiKey: process.env.SSL_COM_API_KEY!,
    distinguishedName: {
      cn: 'Open Verifiable Engine',
      o: 'Open Verifiable',
      c: 'US'
    },
    backupPath: `archive/${Date.now()}`
  });
  
  if (result.success) {
    console.log('✅ Rotation complete');
    console.log(`New key: ${result.newKeyId}`);
  }
}
```

## API Integration

You can also trigger rotation via API endpoint:

```typescript
// In server.ts or admin routes
import { rotateKeys } from './packages/ove-c2pa/src/security/key-rotation.js';

fastify.post('/admin/rotate-keys', async (request, reply) => {
  // Verify admin authentication first!
  
  const result = await rotateKeys({
    vaultManager: vaultInstance,
    sslComApiKey: process.env.SSL_COM_API_KEY!,
    distinguishedName: {
      cn: 'Open Verifiable Engine',
      o: 'Open Verifiable',
      c: 'US'
    }
  });
  
  return result;
});
```

## Rotation Schedule

| Event | Command | Downtime |
|-------|---------|----------|
| **30 days before expiry** | `ove rotate-keys --vault` | 0 sec |
| **Annual scheduled** | `ove rotate-keys --vault --yes` | 0 sec |
| **Key compromise** | `ove rotate-keys --emergency` | 0 sec (Vault) / 30 sec (file) |
| **Before audit** | `ove rotate-keys --vault` | 0 sec |

## Features

✅ **TypeScript-based** - No bash scripts needed  
✅ **Zero-downtime** - With Vault method  
✅ **Automated** - SSL.com integration  
✅ **Secure** - Keys encrypted immediately  
✅ **Audited** - All rotations logged  
✅ **Rollback** - Old keys kept for 30 days  
✅ **C2PA Compliant** - Meets O.2 requirement  

## Troubleshooting

### "SSL.com API failed"

Check your API key:
```bash
# Test API key
curl -H "Authorization: Bearer $SSL_COM_API_KEY" \
  https://api.ssl.com/v1/certificates
```

### "Vault connection failed"

Check Vault is accessible:
```bash
export VAULT_ADDR=http://localhost:8200
export VAULT_TOKEN=your-token
vault kv list secret/
```

### "OpenSSL command not found"

Install OpenSSL:
```bash
apt-get install openssl
```

## Migration from Bash Script

The bash script (`rotate-keys.sh`) is still available but the TypeScript version is recommended:

**Old way:**
```bash
./rotate-keys.sh vault
```

**New way:**
```bash
npm run ove rotate-keys -- --vault
```

**Benefits of TypeScript version:**
- ✅ Cross-platform (works on Windows)
- ✅ Better error handling
- ✅ Typed and tested
- ✅ Integrated with engine
- ✅ Can be imported as library

## Next Steps

1. **Test rotation in staging**
2. **Schedule annual rotation**
3. **Document rotation procedure** (done - this file!)
4. **Set up monitoring** for certificate expiry

---

**This automated key rotation system meets C2PA Level 1 conformance requirement O.2!** 🎉


