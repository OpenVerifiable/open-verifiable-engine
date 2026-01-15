# Bluesky/AT Protocol OAuth Setup Guide

This guide covers setting up Bluesky authentication in the Open Verifiable Engine.

## Prerequisites

- Open Verifiable Engine initialized (`ove init`)
- HashiCorp Vault running (for key/token storage)
- Logto configured and running
- Public endpoint accessible (for OAuth metadata/JWKS)
- **Logto endpoint configured** (for RFC 8252 compliance - see [Endpoint Configuration](#endpoint-configuration))

## Important: `ove init` Destructive Behavior

**⚠️ Warning**: The `ove init` command performs a **full reset** of all services, including:

- **All Docker volumes are removed** - This wipes all databases (PostgreSQL, Vault, S3)
- **Logto database is reset** - All custom connectors, users, and configurations are lost
- **All services are recreated** - Fresh containers with default configurations

### When to Use `ove init`

Use `ove init` when:
- Setting up the engine for the first time
- You need a completely fresh start (testing, debugging)
- You want to reset all data and configurations

### When NOT to Use `ove init`

**Do NOT use `ove init`** if you want to:
- Preserve existing connectors (Google, Patreon, Adobe, Bluesky, etc.)
- Keep existing users and data
- Just restart services

Instead, use:
- `ove start` - Starts services without resetting data
- `docker compose restart <service>` - Restarts a specific service
- `docker compose up -d` - Starts/updates services without resetting volumes

### Preserving Connectors

If you need to preserve custom connector configurations across resets:

1. **Export connector configs** before running `ove init`:
   ```bash
   # Export Logto connectors via API
   curl -H "Authorization: Bearer <admin-token>" \
     http://localhost:3001/api/connectors > connectors-backup.json
   ```

2. **Restore after init**:
   ```bash
   # Import connectors back
   curl -X POST -H "Authorization: Bearer <admin-token>" \
     -H "Content-Type: application/json" \
     -d @connectors-backup.json \
     http://localhost:3001/api/connectors
   ```

3. **Or use `ove start`** instead of `ove init` for subsequent runs.

## Initial Setup

### 1. Generate Client Keys

Client keys are auto-generated on first server startup. To manually generate:

```bash
# Keys will be generated automatically when server starts
# They are stored in Vault at:
# - kv/ove/config/bluesky/client/public_key
# - kv/ove/config/bluesky/client/private_key
# - kv/ove/config/bluesky/client/kid
```

### 2. Configure Environment Variables

#### Auto-Configured (No Action Required)

The following are automatically configured during `ove init`:
- `BLUESKY_ASSERTION_API_KEY` - Uses `SYSTEM_ADMIN_API_KEY` from Vault automatically
- `BLUESKY_ASSERTION_ENDPOINT` - Constructed from `OVE_PUBLIC_ENDPOINT` if available

#### Required Configuration

You must provide:
- `BLUESKY_CLIENT_METADATA_URI` - Your public client metadata URL
- `BLUESKY_CLIENT_ID` - Your OAuth client ID
- `BLUESKY_JWKS_URI` - Your public JWKS endpoint
- `BLUESKY_SCOPE` - OAuth scopes (default: `atproto transition:generic`)

#### Optional Override

- `BLUESKY_ASSERTION_API_KEY` - Override the default system admin API key (if you want a separate key)
- `BLUESKY_ASSERTION_ENDPOINT` - Override the default assertion endpoint URL
- `BLUESKY_STATE_ENDPOINT` - State storage endpoint (defaults to server API)

**Example configuration**:
```bash
# OAuth Client Configuration (Required)
BLUESKY_CLIENT_METADATA_URI=https://yourdomain.com/.well-known/oauth-client-metadata.json
BLUESKY_CLIENT_ID=https://yourdomain.com/client-id
BLUESKY_JWKS_URI=https://yourdomain.com/.well-known/jwks.json
BLUESKY_SCOPE=atproto transition:generic

# Server API Configuration (Auto-configured)
# BLUESKY_ASSERTION_API_KEY is automatically set from SYSTEM_ADMIN_API_KEY
# BLUESKY_ASSERTION_ENDPOINT is automatically set from OVE_PUBLIC_ENDPOINT
```

### 3. Verify Endpoints

Ensure these endpoints are publicly accessible:

- `/.well-known/oauth-client-metadata.json` - Client metadata
- `/.well-known/jwks.json` - Public keys for client auth
- `/api/v1/bluesky/client-assertion` - Client assertion generation (protected)
- `/api/v1/bluesky/state` - State store API (protected)

### 4. Configure Logto Endpoint (RFC 8252 Compliance)

**Important**: Bluesky OAuth rejects redirect URIs containing `localhost` per RFC 8252. Logto's endpoint must be configured to use either:
- An ngrok domain (recommended for external OAuth providers)
- `127.0.0.1` instead of `localhost` (for local development)

#### Auto-Configuration (Recommended)

The endpoint is automatically configured during `ove init` with the following priority:

1. **NGROK_LOGTO_DOMAIN** (highest priority) - If set, uses `https://${NGROK_LOGTO_DOMAIN}`
2. **VITE_LOGTO_ENDPOINT** - If NGROK_LOGTO_DOMAIN not set
3. **ENDPOINT** - If neither of the above are set
4. **Fallback** - `http://127.0.0.1:3001` (RFC 8252 compliant)

**Example**:
```bash
# In .env or environment
NGROK_LOGTO_DOMAIN=your-logto.ngrok.app
```

The endpoint is automatically:
- Detected from environment variables
- Updated in Logto's database
- Used for all OAuth redirect URIs

**Note**: If `localhost` is detected in any endpoint, it's automatically corrected to `127.0.0.1` with a warning.

#### Manual Configuration

If auto-configuration fails, you can manually set the endpoint:

1. **Via Environment Variable** (recommended):
   ```bash
   # In docker-compose.yml or .env
   ENDPOINT=https://your-logto.ngrok.app
   # Or for local development:
   ENDPOINT=http://127.0.0.1:3001
   ```

2. **Via Logto Admin UI**:
   - Go to Settings → General
   - Set "Endpoint" to your public URL (not localhost)

3. **Via Database** (advanced):
   ```sql
   UPDATE systems 
   SET value = jsonb_set(COALESCE(value, '{}'::jsonb), '{endpoint}', '"https://your-logto.ngrok.app"'::jsonb)
   WHERE key = 'oidc';
   ```

**After updating the endpoint**, restart Logto to pick up the change:
```bash
docker compose -f tools/dev-cluster/docker-compose.yml restart logto
```

### 5. Configure Logto Connector

The connector is automatically configured during Logto initialization if credentials are provided. To manually configure:

```bash
# Via Logto Admin UI:
# 1. Go to Connectors → Social
# 2. Add "Bluesky" connector
# 3. Enter:
#    - Client Metadata URI: https://yourdomain.com/.well-known/oauth-client-metadata.json
#    - Client ID: https://yourdomain.com/client-id
#    - JWKS URI: https://yourdomain.com/.well-known/jwks.json
#    - Scope: atproto transition:generic
```

## Troubleshooting

### Issue: "Use of 'localhost' hostname is not allowed (RFC 8252)"

**Cause**: Logto's endpoint is configured with `localhost` instead of an ngrok domain or `127.0.0.1`.

**Solution**:
1. Set `NGROK_LOGTO_DOMAIN` in your `.env` file:
   ```bash
   NGROK_LOGTO_DOMAIN=your-logto.ngrok.app
   ```
2. Re-run `ove init` to auto-configure the endpoint
3. Or manually set `ENDPOINT=http://127.0.0.1:3001` in docker-compose.yml
4. Restart Logto: `docker compose restart logto`

**Verification**:
- Check Logto's configured endpoint in Admin UI → Settings → General
- Verify redirect URIs in OAuth requests don't contain `localhost`
- Check logs during `ove init` for endpoint configuration messages

### Issue: "Client assertion required but could not be generated"

**Cause**: API key not available for assertion endpoint or assertion endpoint unreachable.

**Solution**:
1. Check Vault is running: `ove status`
2. Verify `SYSTEM_ADMIN_API_KEY` exists in Vault: `vault kv get kv/ove/config SYSTEM_ADMIN_API_KEY`
3. If missing, API key will be auto-generated during `ove init` or provisioning
4. Verify connector config has `assertionEndpoint` and `assertionApiKey`:
   - Check Logto Admin UI → Connectors → Bluesky
   - Or re-run provisioning: `ove init` or `pnpm start` in dev-cluster
5. If using explicit `BLUESKY_ASSERTION_API_KEY`, ensure it's set in environment

### Issue: "State not found or expired"

**Cause**: OAuth state expired (10 minutes) or not stored.

**Solution**:
1. Check state endpoint is accessible: `curl -X POST https://yourdomain.com/api/v1/bluesky/state`
2. Verify `BLUESKY_STATE_ENDPOINT` in connector config
3. Ensure `BLUESKY_ASSERTION_API_KEY` matches between server and connector
4. Check Vault is accessible from server

### Issue: "JWKS URI required for private_key_jwt but not configured"

**Cause**: `BLUESKY_JWKS_URI` not set or invalid.

**Solution**:
1. Set `BLUESKY_JWKS_URI` in environment/Vault
2. Verify endpoint is publicly accessible: `curl https://yourdomain.com/.well-known/jwks.json`
3. Check endpoint returns valid JWKS with ES256 keys

### Issue: "Invalid JWKS URI configuration"

**Cause**: JWKS URI fails URL validation (not HTTPS, localhost, etc.).

**Solution**:
1. Use HTTPS in production (required)
2. Don't use localhost/private IPs (SSRF protection)
3. Verify URL is publicly resolvable

### Issue: "Token refresh failed"

**Cause**: Refresh token expired or client assertion invalid.

**Solution**:
1. Check refresh token exists in Vault: `kv/ove/config/user/{userId}/bluesky/refresh_token`
2. Verify client keys are valid (regenerate if needed)
3. Check DPoP nonce handling (may need retry)
4. User may need to reconnect Bluesky account

### Issue: "PDS discovery failed"

**Cause**: Handle/DID resolution failed or SSRF protection blocked.

**Solution**:
1. Verify handle format: `@username.bsky.social` or `did:plc:...`
2. Check PDS is publicly accessible (not localhost)
3. Verify `.well-known/atproto-did` endpoint exists
4. Check DID document contains PDS service

## Key Rotation

To rotate ES256 client keys:

1. Generate new keypair (keep old one temporarily)
2. Update JWKS endpoint to include both keys (with different `kid`)
3. Wait for old tokens to expire (or revoke)
4. Remove old key from Vault

## Security Considerations

- **Client Keys**: Stored encrypted in Vault, never in code or config
- **User Tokens**: Encrypted in Vault, per-user isolation
- **State Store**: 10-minute expiry, auto-cleanup
- **SSRF Protection**: All URL fetches validate HTTPS, no private IPs
- **API Keys**: Use strong random keys for connector-server communication

## References

- ADR-044: Logto Endpoint Auto-Configuration
- ADR-042: Bluesky/AT Protocol OAuth Integration
- ADR-035: Logto Integration & Unified Auth
- ADR-022: Key Management Architecture
- AT Protocol OAuth Spec: https://atproto.com/specs/oauth
- RFC 8252: OAuth 2.0 for Native Apps


