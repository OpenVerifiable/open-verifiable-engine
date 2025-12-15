# Open Verifiable Engine - Initialization Requirements

This document lists all keys, credentials, and configuration values you may need to gather before running `ove init`.

## 🏃 Quick Start: Local Development Without Caddy

If you're running locally and **don't have Caddy domains set up yet**:

1. **Cheqd Studio URL**: Use `http://localhost:3003` directly (no Caddy needed)
   ```bash
   CHEQD_STUDIO_URL=http://localhost:3003
   ```

2. **For Stripe Webhooks**: You need a public URL. The `ove init` command will:
   - Detect if you're using Caddy or direct port access
   - Guide you through ngrok setup if you provide `STRIPE_SECRET_KEY`
   - Automatically create webhook endpoints in Stripe
   - Save the webhook secret to your `.env` file

3. **Webhook Auto-Configuration**: When you provide `STRIPE_SECRET_KEY` during init:
   - **Without Caddy**: Uses ngrok to expose `http://localhost:3003` → `https://xxx.ngrok-free.dev/admin/webhook`
   - **With Caddy**: Uses ngrok to expose Caddy (port 80) → `https://xxx.ngrok-free.dev/studio/admin/webhook`
   - Creates webhook with events: `customer.subscription.created`, `customer.subscription.deleted`, `customer.subscription.paused`
   - Retrieves and saves `STRIPE_WEBHOOK_SECRET` automatically

**After Caddy is set up**, you can switch to using Caddy domains:
```bash
CHEQD_STUDIO_URL=http://studio.localhost
# And expose Caddy via ngrok: ngrok http 80
```

## 🔴 Required Keys (Prompted During Init)

These are **required** and will be prompted during `ove init`:

| Key | Description | Example | Notes |
|-----|-------------|---------|-------|
| `LOGTO_ADMIN_USERNAME` | Admin username for Logto | `admin` | Non-empty string |
| `LOGTO_ADMIN_PASSWORD` | Admin password for Logto | `admin123` | Minimum 6 characters |

## 🟡 Optional Keys (Can Be Set via Environment Variables)

These are **optional** but can be provided via environment variables before running `ove init`:

### Payment & Email Services

| Key | Description | Example | When Needed |
|-----|-------------|---------|-------------|
| `STRIPE_SECRET_KEY` | Stripe API secret key | `sk_test_...` | If using Stripe for payments |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook secret | `whsec_...` | Auto-configured by init if `STRIPE_SECRET_KEY` provided |
| `SENDGRID_API_KEY` | SendGrid API key for emails | _(varies)_ | If using SendGrid for email |

**Stripe Webhook Auto-Configuration:** The `ove init` command automatically configures Stripe webhooks if you provide `STRIPE_SECRET_KEY`. It will:
1. Detect your Studio URL (`http://localhost:3003` if no Caddy, or `http://studio.localhost` if Caddy is configured)
2. Check if ngrok is running or guide you to start it
3. Create webhook endpoint: `{Studio_URL}/admin/webhook`
4. Configure events: `customer.subscription.created`, `customer.subscription.deleted`, `customer.subscription.paused`
5. Retrieve and save the webhook secret to `STRIPE_WEBHOOK_SECRET` in your `.env` file

**Note:** For local development, you'll need ngrok to expose your Studio URL publicly. The init command will guide you through this.

### Public Endpoint Configuration

| Key | Description | Example | When Needed |
|-----|-------------|---------|-------------|
| `NGROK_AUTHTOKEN` | Ngrok authentication token | `2abc123...` | If using ngrok for public endpoint |
| `NGROK_DOMAIN` | Ngrok domain (paid plans) | `my-domain.ngrok.io` | If using custom ngrok domain |
| `OVE_PUBLIC_ENDPOINT` | Public URL of your engine | `https://my-domain.ngrok.io` | Auto-set if using ngrok domain |

### Caddy Domain Configuration (Local Development)

For local development with Caddy reverse proxy, you can configure custom domains for each service:

| Key | Default | Description | Service |
|-----|---------|-------------|---------|
| `CADDY_FRONTEND_DOMAIN` | `put.localhost` | Frontend (PUT Web UI) | Vite dev server (port 5173) |
| `CADDY_API_DOMAIN` | `api.localhost` | Public API server | Backend API (port 3000) |
| `CADDY_LOGTO_AUTH_DOMAIN` | `auth.localhost` | Logto authentication endpoint | Logto Core (port 3001) |
| `CADDY_LOGTO_ADMIN_DOMAIN` | `admin.localhost` | Logto admin console | Logto Admin (port 3002) |
| `CADDY_STUDIO_DOMAIN` | `studio.localhost` | Cheqd Studio UI | Cheqd Studio (port 3003) |
| `CADDY_S3_DOMAIN` | `s3.localhost` | S3/MinIO storage console | MinIO Console (port 9001) |
| `CADDY_STORAGE_DOMAIN` | `storage.localhost` | S3/MinIO API endpoint | MinIO API (port 8333) |
| `CADDY_SEAWEEDFS_DOMAIN` | `seaweed.localhost` | SeaweedFS filer UI | SeaweedFS Filer (port 8888) |

