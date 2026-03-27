# HashiCorp Vault — single-node file storage (Docker Compose)
# TLS is disabled on the listener; traffic stays on the internal Docker network.
# External HTTPS is provided by Caddy in front of the engine, not Vault.

storage "file" {
  path = "/vault/data"
}

listener "tcp" {
  address     = "0.0.0.0:8200"
  tls_disable = 1
}

disable_mlock = true
api_addr      = "http://127.0.0.1:8200"
ui            = true
