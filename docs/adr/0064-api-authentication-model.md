---
ADR: 0064
Title: HTTP API authentication (X-OVE-Api-Key)
Date: 2026-03-26
Status: accepted
Priority: MVP
Principles: [security_privacy_by_design, modular_open_source]
Related_ADRs: [0059]
BusinessImpact: >-
  Server-to-server integrations authenticate without embedding long-lived secrets in URLs.
Alternatives:
  - OAuth2 client credentials (rejected: unnecessary complexity for service accounts)
  - JWT per request (rejected: rotation complexity)
Runbook: |
  Set `OVE_API_KEYS_FILE` JSON with `keyHashSha256` entries; use `scripts/manage-keys.ts create|list|revoke|rotate`. Optionally set `OVE_API_KEYS_VAULT_KV_PATH` (and `OVE_API_KEYS_VAULT_MOUNT`) to merge the same JSON from Vault KV v2 at startup (`payload` string or `clients` array). Use `AUTH_DISABLED=true` only in development.
---

## Context

The engine HTTP surface must be authenticated for multi-tenant deployments.

## Decision

- Header: `X-OVE-Api-Key` with opaque key; store **SHA-256 hash only** in `OVE_API_KEYS_FILE` and/or Vault KV (see `hydrateApiKeyStore()`).
- Scopes per client: `sign`, `validate`, `evaluate` (evaluate reserved for future pipeline routes).
- `AUTH_DISABLED=true` bypasses auth for local development.

## Consequences

- Per-client rate limits and structured logs use `clientId` from the key store.

## Validation Checklist

- [x] 401 when key missing/invalid
- [x] 403 when scope missing for route
