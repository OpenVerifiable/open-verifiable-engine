# Logto Endpoint Architecture

## Overview

After examining Logto source code, we discovered that Logto uses a **single endpoint** (`ENDPOINT` env var) for ALL operations:
- Internal token validation
- OAuth callback URL generation
- OIDC discovery endpoints
- Admin API routing

**There is NO separation** between "internal" and "public" endpoint in Logto's core architecture. The `ENDPOINT` env var controls everything.

## How Logto Actually Works

### ENDPOINT Environment Variable

**Purpose**: Base URL for ALL Logto operations (internal routing, token validation, OAuth callbacks).

**Value**: Derived from canonical variables in `.env` (preferred), with localhost fallback:
- `PUBLIC_LOGTO_DOMAIN` (prod) or `NGROK_LOGTO_DOMAIN` (dev) → `https://<domain>`
- If neither is set → `http://localhost:3001`

**Source Code**: `logto/packages/core/src/env-set/index.ts:95-97`
```typescript
this.#endpoint = customDomain
  ? new URL(customDomain)
  : getTenantEndpoint(this.tenantId, EnvSet.values);
```

Where `getTenantEndpoint` reads from `GlobalValues.urlSet.endpoint`, which comes from the `ENDPOINT` environment variable.

**Key Point**: Setting `ENDPOINT=localhost` means ALL callback URLs will be localhost. There is no database override for this.

### Custom Domains (Advanced Feature)

**Purpose**: Allows Logto to use different endpoints per-request based on the `Host` header.

**Registration**: Via Admin API: `POST /api/domains` with `{ domain: "example.com" }`

**Storage**: `domains` table (NOT `systems` table)

**How It Works**: When a request comes through a custom domain, Logto overrides the endpoint per-request:
```typescript
// logto/packages/core/src/app/init.ts:65-67
const customEndpoint = isCustomDomain ? ctx.URL.origin : undefined;
const tenant = await trySafe(tenantPool.get(tenantId, customEndpoint), ...
```

**Source Code**: `logto/packages/core/src/routes/domain.ts` - Domain management API

### The systems Table

**Purpose**: Stores OIDC crypto keys (privateKeys, cookieKeys) for token signing/encryption.

**Location**: `systems` table, `key='oidc'`, `value->>'privateKeys'` and `value->>'cookieKeys'`

**Does NOT store**: Endpoint configuration

**Source Code**: `logto/packages/schemas/src/types/logto-config/index.ts:25-28`
```typescript
export enum LogtoOidcConfigKey {
  PrivateKeys = 'oidc.privateKeys',
  CookieKeys = 'oidc.cookieKeys',
}
```

### ADMIN_ENDPOINT (docker-compose.yml)

**Purpose**: Controls where the admin console web UI listens (separate port for security).

**Value**: `http://localhost:3002` (for local development)

**Usage**: This is where you access the admin console in your browser.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    Logto Container                          │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  ENDPOINT env var: http://localhost:3001             │  │
│  │  Used for: ALL operations (internal + OAuth)         │  │
│  └──────────────────────────────────────────────────────┘  │
│                    │                                        │
│                    │                                        │
│                    ▼                                        │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Custom Domain Detection (per-request)                │  │
│  │  - Checks Host header                                 │  │
│  │  - If matches registered domain → override endpoint   │  │
│  └──────────────────────────────────────────────────────┘  │
│                    │                                        │
│                    ▼                                        │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  domains table                                        │  │
│  │  - Registered via POST /api/domains                  │  │
│  │  - Example: open-verifiable-auth.ngrok.app            │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
         │                              │
         │                              │
         ▼                              ▼
  OAuth Callbacks              Admin Console
  (via ngrok domain)          (localhost:3002)
```

## Configuration Flow

### During `ove init`:

1. **Canonical variables loaded**:
   - `PUBLIC_LOGTO_DOMAIN` (production)
   - `NGROK_LOGTO_DOMAIN` (development)
   - `VITE_LOGTO_ENDPOINT` (frontend-only, not used here)

2. **Public URL derived**:
   - Priority: `PUBLIC_LOGTO_DOMAIN` > `NGROK_LOGTO_DOMAIN` > fallback
   - Domain inputs are **domain-only** (no scheme); the public origin is treated as `https://<domain>`.

