#!/usr/bin/env bash
# One-time bootstrap for HashiCorp Vault (file backend, Docker Compose).
# - Initializes Vault if needed, unseals, enables KV v2 at kv/, applies c2pa-policy,
#   seeds test signing material for VAULT_KEY_ID (default: test-cert).
#
# Prerequisites:
#   - Vault container running (default name: ove-vault)
#   - examples/certificate.pem and examples/private_key.pk8.pem at repo root
#
# Usage (from open-verifiable-engine repo root):
#   bash deploy/vault-init.sh
#
# After success, set in .env for c2pa-server:
#   VAULT_ADDR=http://vault:8200
#   VAULT_TOKEN=<root_token from vault-keys/credentials.json>
#   VAULT_KEY_ID=test-cert

set -euo pipefail

VAULT_CONTAINER="${VAULT_CONTAINER:-ove-vault}"
VAULT_ADDR_DOCKER="${VAULT_ADDR_DOCKER:-http://127.0.0.1:8200}"
KEY_ID="${VAULT_KEY_ID:-test-cert}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CREDS_DIR="${REPO_ROOT}/vault-keys"
CREDS_FILE="${CREDS_DIR}/credentials.json"
CERT_FILE="${REPO_ROOT}/examples/certificate.pem"
KEY_FILE="${REPO_ROOT}/examples/private_key.pk8.pem"

die() {
  echo "ERROR: $*" >&2
  exit 1
}

need_file() {
  [[ -f "$1" ]] || die "Missing file: $1"
}

v() {
  docker exec -e VAULT_ADDR="${VAULT_ADDR_DOCKER}" "$VAULT_CONTAINER" "$@"
}

vt() {
  docker exec -e VAULT_ADDR="${VAULT_ADDR_DOCKER}" -e VAULT_TOKEN="$1" "$VAULT_CONTAINER" "${@:2}"
}

vt_stdin() {
  # Usage: echo "$body" | vt_stdin "$token" vault policy write name -
  docker exec -i -e VAULT_ADDR="${VAULT_ADDR_DOCKER}" -e VAULT_TOKEN="$1" "$VAULT_CONTAINER" "${@:2}"
}

wait_for_vault() {
  local i=0
  while (( i < 90 )); do
    if docker ps --filter "name=^/${VAULT_CONTAINER}$" --format '{{.Names}}' | grep -q "^${VAULT_CONTAINER}$"; then
      if v vault status 2>/dev/null | grep -qE 'Version|Initialized'; then
        return 0
      fi
    fi
    sleep 1
    (( i++ )) || true
  done
  die "Vault container ${VAULT_CONTAINER} is not responding (run: docker compose up -d vault)"
}

main() {
  command -v jq >/dev/null 2>&1 || die "jq is required (apt install jq / brew install jq)"
  need_file "$CERT_FILE"
  need_file "$KEY_FILE"

  echo "Waiting for Vault (${VAULT_CONTAINER})..."
  wait_for_vault

  local status_json
  status_json="$(v vault status -format=json 2>/dev/null || true)"
  local initialized
  initialized="$(echo "$status_json" | jq -r '.initialized // false')"

  local unseal_key=""
  local root_token=""

  mkdir -p "$CREDS_DIR"
  chmod 700 "$CREDS_DIR" 2>/dev/null || true

  if [[ "$initialized" != "true" ]]; then
    echo "Initializing Vault (first run)..."
    local init_out
    init_out="$(v vault operator init -key-shares=1 -key-threshold=1 -format=json)"
    unseal_key="$(echo "$init_out" | jq -r '.unseal_keys_b64[0]')"
    root_token="$(echo "$init_out" | jq -r '.root_token')"
    [[ -n "$unseal_key" && -n "$root_token" ]] || die "vault operator init did not return keys"

    echo "Unsealing Vault..."
    v vault operator unseal "$unseal_key"
  else
    echo "Vault already initialized."
    if [[ -f "$CREDS_FILE" ]]; then
      echo "Loading credentials from ${CREDS_FILE}"
      unseal_key="$(jq -r '.unsealKey // empty' "$CREDS_FILE")"
      root_token="$(jq -r '.rootToken // empty' "$CREDS_FILE")"
    fi

    local sealed
    sealed="$(v vault status -format=json 2>/dev/null | jq -r '.sealed // true')"
    if [[ "$sealed" == "true" ]]; then
      [[ -n "$unseal_key" ]] || die "Vault is sealed and ${CREDS_FILE} is missing unsealKey. Restore backup or reset the vault_data volume (data loss)."
      echo "Unsealing Vault..."
      v vault operator unseal "$unseal_key"
    fi

    [[ -n "$root_token" ]] || die "root token missing. Add rootToken to ${CREDS_FILE} or re-initialize Vault."
  fi

  echo "Enabling KV v2 secrets engine at kv/ (if not already enabled)..."
  vt "$root_token" vault secrets enable -version=2 -path=kv kv 2>/dev/null || true

  echo "Writing c2pa-policy..."
  vt_stdin "$root_token" vault policy write c2pa-policy - <<'POL'
# OVE C2PA signing keys (KV v2)
path "kv/data/ove/config/C2PA_*" {
  capabilities = ["create", "read", "update", "delete", "list"]
}
path "kv/metadata/ove/config/*" {
  capabilities = ["list", "read", "delete"]
}
POL

  local priv_name="C2PA_PRIVATE_KEY_${KEY_ID}"
  local cert_name="C2PA_CERTIFICATE_${KEY_ID}"

  echo "Seeding test signing material (KEY_ID=${KEY_ID})..."
  docker cp "$KEY_FILE" "${VAULT_CONTAINER}:/tmp/ove-private.pem"
  docker cp "$CERT_FILE" "${VAULT_CONTAINER}:/tmp/ove-cert.pem"
  vt "$root_token" vault kv put "kv/ove/config/${priv_name}" "value=@/tmp/ove-private.pem"
  vt "$root_token" vault kv put "kv/ove/config/${cert_name}" "value=@/tmp/ove-cert.pem"
  docker exec "$VAULT_CONTAINER" rm -f /tmp/ove-private.pem /tmp/ove-cert.pem 2>/dev/null || true

  echo "Saving credentials to ${CREDS_FILE} (mode 600)..."
  jq -n \
    --arg uk "$unseal_key" \
    --arg rt "$root_token" \
    --arg kid "$KEY_ID" \
    '{unsealKey: $uk, rootToken: $rt, vaultKeyId: $kid}' >"${CREDS_FILE}.tmp"
  mv "${CREDS_FILE}.tmp" "$CREDS_FILE"
  chmod 600 "$CREDS_FILE"

  echo ""
  echo "Done."
  echo "Set on the engine service (.env):"
  echo "  VAULT_ADDR=http://vault:8200"
  echo "  VAULT_TOKEN=${root_token}"
  echo "  VAULT_KEY_ID=${KEY_ID}"
  echo ""
  echo "Backup ${CREDS_FILE} securely (root token + unseal key)."
}

main "$@"