**Note:** For `.localhost` domains to work, you may need to add them to your `/etc/hosts` file:
```
127.0.0.1 put.localhost
127.0.0.1 api.localhost
127.0.0.1 auth.localhost
127.0.0.1 admin.localhost
127.0.0.1 studio.localhost
127.0.0.1 s3.localhost
127.0.0.1 storage.localhost
127.0.0.1 seaweed.localhost
```

**Service Mapping:**
- **Frontend (PUT Web UI)**: `http://put.localhost` → Vite dev server on host
- **Public API**: `http://api.localhost` → Backend API server on host
- **Logto Auth**: `http://auth.localhost` → Logto OIDC endpoint (for OAuth flows)
- **Logto Admin**: `http://admin.localhost` → Logto admin console
- **Cheqd Studio**: `http://studio.localhost` → Cheqd Studio UI and API (set `CHEQD_STUDIO_URL` to match)
- **S3 Console**: `http://s3.localhost` → MinIO web console
- **S3 API**: `http://storage.localhost` → MinIO S3-compatible API
- **SeaweedFS**: `http://seaweed.localhost` → SeaweedFS filer interface

**Important:** When using Caddy, set `CHEQD_STUDIO_URL` to match your `CADDY_STUDIO_DOMAIN` (e.g., `http://studio.localhost`). This ensures the engine connects to the locally hosted Studio instance rather than the external Cheqd Studio API.

**Future Enhancement:** The `ove init` command will generate the Caddy configuration based on these domain variables.

## 🟢 Environment Variables (Set in `.env` file)

These should be set in your `.env` file at the engine root. Many have defaults for local development:

### Server Configuration

| Key | Default | Description | Required |
|-----|---------|-------------|----------|
| `OVE_PUBLIC_ENDPOINT` | `http://localhost:3000` | Public URL of your engine | ✅ Yes |
| `PORT` | `3000` | Port for the server | ✅ Yes |

### Database Configuration

| Key | Default | Description | Required |
|-----|---------|-------------|----------|
| `OVE_DB_URL` | `postgres://postgres:password@localhost:5432/originvault` | PostgreSQL connection string | ✅ Yes |

### S3 Storage Configuration

| Key | Default | Description | Required |
|-----|---------|-------------|----------|
| `OVE_S3_ENDPOINT` | `http://localhost:8333` | S3-compatible storage endpoint | ✅ Yes |
| `OVE_S3_ACCESS_KEY` | `minioadmin` | S3 access key | ✅ Yes |
| `OVE_S3_SECRET_KEY` | `minioadmin` | S3 secret key | ✅ Yes |
| `OVE_S3_BUCKET` | `uploads` | S3 bucket name | ✅ Yes |

### Security

| Key | Default | Description | Required |
|-----|---------|-------------|----------|
| `ENCRYPTION_KEY` | `0123456789abcdef...` (64 hex chars) | 32-byte hex string for encryption | ⚠️ Change in production |
| `OVE_KMS_SECRET_KEY` | _(none)_ | Separate key for KMS (optional) | ❌ Optional |

### Cheqd Studio Configuration (For DLR/Anchoring)

| Key | Default | Description | Required |
|-----|---------|-------------|----------|
| `CHEQD_STUDIO_URL` | `http://studio.localhost` | Cheqd Studio API URL (local instance via Caddy) | ✅ Yes (for anchoring) |
| `API_KEY_CRED_DEF_ID` | _(none)_ | Credential definition ID for API keys | ❌ Optional |
| `POU_CRED_DEF_ID` | _(none)_ | Credential definition ID for Proof-of-Upload | ❌ Optional |

**Note:** Cheqd Studio is hosted locally within the engine and accessed via Caddy. The URL should match your `CADDY_STUDIO_DOMAIN` setting (default: `http://studio.localhost`). If you're not using Caddy, use `http://localhost:3003` directly.

**For Stripe Webhooks:** Cheqd Studio exposes webhooks at `/admin/webhook`. You need a publicly accessible URL:
- **Local Development (No Caddy)**: Use ngrok to expose `http://localhost:3003` → `https://your-domain.ngrok-free.dev/admin/webhook`
- **Local Development (With Caddy)**: Expose Caddy (port 80) via ngrok, then use `https://your-domain.ngrok-free.dev/studio/admin/webhook`
- **Production**: Use your production domain (e.g., `https://studio.yourdomain.com/admin/webhook`)

