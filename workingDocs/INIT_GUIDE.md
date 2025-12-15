# Open Verifiable Engine Initialization Guide

This guide explains what you need to gather before running `ove init` and what the initialization process does automatically.

## Overview

The `ove init` command sets up the entire Open Verifiable Engine stack, including:
- Logto authentication service
- Database and storage
- Environment variable synchronization across services
- Auto-generated credentials and secrets

## Required Information

### Minimum to Get Started

**Logto Admin Credentials** (will be prompted if not provided):
- Admin username (default: `admin`)
- Admin password (minimum 6 characters)

**Optional but Recommended:**
- Ngrok authtoken (for webhooks and public URLs) - Get from: https://dashboard.ngrok.com/get-started/your-authtoken

## Auto-Generated (No User Action Needed)

The following are automatically generated during initialization - you don't need to provide them:

### Logto Configuration
- **LOGTO_APP_ID** - Studio application ID
- **LOGTO_APP_SECRET** - Studio application secret
- **LOGTO_M2M_APP_ID** - Machine-to-Machine application ID
- **LOGTO_M2M_APP_SECRET** - Machine-to-Machine application secret
- **LOGTO_WEBHOOK_SECRET** - Webhook signing secret
- **VITE_LOGTO_APP_ID** - Frontend SPA application ID

### Logto Roles
- **LOGTO_DEFAULT_ROLE_ID** - Portal role ID (for general users)
- **LOGTO_TESTNET_ROLE_ID** - Testnet role ID (for testnet users)
- **LOGTO_MAINNET_ROLE_ID** - Mainnet role ID (for mainnet users)

### Security Secrets
- **COOKIE_SECRET** - Cookie encryption secret (32-byte hex)

All of these are automatically saved to service `.env` files and synchronized across:
- `open-verifiable-engine/.env`
- `../OriginVault/cheqd-studio/.env`
- `apps/put-web/.env.local`

## Optional Configuration

### 1. Ngrok Domains (Paid Feature, for Stable URLs)

If you have ngrok paid domains, you can configure them for stable public URLs:

- **NGROK_DOMAIN** - Backend/API static domain
- **NGROK_STUDIO_DOMAIN** - Cheqd Studio static domain
- **NGROK_LOGTO_DOMAIN** - Logto OIDC static domain
- **NGROK_FRONTEND_DOMAIN** - Frontend static domain
- **NGROK_S3_DOMAIN** - S3/SeaweedFS static domain

**Where to get:** ngrok Dashboard → Domains

**Auto-derived URLs:**
When you provide ngrok domains, the following URLs are automatically derived:
- `OVE_PUBLIC_ENDPOINT` → `https://{NGROK_DOMAIN}`
- `CHEQD_STUDIO_URL` → `https://{NGROK_STUDIO_DOMAIN}`
- `VITE_LOGTO_ENDPOINT` → `https://{NGROK_LOGTO_DOMAIN}`
- `VITE_PUBLIC_URL` → `https://{NGROK_FRONTEND_DOMAIN}`
- `OVE_S3_ENDPOINT` → `https://{NGROK_S3_DOMAIN}`

### 2. Cheqd Identity (Can be Generated During Init)

If you have existing Cheqd credentials, you can provide them:

- **ISSUER_DID** - Your issuer DID (e.g., `did:cheqd:testnet:...`)
- **ISSUER_DID_KEY** - Issuer private key as BIP39 mnemonic (12 or 24 words)
  - *Note: This will be automatically converted to hex format for cheqd-studio*
- **ISSUER_PRIVATE_KEY_HEX** - Issuer private key in hex format (alternative to mnemonic)
- **ISSUER_PUBLIC_KEY_HEX** - Issuer public key in hex format
- **DEFAULT_FEE_PAYER_MNEMONIC** - Cosmos blockchain fee payer mnemonic

**Format Conversion:**
- If you provide `ISSUER_DID_KEY` as a mnemonic, it will be automatically converted to `ISSUER_PRIVATE_KEY_HEX` for cheqd-studio
- The engine uses the mnemonic format, while cheqd-studio uses hex format
- Both services will have the correct format automatically

### 3. Stripe (For Payments)

If you want to enable payment processing:

- **STRIPE_SECRET_KEY** - Stripe API secret key
  - Get from: Stripe Dashboard → Developers → API Keys
