# Deploy helpers

## `vault-config.hcl`

Single-node Vault: file storage at `/vault/data`, listener on `:8200` without TLS (internal Docker network only).

## `vault-init.sh`

One-time bootstrap: `vault operator init`, unseal, KV v2 at `kv/`, policy `c2pa-policy`, seed `C2PA_PRIVATE_KEY_<id>` / `C2PA_CERTIFICATE_<id>` from `examples/private_key.pk8.pem` and `examples/certificate.pem`.

**Requires:** `jq`, Docker, running Vault container `ove-vault`, repo paths `examples/certificate.pem` and `examples/private_key.pk8.pem`.

```bash
# From repo root
docker compose up -d vault
bash deploy/vault-init.sh
```

Writes **`vault-keys/credentials.json`** (gitignored) with unseal key and root token. Set **`VAULT_TOKEN`** and **`VAULT_KEY_ID`** (default `test-cert`) in `.env` for `c2pa-server`, then recreate the engine container.

After a **host reboot**, Vault may be **sealed** — unseal with the key saved in `credentials.json` (or your offline backup).
