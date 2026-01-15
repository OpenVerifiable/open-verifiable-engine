# Troubleshooting (Dev Cluster)

## `oidc.invalid_client` / `invalid_client` during login

### Symptoms
- You get an error like `oidc.invalid_client` or `invalid_client <id>` during the Logto auth redirect.
- The `client_id` in the auth URL does not exist in Logto.

### Root cause
`ove init` creates a **new** Logto SPA application and writes a **new** `VITE_LOGTO_APP_ID`.

If your frontend dev server (`apps/put-web`) was already running, it keeps the old `VITE_LOGTO_APP_ID` in memory until you restart it.

### Fix
Restart the frontend dev server:

```bash
cd apps/put-web
# stop the running dev server (Ctrl+C), then:
npm run dev
```

### Quick checks
- **Expected App ID** (written by `ove init`):
  - See `apps/put-web/.env.local` for `VITE_LOGTO_APP_ID=...`
- **Auth URL uses old App ID**:
  - If the `client_id` in the auth URL differs from `apps/put-web/.env.local`, your dev server is stale.




















