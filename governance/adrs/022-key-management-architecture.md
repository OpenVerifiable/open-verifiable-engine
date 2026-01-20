# ADR 022: Key Management Architecture

**Status**: Accepted  
**Date**: 2025-01-20  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine (OVE) requires secure key management for:
1. **Credential Signing**: Ed25519 keys for signing Verifiable Credentials (PoU credentials)
2. **Metadata Encryption**: AES-256 keys for encrypting sensitive metadata (EXIF, pHash)

Current implementation uses:
- **LocalSigner**: Uses SDK's KeyManager with ephemeral keys (development only)
- **EncryptionService**: Uses direct key injection from environment variables

Production requirements:
- **SEC-02**: No ephemeral keys in production
- **SEC-01**: No environment variable keys in production
- Keys should be managed by a Hardware Security Module (HSM) or Key Management Service (KMS)

## Decision

We integrate **HashiCorp Vault** into the SDK's existing key management infrastructure, providing a unified key management architecture that supports both local development and production Vault-backed operations.

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    SDK KeyManager                            │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         PlatformKeyManager Interface                  │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐ │  │
│  │  │ NodeKeyMgr   │  │ BrowserKeyMgr│  │ VaultKeyMgr │ │  │
│  │  │ (dev/test)   │  │ (browser)    │  │ (production) │ │  │
│  │  └──────────────┘  └──────────────┘  └─────────────┘ │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                          │
                          │
        ┌─────────────────┴─────────────────┐
        │                                     │
┌───────▼────────┐                  ┌─────────▼──────────┐
│  LocalSigner   │                  │   VaultSigner      │
│  (dev/test)    │                  │   (production)     │
└────────────────┘                  └───────────────────┘
```

### Implementation

#### 1. SDK Key Management Extensions

**VaultKeyManager Adapter** (`open-verifiable-id-sdk/src/core/key-management/adapters/vault-key-manager.ts`):
- Implements `PlatformKeyManager` interface
- Uses HashiCorp Vault Transit engine for asymmetric key operations (signing)
- Uses HashiCorp Vault KV engine for symmetric key storage (encryption)
- Keys never leave Vault (non-exportable)

**KeyManager Updates**:
- Supports `vault` configuration option in `KeyManagerOptions`
- Automatically selects `VaultKeyManager` when Vault config is provided
- Maintains backward compatibility with existing Node/Browser/ReactNative adapters

#### 2. Vault Layout

**Transit Engine** (for signing):
- `transit/keys/{keyId}`: Ed25519/ECDSA keys for credential signing
- Keys are non-exportable (security requirement)
- Supports key versioning and rotation

**KV Engine** (for encryption):
- `kv/data/ove/keys/{alias}`: AES-256 symmetric keys
- Stored as base64-encoded values
- Example: `kv/data/ove/keys/ove-metadata-encryption`

#### 3. OVE Integration

**VaultSigner** (`packages/ove-vc/src/vc-builder.ts`):
- Implements `ISigner` interface
- Uses SDK's `KeyManager` configured with Vault backend
- Signs credentials via Vault Transit engine
- Retrieves public keys for verification method construction

**EncryptionService Updates** (`packages/ove-engine-core/src/services/encryption.ts`):
- Supports `KeyManager` option in constructor
- Retrieves symmetric keys from Vault KV engine when KeyManager is provided
- Maintains backward compatibility with direct key injection

**LocalSigner** (unchanged):
- Continues to use SDK's KeyManager with local storage
- Enforces SEC-02: throws error in production if no key provided
- Development-only: allows ephemeral keys

### Configuration

#### Development (Local)
```typescript
import { KeyManager } from 'open-verifiable-id-sdk';

const keyManager = new KeyManager({
  platform: 'node',
  defaultAlgorithm: KeyAlgorithm.ED25519
});

const signer = new LocalSigner(); // Uses local KeyManager
```

#### Production (Vault)
```typescript
import { KeyManager } from 'open-verifiable-id-sdk';

const keyManager = new KeyManager({
  platform: 'node',
  vault: {
    endpoint: process.env.VAULT_ADDR || 'http://vault:8200',
    token: process.env.VAULT_TOKEN,
    mountPoint: {
      transit: 'transit',
      kv: 'kv'
    }
  }
});

const signer = new VaultSigner(keyManager, 'ove-content-signing');
```

### Production Safeguards

**SEC-02 Enforcement**:
- `LocalSigner` throws error in production if no key provided
- `EnvKeyManager` (if implemented) throws error in production
- Only `VaultKeyManager` is allowed in production

**Key Security**:
- Vault keys are non-exportable (cannot leave Vault)
- All signing operations happen inside Vault
- Symmetric keys retrieved on-demand (not cached)

## Consequences

### Positive:
- **Unified Architecture**: Single key management interface across dev and production
- **Security**: Keys never leave Vault in production
- **Backward Compatible**: Existing LocalSigner and EncryptionService continue to work
- **SDK Integration**: Leverages existing SDK key management infrastructure
- **Flexibility**: Easy to switch between local and Vault backends

### Negative:
- **Vault Dependency**: Production requires HashiCorp Vault infrastructure
- **Network Latency**: Vault operations add network round-trip time
- **Complexity**: Additional configuration and infrastructure management

### Migration Path

1. **Phase 1** (Current): LocalSigner with SDK KeyManager (development)
2. **Phase 2** (Implemented): VaultKeyManager added to SDK
3. **Phase 3** (Future): Deploy Vault in production cluster
4. **Phase 4** (Future): Switch production config to use VaultSigner

## Alternatives Considered

1. **Separate @ove/crypto-key-manager Package** (Rejected):
   - Would duplicate SDK's key management infrastructure
   - Creates maintenance burden and potential inconsistencies
   - User requested integration into SDK instead

2. **Direct Vault Integration in OVE** (Rejected):
   - Would bypass SDK's key management abstraction
   - Duplicates functionality already in SDK
   - Makes it harder to maintain consistency

3. **AWS KMS / Azure Key Vault** (Deferred):
   - Could be added as additional adapters in SDK
   - Vault chosen for open-source, self-hosted option
   - Future: Could add KMS adapters following same pattern

## References

- ADR-003: Encryption Strategy for Sensitive Metadata
- ADR-010: Dual Stack (Veramo + Credo)
- SECURITY.md: Security Policy and SEC-02 requirement
- `open-verifiable-id-sdk/src/core/key-management/`: SDK key management implementation
- `packages/ove-vc/src/vc-builder.ts`: Signer implementations
- `packages/ove-engine-core/src/services/encryption.ts`: Encryption service