- **STRIPE_WEBHOOK_SECRET** - Stripe webhook signing secret
  - Get from: Stripe Dashboard → Developers → Webhooks

**Auto-configured:**
- Price IDs are automatically configured if a secret key is provided

### 4. Email (SendGrid)

For email verification codes:

- **SENDGRID_API_KEY** - SendGrid API key
  - Get from: SendGrid Dashboard → Settings → API Keys
- **SENDGRID_FROM_EMAIL** - Sender email address (default: `noreply@originvault.io`)
- **SENDGRID_FROM_NAME** - Sender name (default: engine name)

### 5. Network Configuration

- **MAINNET_RPC_URL** - Mainnet RPC endpoint
- **TESTNET_RPC_URL** - Testnet RPC endpoint
- **RESOLVER_URL** - DID resolver endpoint
- **DATABASE_URL** - PostgreSQL connection string (auto-configured for Docker)

## What `ove init` Does Automatically

1. **Creates Logto Applications**
   - Studio application (for backend authentication)
   - Machine-to-Machine application (for service-to-service auth)
   - Frontend SPA application
   - Saves all credentials to shared Docker volume

2. **Creates Logto Roles**
   - Portal role (default for general users)
   - Testnet role (for testnet users)
   - Mainnet role (for mainnet users)
   - Saves role IDs to shared Docker volume

3. **Generates Secure Secrets**
   - Webhook signing secret
   - Cookie encryption secret (32-byte hex)

4. **Derives Public URLs**
   - Automatically derives public URLs from ngrok domain configuration
   - Maps domains to service-specific URL variables

5. **Transforms Key Formats**
   - Converts mnemonic keys to hex format for cheqd-studio
   - Ensures both services have the correct format

6. **Syncs Variables Across Services**
   - Reads auto-generated values from Logto volume
   - Queries Logto API for role IDs
   - Synchronizes all variables to service `.env` files
   - Applies format transformations where needed

7. **Creates .env Files**
   - Creates `.env` files from templates if they don't exist
   - Updates existing `.env` files with synchronized values
   - Preserves comments and structure

## After Initialization

All services have synchronized `.env` files:

- `/apps/open-verifiable-engine/.env` - Engine configuration
- `/../OriginVault/cheqd-studio/.env` - Studio configuration
- `/apps/put-web/.env.local` - Frontend configuration

Variables are automatically mapped to service-specific names:
- `ISSUER_DID` → `OVE_ISSUER_DID` (engine) / `ISSUER_DID` (studio)
- `ISSUER_DID_KEY` (mnemonic) → `ISSUER_PRIVATE_KEY_HEX` (hex for studio)
- `DEFAULT_FEE_PAYER_MNEMONIC` → `CHEQD_FEE_PAYER_MNEMONIC` (engine)

## Manual Synchronization

If you need to sync environment variables after initialization:

```bash
ove sync-env
```

Options:
- `--dry-run` - Show what would change without modifying files
- `--verbose` - Show detailed output including transformations
- `--no-read-logto` - Skip reading from Logto volume
- `--no-derive-urls` - Skip deriving ngrok URLs

## Troubleshooting

### Logto Variables Not Found

If Logto variables are missing:
1. Check that `init-logto.sh` completed successfully
2. Verify Docker volume exists: `docker volume ls | grep logto_config`
3. Check volume contents: `docker run --rm -v dev-cluster_logto_config:/shared alpine cat /shared/.env.logto`

### Role IDs Not Found

If role IDs are missing:
1. Verify Logto is running: `ove status`
2. Check Logto admin credentials are correct
3. Manually create roles in Logto admin console if needed

### Ngrok URLs Not Derived

If URLs aren't being derived:
1. Verify ngrok domains are set in environment or config
2. Check domain format (should not include `https://`)
3. Run `ove sync-env --derive-urls` to re-derive URLs

### Format Conversion Errors

If mnemonic-to-hex conversion fails:
1. Verify mnemonic is valid BIP39 (12 or 24 words)
2. Check mnemonic uses English wordlist
3. Ensure no extra whitespace or special characters

## Next Steps

After initialization:
1. Start services: `ove start`
2. Check status: `ove status`
3. View configuration: `ove config`
4. Access admin console: http://localhost:3002

