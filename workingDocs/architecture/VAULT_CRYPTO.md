# Vault Crypto & Key Management

**Goal:** All cryptographic keys (encryption + signing) must originate from HashiCorp Vault. Environment variables for keys are restricted to development environments only.

## Architecture

*   **Service:** New internal service `vault` (HashiCorp Vault server).
*   **Package:** `@ove/crypto-key-manager`
    *   Exposes a `KeyManager` interface.
    *   **Implementations:**
        *   `VaultKeyManager`: Production implementation using Vault Transit + KV engines.
        *   `EnvKeyManager`: Development/Test implementation using environment variables.

## Vault Layout

*   `transit/keys/ove-content-signing`: Ed25519 / ECDSA key for VCs/C2PA.
*   `transit/keys/ove-metadata-encryption`: AES-256 key.
*   `kv/data/ov/app-config`: Miscellaneous secrets.

## Interfaces

```typescript
// packages/ove-crypto/src/key-manager.ts
export interface KeyManager {
  getSymmetricKey(alias: string): Promise<Buffer>;
  sign(alias: string, data: Buffer): Promise<Buffer>;
}
```

## Implementations

### Vault Key Manager

```typescript
// packages/ove-crypto/src/vault-key-manager.ts
import Vault from 'node-vault';

export class VaultKeyManager implements KeyManager {
  private client: any;

  constructor(opts: { endpoint: string; token: string }) {
    this.client = Vault({
      apiVersion: 'v1',
      endpoint: opts.endpoint,
      token: opts.token,
    });
  }

  async getSymmetricKey(alias: string): Promise<Buffer> {
    // Read from KV engine
    const secret = await this.client.read(`kv/data/ove/keys/${alias}`);
    const value = secret.data.data.value; // base64 string
    return Buffer.from(value, 'base64');
  }

  async sign(alias: string, data: Buffer): Promise<Buffer> {
    // Use Transit engine for signing
    const res = await this.client.write(`transit/sign/${alias}`, {
      input: data.toString('base64'),
    });
    // Format: "vault:v1:..." -> strip prefix & decode
    const sigB64 = res.data.signature.split(':').pop();
    return Buffer.from(sigB64!, 'base64');
  }
}
```

### Production Safeguards

To mitigate **SEC-02 (Ephemeral Keys)** and **SEC-01 (Env Var Keys)**:

```typescript
export function assertKeyManagerSafe(keyManagerType: 'vault' | 'env', env: string) {
  const isProd = env === 'production';
  if (isProd && keyManagerType === 'env') {
    throw new Error('SEC-02: Env-based ephemeral keys not allowed in production.');
  }
}
```

## Migration Plan

1.  **Phase 1:** Introduce `KeyManager` interface and `EnvKeyManager`. Refactor `EncryptionService` and `LocalSigner` to use it.
2.  **Phase 2:** Implement `VaultKeyManager`.
3.  **Phase 3:** Deploy Vault in cluster and switch production config.