**Example Webhook URLs:**
- Local (ngrok, no Caddy): `https://abc123.ngrok-free.dev/admin/webhook`
- Local (ngrok + Caddy): `https://abc123.ngrok-free.dev/studio/admin/webhook`  
- Production: `https://studio.originvault.box/admin/webhook`

The `ove init` command will automatically configure this if you provide `STRIPE_SECRET_KEY`.

### Cheqd Blockchain Configuration

| Key | Default | Description | Required |
|-----|---------|-------------|----------|
| `DEFAULT_FEE_PAYER_MNEMONIC` | _(none)_ | Funded account mnemonic for cheqd-testnet | ⚠️ Required for anchoring |
| `TEST_ISSUER_DID` | _(none)_ | Issuer DID for testnet | ❌ Optional |
| `ISSUER_PUBLIC_KEY_HEX` | _(none)_ | Issuer public key (hex) | ❌ Optional |
| `ISSUER_PRIVATE_KEY_HEX` | _(none)_ | Issuer private key (hex) | ❌ Optional |

### Engine Configuration

| Key | Default | Description | Required |
|-----|---------|-------------|----------|
| `OVE_ENGINE_DID` | `did:web:localhost:ove-engine` | Engine DID identifier | ❌ Optional |
| `OVE_ENGINE_NAME` | `OVE-Engine` | Engine name/label | ❌ Optional |
| `NODE_ENV` | `development` | Node environment | ❌ Optional |
| `LOG_LEVEL` | `info` | Logging level | ❌ Optional |

## 📋 Quick Checklist

Before running `ove init`, gather:

### Minimum Required
- [ ] Admin username (or use default: `admin`)
- [ ] Admin password (minimum 6 characters)

### For Production/Cloud Deployment
- [ ] `NGROK_AUTHTOKEN` (if using ngrok)
- [ ] `NGROK_DOMAIN` (if using custom ngrok domain)
- [ ] `ENCRYPTION_KEY` (generate a secure 64-character hex string)
- [ ] `DEFAULT_FEE_PAYER_MNEMONIC` (if using Cheqd anchoring)
- [ ] `CHEQD_STUDIO_URL` (should match `CADDY_STUDIO_DOMAIN`, default: `http://studio.localhost`)
- [ ] `STRIPE_SECRET_KEY` (if using payments)
- [ ] `SENDGRID_API_KEY` (if using email)

### For Caddy Domain Configuration (Local Development)
- [ ] `CADDY_FRONTEND_DOMAIN` (default: `put.localhost`)
- [ ] `CADDY_API_DOMAIN` (default: `api.localhost`)
- [ ] `CADDY_LOGTO_AUTH_DOMAIN` (default: `auth.localhost`)
- [ ] `CADDY_LOGTO_ADMIN_DOMAIN` (default: `admin.localhost`)
- [ ] `CADDY_STUDIO_DOMAIN` (default: `studio.localhost`)
- [ ] `CADDY_S3_DOMAIN` (default: `s3.localhost`)
- [ ] `CADDY_STORAGE_DOMAIN` (default: `storage.localhost`)
- [ ] `CADDY_SEAWEEDFS_DOMAIN` (default: `seaweed.localhost`)

### For Local Development
- [ ] Most values have defaults - just need admin credentials!
- [ ] **For Stripe Webhooks**: If using Stripe, you'll need a public URL:
  - Option 1: Let `ove init` auto-configure (it will guide you through ngrok setup)
  - Option 2: Use ngrok manually (`ngrok http 3003` or `ngrok http 80` if using Caddy)
  - Option 3: Use Stripe CLI for local testing (`stripe listen --forward-to localhost:3003/admin/webhook`)

## 🔐 Generating Secure Keys

### Encryption Key (64 hex characters = 32 bytes)
```bash
# Generate a secure encryption key
openssl rand -hex 32
```

### Mnemonic (for Cheqd testnet)
```bash
# Generate a mnemonic (if you don't have one)
# Use a tool like: https://iancoleman.io/bip39/
# Or use Cheqd Studio to create a funded account
```

## 📝 Example `.env` File