3. **Docker Compose sets ENDPOINT and ADMIN_ENDPOINT**:
   - `ENDPOINT: https://${PUBLIC_LOGTO_DOMAIN:-${NGROK_LOGTO_DOMAIN:-localhost:3001}}`
   - `ADMIN_ENDPOINT: http://localhost:3002` (hardcoded)

4. **Ngrok tunnel started**:
   - Tunnel: `open-verifiable-auth.ngrok.app` → `localhost:3001`

5. **Connectors configured**:
   - OAuth callbacks/issuer now use the public `ENDPOINT` when external OAuth is enabled

## Why ENDPOINT Must Be Public (For External OAuth)

Logto derives issuer and redirect metadata from `ENDPOINT`. If `ENDPOINT` is a loopback URL, external OAuth providers will reject redirects (e.g. RFC 8252 localhost restrictions).

**Rule of thumb**:
- External OAuth enabled → `ENDPOINT` must be a public `https://` URL
- Local-only flows → `ENDPOINT` may be `http://localhost:3001`

## Testing

### Configuration Tests (Unit/Integration)

- ✓ Verify `ENDPOINT` env var is set correctly
- ✓ Verify database endpoint is updated
- ✓ Verify canonical variable priority

### Functional Tests (Behavior)

- ✓ Verify admin console can fetch from API
- ✓ Verify OAuth callbacks use correct URL
- ✓ Verify connectors are visible in admin console

**Key Lesson**: Configuration tests verify state, but functional tests verify behavior.

## Troubleshooting

### Admin Console Can't Fetch Data

**Symptoms**: Admin console loads but shows no data, connectors don't appear

**Check**:
1. `ENDPOINT` in container: `docker compose --env-file .env -f tools/dev-cluster/docker-compose.yml exec logto printenv ENDPOINT`
   - If using external OAuth, it should be `https://<your-public-domain>`
   - If it’s `localhost`/loopback while external OAuth is enabled (e.g. `http://localhost:3001` or `https://localhost:3001`), that’s the problem

2. Endpoint discovery: `curl http://localhost:3002/api/.well-known/endpoints/default`
   - Should return: `{"user": "http://localhost:3001/"}`
   - If it returns ngrok URL, Logto is using wrong endpoint

**Fix**: Ensure `PUBLIC_LOGTO_DOMAIN` / `NGROK_LOGTO_DOMAIN` is set and **recreate** the Logto container so it picks up the new ENDPOINT.

### OAuth Callbacks Fail

**Symptoms**: OAuth providers redirect but callback fails, redirect URIs show localhost

**Check**:
1. OIDC issuer (simulate proxy): `curl -s -H "X-Forwarded-Host: <your-public-domain>" -H "X-Forwarded-Proto: https" http://localhost:3001/oidc/.well-known/openid-configuration | jq -r .issuer`
   - Should be: `https://<your-public-domain>/oidc`
   - If it contains `localhost`, `ENDPOINT` is misconfigured

**Fix**:
1. Set `PUBLIC_LOGTO_DOMAIN` (prod) or `NGROK_LOGTO_DOMAIN` (dev)
2. Recreate Logto: `docker compose --env-file .env -f tools/dev-cluster/docker-compose.yml up -d --force-recreate logto`

### Both Issues

If both admin console and OAuth fail:
1. Check `ENDPOINT` env var (should match the public domain when external OAuth is enabled)
2. Verify OIDC issuer matches the public domain
3. Recreate Logto container after fixing `.env`

## Related Files

- `docker-compose.yml` - Sets `ENDPOINT` and `ADMIN_ENDPOINT` env vars
- `src/lib/logto-endpoint.ts` - Derives public URL from canonical variables
- `src/lib/endpoint-validation.ts` - Validates `ENDPOINT`/issuer at runtime during provisioning
- `src/reset-and-provision.ts` - Orchestrates provisioning and validates OIDC issuer

## References

- [Logto CHANGELOG](https://github.com/logto-io/logto/blob/main/packages/core/CHANGELOG.md) - Documents admin/user endpoint separation
- Logto source: `packages/core/src/env-set/index.ts` - Endpoint loading logic
- Logto source: `packages/core/src/app/init.ts` - Custom domain detection
- Logto source: `packages/core/src/routes/domain.ts` - Domain management API

