# OVE Init - Quick Checklist

Use this checklist to gather all required keys before running `ove init`.

## ✅ Required (Will be prompted)

- [ ] **Admin Username** - For Logto admin account
- [ ] **Admin Password** - Minimum 6 characters

## 🔧 Optional but Recommended

### For Public Access
- [ ] **NGROK_AUTHTOKEN** - Get from https://dashboard.ngrok.com/get-started/your-authtoken
- [ ] **NGROK_DOMAIN** - (Optional) Custom ngrok domain if on paid plan

### For Production Security
- [ ] **ENCRYPTION_KEY** - Generate with: `openssl rand -hex 32`
- [ ] **DEFAULT_FEE_PAYER_MNEMONIC** - Funded Cheqd testnet account (12-word phrase)

### For Payments (Optional)
- [ ] **STRIPE_SECRET_KEY** - From https://dashboard.stripe.com/apikeys
- [ ] **STRIPE_WEBHOOK_SECRET** - From Stripe webhook settings

### For Email (Optional)
- [ ] **SENDGRID_API_KEY** - From https://app.sendgrid.com/settings/api_keys

### For Cheqd Studio Integration
- [ ] **CHEQD_STUDIO_URL** - 
  - **Without Caddy**: `http://localhost:3003` (direct port access)
  - **With Caddy**: `http://studio.localhost` (matches `CADDY_STUDIO_DOMAIN`)
- [ ] **For Stripe Webhooks**: Need public URL
  - **Local (no Caddy)**: Use `ngrok http 3003` → `https://xxx.ngrok-free.dev/admin/webhook`
  - **Local (with Caddy)**: Use `ngrok http 80` → `https://xxx.ngrok-free.dev/studio/admin/webhook`
  - **Auto-setup**: `ove init` will configure webhooks automatically if `STRIPE_SECRET_KEY` is provided
- [ ] **API_KEY_CRED_DEF_ID** - (Optional) For VP-based API keys
- [ ] **POU_CRED_DEF_ID** - (Optional) For Proof-of-Upload credentials

### For Caddy Domain Configuration (Local Development)
- [ ] **CADDY_FRONTEND_DOMAIN** - Frontend domain (default: `put.localhost`)
- [ ] **CADDY_API_DOMAIN** - API server domain (default: `api.localhost`)
- [ ] **CADDY_LOGTO_AUTH_DOMAIN** - Logto auth domain (default: `auth.localhost`)
- [ ] **CADDY_LOGTO_ADMIN_DOMAIN** - Logto admin domain (default: `admin.localhost`)
- [ ] **CADDY_STUDIO_DOMAIN** - Cheqd Studio domain (default: `studio.localhost`)
- [ ] **CADDY_S3_DOMAIN** - S3 console domain (default: `s3.localhost`)
- [ ] **CADDY_STORAGE_DOMAIN** - S3 API domain (default: `storage.localhost`)
- [ ] **CADDY_SEAWEEDFS_DOMAIN** - SeaweedFS domain (default: `seaweed.localhost`)

## 📝 Quick Reference

| What | Where to Get | Required? |
|------|--------------|-----------|
| Admin Username | Choose any | ✅ Yes |
| Admin Password | Choose any (min 6 chars) | ✅ Yes |
| NGROK_AUTHTOKEN | https://dashboard.ngrok.com | ❌ Optional |
| ENCRYPTION_KEY | Generate: `openssl rand -hex 32` | ⚠️ Change in prod |
| DEFAULT_FEE_PAYER_MNEMONIC | Cheqd Studio or wallet | ⚠️ For anchoring |
| STRIPE_SECRET_KEY | Stripe Dashboard | ❌ Optional |
| SENDGRID_API_KEY | SendGrid Dashboard | ❌ Optional |
| CADDY_*_DOMAIN | Choose custom domains | ❌ Optional (uses .localhost defaults) |

## 🎯 Minimum Setup (Local Dev)

For local development, you only need:
1. Admin username (default: `admin`)
2. Admin password (default: `admin123`)

Everything else has defaults!

**For Stripe Webhooks (Local Dev):**
- If you provide `STRIPE_SECRET_KEY`, `ove init` will:
  1. Detect your Studio URL (`http://localhost:3003` if no Caddy)
  2. Guide you through ngrok setup if needed
  3. Automatically create the webhook endpoint in Stripe
  4. Save the webhook secret to your `.env` file

## 📖 Full Documentation

See `INIT_REQUIREMENTS.md` for complete details on all keys and their purposes.