```bash
# Server Configuration
OVE_PUBLIC_ENDPOINT=http://localhost:3000
PORT=3000

# Database Configuration
OVE_DB_URL=postgres://postgres:password@localhost:5432/originvault

# S3 Storage Configuration
OVE_S3_ENDPOINT=http://localhost:8333
OVE_S3_ACCESS_KEY=minioadmin
OVE_S3_SECRET_KEY=minioadmin
OVE_S3_BUCKET=uploads

# Security (CHANGE IN PRODUCTION!)
ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef

# Cheqd Studio Configuration (local instance via Caddy)
# Should match CADDY_STUDIO_DOMAIN (default: http://studio.localhost)
# If not using Caddy, use: http://localhost:3003
# For Stripe webhooks, this URL must be publicly accessible (use ngrok for local dev)
CHEQD_STUDIO_URL=http://studio.localhost

# Optional: Stripe Configuration
# STRIPE_SECRET_KEY=sk_test_...
# STRIPE_WEBHOOK_SECRET=whsec_... (auto-configured by init if STRIPE_SECRET_KEY is provided)

# Optional: Cheqd Blockchain (for anchoring)
# DEFAULT_FEE_PAYER_MNEMONIC=your twelve word mnemonic phrase here
# TEST_ISSUER_DID=did:cheqd:testnet:...
# ISSUER_PUBLIC_KEY_HEX=...
# ISSUER_PRIVATE_KEY_HEX=...

# Optional: Ngrok (for public endpoint)
# NGROK_AUTHTOKEN=your_ngrok_token
# NGROK_DOMAIN=your-domain.ngrok.io

# Optional: Caddy Domain Configuration (for local development)
# CADDY_FRONTEND_DOMAIN=put.localhost
# CADDY_API_DOMAIN=api.localhost
# CADDY_LOGTO_AUTH_DOMAIN=auth.localhost
# CADDY_LOGTO_ADMIN_DOMAIN=admin.localhost
# CADDY_STUDIO_DOMAIN=studio.localhost
# CADDY_S3_DOMAIN=s3.localhost
# CADDY_STORAGE_DOMAIN=storage.localhost
# CADDY_SEAWEEDFS_DOMAIN=seaweed.localhost

# Optional: Payment & Email
# STRIPE_SECRET_KEY=sk_test_...
# STRIPE_WEBHOOK_SECRET=whsec_...
# SENDGRID_API_KEY=your_sendgrid_api_key
```

## 🚀 Running Init

Once you have your keys ready:

```bash
# Basic init (will prompt for admin credentials)
ove init

# Or set environment variables first
export LOGTO_ADMIN_USERNAME=myadmin
export LOGTO_ADMIN_PASSWORD=mypassword123
export NGROK_AUTHTOKEN=your_token
export STRIPE_SECRET_KEY=sk_test_...

# Optional: Set Caddy domains
export CADDY_FRONTEND_DOMAIN=put.localhost
export CADDY_API_DOMAIN=api.localhost
export CADDY_LOGTO_AUTH_DOMAIN=auth.localhost
export CADDY_LOGTO_ADMIN_DOMAIN=admin.localhost
export CADDY_STUDIO_DOMAIN=studio.localhost
export CADDY_S3_DOMAIN=s3.localhost
export CADDY_STORAGE_DOMAIN=storage.localhost
export CADDY_SEAWEEDFS_DOMAIN=seaweed.localhost

# Then run init (will use env vars)
ove init --skip-prompts
```

## 🔗 Stripe Webhook Setup (Automatic)

If you provide `STRIPE_SECRET_KEY` during init, the command will automatically:

1. **Detect your Studio URL**:
   - If `CHEQD_STUDIO_URL` is set, use that
   - If using Caddy, construct from `CADDY_STUDIO_DOMAIN`
   - Otherwise, use `http://localhost:3003`

2. **Check if URL is publicly accessible**:
   - If using ngrok, the init command will detect and use the ngrok URL
   - If local only, it will prompt you to start ngrok or provide a public URL

3. **Create Stripe webhook endpoint**:
   - URL: `{Studio_URL}/admin/webhook`
   - Events: `customer.subscription.created`, `customer.subscription.deleted`, `customer.subscription.paused`
   - Description: "ov-cheqd-studio - Webhook for customer subscription management"

4. **Save webhook secret**:
   - Automatically retrieves and saves `STRIPE_WEBHOOK_SECRET` to your `.env` file

### Manual Webhook Setup (If Needed)

If automatic setup fails or you want to configure manually:

```bash
# 1. Get your Studio URL (must be publicly accessible)
# Local dev: Use ngrok
ngrok http 3003
# Or if using Caddy:
ngrok http 80

# 2. Create webhook in Stripe Dashboard or via API
curl https://api.stripe.com/v1/webhook_endpoints \
  -u sk_test_YOUR_KEY: \
  -d "url=https://your-domain.ngrok-free.dev/admin/webhook" \
  -d "enabled_events[]=customer.subscription.created" \
  -d "enabled_events[]=customer.subscription.deleted" \
  -d "enabled_events[]=customer.subscription.paused" \
  -d "description=ov-cheqd-studio - Webhook for customer subscription management"

# 3. Copy the webhook secret (whsec_...) to your .env file
export STRIPE_WEBHOOK_SECRET=whsec_...
```

## 📚 Additional Resources

- See `env.example` for all available environment variables
- See `scripts/README.md` for script documentation
- See `packages/ove-cli/README.md` for CLI usage

