# ADR 046: Production Key Management via HashiCorp Vault

**Status**: Accepted  
**Date**: 2026-01-10  
**Deciders**: Core Engineering Team, Security Team

## Context

C2PA Level 1 conformance requires:
1. **Encrypted Key Storage**: Claim signing keys must be encrypted at rest
2. **Least-Privilege Access**: Access controls to decrypted key material
3. **Key Rotation Capability**: Ability to rotate claim signing keys

Current implementation:
- **File-based keys**: Private keys stored as PEM files on filesystem
- **Development only**: `chmod 600` protection, LUKS encryption at OS level
- **No rotation**: Keys are static, rotation requires manual intervention
- **No access controls**: Any process with filesystem access can read keys

This approach is acceptable for development but **does not meet Level 1 production requirements** for:
- Encrypted storage with access controls
- Key rotation procedures
- Audit logging of key access

ADR-022 (Key Management Architecture) planned Vault integration but it is not yet implemented for C2PA signing keys.

## Decision

We will migrate C2PA claim signing key management from file-based storage to **HashiCorp Vault Transit engine** for production deployments, while maintaining file-based keys for development.

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    C2PA Signing Service                      │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         C2paSigner (packages/ove-c2pa/src/signer.ts) │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐ │  │
│  │  │ FileKeyStore │  │ VaultKeyStore│  │ EnvKeyStore │ │  │
│  │  │ (dev/test)   │  │ (production) │  │ (fallback)  │ │  │
│  │  └──────────────┘  └──────────────┘  └─────────────┘ │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                          │
                          │
        ┌─────────────────┴─────────────────┐
        │                                     │
┌───────▼────────┐                  ┌─────────▼──────────┐
│  Local Files   │                  │  HashiCorp Vault    │
│  (dev/test)    │                  │  Transit Engine     │
│                │                  │  (production)       │
└────────────────┘                  └───────────────────┘
```

### Implementation

#### 1. Vault Transit Engine Configuration

**Key Path**: `transit/keys/c2pa-claim-signing`
- **Key Type**: ECDSA P-256 (ES256 algorithm for C2PA)
- **Exportable**: `false` (keys never leave Vault)
- **Convergent Encryption**: `false` (deterministic signing not required)
- **Key Versioning**: Enabled (supports rotation)

**Access Policy**:
```hcl
path "transit/sign/c2pa-claim-signing" {
  capabilities = ["update"]
}

path "transit/keys/c2pa-claim-signing" {
  capabilities = ["read"]
}
```

#### 2. C2paSigner Updates

**New Configuration Option**:
```typescript
interface C2paSignerConfig {
  // Existing options
  certificatePath?: string;
  privateKeyPath?: string;
  
  // New Vault options
  vault?: {
    endpoint: string;
    token: string;
    keyPath: string; // e.g., "transit/keys/c2pa-claim-signing"
  };
}
```

**Key Store Abstraction**:
```typescript
interface KeyStore {
  sign(data: Buffer, algorithm: string): Promise<Buffer>;
  getPublicKey(): Promise<string>;
}

class FileKeyStore implements KeyStore { /* existing */ }
class VaultKeyStore implements KeyStore { /* new */ }
```

**Signing Flow**:
1. `C2paSigner.create()` checks for `vault` config
2. If Vault config present, use `VaultKeyStore`
3. If file paths present, use `FileKeyStore` (development)
4. Vault signing: `POST /v1/transit/sign/c2pa-claim-signing` with data hash
5. Vault returns signature, never exposes private key

#### 3. Key Rotation Procedure

**Manual Rotation** (via Vault CLI or API):
```bash
# Generate new key version
vault write transit/keys/c2pa-claim-signing/config \
  min_decryption_version=2 \
  min_encryption_version=2

# Old key version remains for existing signatures
# New signatures use version 2
```

**Automatic Rotation** (future):
- Scheduled rotation (e.g., every 90 days)
- Certificate renewal triggers key rotation
- Old key versions retained for signature verification

#### 4. Development vs. Production

**Development** (file-based):
```typescript
const signer = await C2paSigner.create({
  certificatePath: './certs/c2pa-cert.pem',
  privateKeyPath: './certs/c2pa-key.pem'
});
```

**Production** (Vault):
```typescript
const signer = await C2paSigner.create({
  vault: {
    endpoint: process.env.VAULT_ADDR || 'http://vault:8200',
    token: process.env.VAULT_TOKEN,
    keyPath: 'transit/keys/c2pa-claim-signing'
  }
});
```

### Migration Path

1. **Phase 1** (Current): File-based keys (development)
2. **Phase 2** (Week 3-4): Vault integration implemented
3. **Phase 3** (Week 5): Vault tested in staging
4. **Phase 4** (Week 6): Production Vault deployment
5. **Phase 5** (Week 7): File-based keys deprecated in production

## Rationale

### Why HashiCorp Vault (Not AWS KMS / Azure Key Vault)

1. **Open Source**: Self-hosted option, no vendor lock-in
2. **Transit Engine**: Purpose-built for signing operations
3. **Non-Exportable Keys**: Keys never leave Vault (security requirement)
4. **Key Versioning**: Built-in rotation support
5. **Access Policies**: Fine-grained ACLs for least-privilege

### Why Transit Engine (Not KV Engine)

1. **Signing Operations**: Transit engine designed for cryptographic operations
2. **Key Security**: Keys never exposed, only signatures returned
3. **Performance**: Optimized for signing operations
4. **Audit Logging**: Built-in audit trail for key access

### Alternatives Considered

1. **AWS KMS** (Deferred):
   - Vendor lock-in
   - Higher cost
   - Can be added as additional adapter later

2. **Azure Key Vault** (Deferred):
   - Vendor lock-in
   - Can be added as additional adapter later

3. **Hardware Security Module (HSM)** (Deferred to Level 2):
   - Higher cost and complexity
   - Not required for Level 1
   - Can be added for Level 2 conformance

## Consequences

### Positive
- **Security**: Keys never leave Vault, encrypted at rest
- **Access Controls**: Fine-grained ACLs for least-privilege
- **Key Rotation**: Built-in versioning and rotation support
- **Audit Trail**: Vault audit logs track all key access
- **Compliance**: Meets C2PA Level 1 requirements

### Negative
- **Vault Dependency**: Production requires Vault infrastructure
- **Network Latency**: Vault operations add network round-trip time
- **Complexity**: Additional configuration and infrastructure management
- **Cost**: Vault infrastructure and operational overhead

### Trade-offs
- **Simplicity vs. Security**: Trade file-based simplicity for Vault security
- **Development vs. Production**: Different key stores for different environments
- **Cost vs. Compliance**: Trade Vault cost for conformance requirements

## Implementation Notes

### Dependencies
- HashiCorp Vault 1.15+ (Transit engine)
- Vault token with Transit permissions
- Network access from signing service to Vault

### Blockers
- Vault infrastructure deployment (Week 3-4)
- Vault access policy configuration
- Certificate/key migration from files to Vault

### Risks
- **Vault Availability**: Single point of failure (mitigate with Vault HA)
- **Network Latency**: Signing operations slower (mitigate with connection pooling)
- **Key Migration**: Existing keys must be imported to Vault

## References

- ADR-022: Key Management Architecture
- ADR-045: C2PA Level 1 Conformance Execution Strategy
- C2PA Generator Product Security Requirements v0.1 (O.2: Signing Key Confidentiality)
- HashiCorp Vault Transit Engine: https://developer.hashicorp.com/vault/docs/secrets/transit
- `packages/ove-c2pa/src/signer.ts`: Current C2PA signing implementation


