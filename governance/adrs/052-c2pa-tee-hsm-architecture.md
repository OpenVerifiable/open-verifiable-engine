# ADR 052: C2PA Signing with TEE/HSM Architecture

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team, Security Team

## Context

C2PA Level 2 conformance requires hardware-backed attestation and key sequestering. Even for Level 1, production-grade C2PA signing requires secure key isolation to prevent key exfiltration and ensure signing integrity. Current file-based key management (development) does not meet production security requirements.

Security requirements:
1. **Key Isolation**: Private keys must never be exposed to application memory in plaintext
2. **Execution Attestation**: Signing operations should be verifiable (Level 2 requirement)
3. **Key Rotation**: Secure key rotation without service interruption
4. **Audit Trail**: All signing operations must be auditable

ADR-046 (Production Key Management) specifies HashiCorp Vault for Level 1. This ADR extends that for Level 2 requirements with TEE/HSM integration.

## Decision

We will implement a **TEE/HSM-backed C2PA signing architecture** for production deployments, with Enarx TEE for execution isolation and FIPS-certified HSM for key storage.

### 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│              C2PA Signing Service (Backend)                  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         C2paSigner (packages/ove-c2pa/src/signer.ts) │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐ │  │
│  │  │ FileKeyStore │  │ VaultKeyStore│  │ TEEKeyStore │ │  │
│  │  │ (dev/test)   │  │ (Level 1)    │  │ (Level 2)   │ │  │
│  │  └──────────────┘  └──────────────┘  └─────────────┘ │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                          │
                          │
        ┌─────────────────┴─────────────────┐
        │                                     │
┌───────▼────────┐                  ┌─────────▼──────────┐
│  HashiCorp     │                  │  Enarx TEE         │
│  Vault Transit │                  │  + HSM Backend     │
│  (Level 1)     │                  │  (Level 2)         │
└────────────────┘                  └────────────────────┘
```

### 2. TEE (Trusted Execution Environment) Deployment

**Technology:** Enarx TEE

**Purpose:**
- Isolate signing operations from host system
- Provide remote attestation capabilities (Level 2)
- Prevent key material exposure to application memory
- Enable verifiable execution integrity

**Deployment Model:**
- **Signing Service**: Rust-based C2PA signer deployed inside Enarx TEE
- **TEE Health Monitoring**: Continuous health checks via `enarx status`
- **Backup Nodes**: Multiple TEE nodes for high availability
- **Load Balancing**: Distribute signing requests across TEE nodes

**TEE Configuration:**
```toml
# enarx.toml
[workload]
name = "c2pa-signer"
entrypoint = "/usr/local/bin/c2pa-signer"

[attestation]
provider = "sgx"  # or "sev", "snp" depending on platform

[resources]
memory = "512M"
cpus = 2
```

### 3. HSM (Hardware Security Module) Integration

**Technology:** FIPS-certified HSM (e.g., SafeNet, AWS CloudHSM)

**Purpose:**
- Store signing keys in tamper-resistant hardware
- Perform cryptographic operations without key export
- Provide hardware-backed key rotation
- Meet Level 2 key sequestering requirements

**HSM Configuration:**
- **Key Storage**: Signing keys stored in HSM, never exported
- **Key Access**: TEE communicates with HSM via PKCS#11 or vendor API
- **Key Rotation**: HSM-native rotation with status list updates
- **Backup**: HSM backup/restore procedures for disaster recovery

**HSM Integration Pattern:**
```rust
// Rust signer inside TEE
use pkcs11::Context;

let hsm = Context::load("/usr/lib/libpkcs11.so")?;
let session = hsm.open_session(0, pkcs11::types::Flags::RW_SESSION)?;
hsm.login(session, pkcs11::types::UserType::USER, "pin")?;

// Sign using HSM key (key never leaves HSM)
let signature = hsm.sign(
    session,
    pkcs11::types::Mechanism::Ecdsa,
    key_handle,
    &hash
)?;
```

### 4. Key Isolation Mechanisms

**Level 1 (HashiCorp Vault):**
- Keys stored in Vault Transit engine
- Keys never exposed to application in plaintext
- Vault performs signing operations via Transit API
- Application receives signatures, never keys

**Level 2 (TEE + HSM):**
- Keys stored in HSM (hardware-backed)
- TEE provides execution isolation
- Keys never leave HSM (signing via PKCS#11)
- Remote attestation proves TEE integrity

**Key Access Flow (Level 2):**
```
1. Signing request → TEE
2. TEE authenticates to HSM
3. HSM performs signing (key never exported)
4. HSM returns signature to TEE
5. TEE returns signature to application
```

### 5. Security Boundaries

**TEE Boundary:**
- Signing service runs entirely within TEE
- No network access from TEE (except HSM communication)
- Minimal TEE image (only signing service + dependencies)
- TEE attestation verifies integrity before accepting requests

**HSM Boundary:**
- Keys stored in tamper-resistant hardware
- Keys cannot be exported (HSM enforces this)
- All cryptographic operations performed in HSM
- Audit logs of all HSM operations

**Network Isolation:**
- TEE nodes on isolated network segment
- HSM on dedicated network (separate from application)
- Mutual TLS between components
- No direct application → HSM communication

### 6. Key Rotation Strategy

**Quarterly Rotation:**
- New signing key generated in HSM
- Old key marked for deprecation (not immediately deleted)
- Key ID changes recorded in Cheqd status list (DLR)
- Gradual migration: new signatures use new key, old signatures remain valid

**Rotation Procedure:**
```bash
# 1. Generate new key in HSM
hsm-cli generate-key --key-id c2pa-signing-v2 --algorithm ECDSA-P256

# 2. Update status list with key transition
cheqd-cli update-status-list \
  --did did:cheqd:mainnet:... \
  --resource-id key-rotation-v2 \
  --status-list-entry key-id:c2pa-signing-v1:deprecated

# 3. Update signing service configuration
# 4. Monitor old key usage (should decrease to zero)
# 5. Archive old key (do not delete immediately)
```

### 7. Remote Attestation (Level 2)

**Attestation Flow:**
1. TEE generates attestation report (includes TEE measurements, code hash)
2. Attestation report verified by attestation service
3. Verified attestation presented to signing service
4. Signing service validates attestation before accepting requests

**Attestation Verification:**
```rust
// Verify TEE attestation
let attestation = verify_enarx_attestation(&attestation_report)?;

// Check TEE measurements match expected values
assert_eq!(attestation.measurements.code_hash, EXPECTED_CODE_HASH);
assert_eq!(attestation.measurements.config_hash, EXPECTED_CONFIG_HASH);

// Verify TEE is running expected signing service
assert_eq!(attestation.workload_name, "c2pa-signer");
```

### 8. Operational Procedures

**TEE Health Monitoring:**
```bash
# Check TEE status
enarx status

# Monitor signing service logs
journalctl -u c2pa-signer -f

# Check signing metrics
curl http://localhost:9090/metrics | grep c2pa_signature
```

**HSM Health Monitoring:**
```bash
# Check HSM status
hsm-cli status

# Monitor HSM operations
hsm-cli audit-log --tail

# Check key availability
hsm-cli list-keys
```

**Failover Procedures:**
- If TEE unavailable: Switch to backup TEE node via load balancer
- If HSM unavailable: Use backup HSM (if configured) or fail gracefully
- If both unavailable: Reject signing requests (do not fall back to insecure methods)

### 9. Integration with OVE

**Signer Abstraction:**
```typescript
// packages/ove-c2pa/src/signer.ts
interface KeyStore {
  sign(data: Buffer, algorithm: string): Promise<Buffer>;
}

class TEEKeyStore implements KeyStore {
  constructor(
    private teeEndpoint: string,
    private hsmConfig: HSMConfig
  ) {}

  async sign(data: Buffer, algorithm: string): Promise<Buffer> {
    // Send signing request to TEE
    // TEE communicates with HSM
    // Return signature
  }
}
```

**Configuration:**
```typescript
// Production configuration
const signer = await C2paSigner.create({
  keyStore: new TEEKeyStore(
    process.env.TEE_ENDPOINT!,
    {
      hsmEndpoint: process.env.HSM_ENDPOINT!,
      hsmSlot: process.env.HSM_SLOT!,
      keyId: process.env.SIGNING_KEY_ID!
    }
  ),
  certificate: await loadCertificate(process.env.CERT_PATH!)
});
```

## Rationale

### Why TEE + HSM (Not Just Vault)

1. **Level 2 Requirements**: Hardware-backed attestation required for Level 2
2. **Key Sequestering**: HSM ensures keys never leave hardware
3. **Execution Integrity**: TEE provides verifiable execution environment
4. **Regulatory Compliance**: Some industries require HSM-backed signing

### Why Enarx (Not Other TEEs)

1. **Open Source**: Enarx is open-source, avoiding vendor lock-in
2. **Multi-Platform**: Supports SGX, SEV, SNP (multiple TEE technologies)
3. **Rust Support**: Native Rust support for signing service
4. **Active Development**: Active project with community support

### Why This Architecture

1. **Progressive Enhancement**: Level 1 uses Vault, Level 2 adds TEE/HSM
2. **Flexibility**: Can deploy with or without TEE/HSM depending on requirements
3. **Security**: Maximum security for production signing operations
4. **Auditability**: Complete audit trail of all signing operations

## Consequences

### Positive

- **Maximum Security**: Hardware-backed key isolation and execution attestation
- **Level 2 Ready**: Architecture supports Level 2 conformance upgrade
- **Regulatory Compliance**: Meets highest security standards
- **Audit Trail**: Complete logging of all signing operations
- **High Availability**: Multiple TEE nodes and HSM backup support

### Negative

- **Operational Complexity**: TEE and HSM require specialized operational knowledge
- **Cost**: HSM hardware and TEE infrastructure add cost
- **Latency**: HSM operations may add latency to signing
- **Dependency**: Critical dependency on TEE and HSM availability

### Trade-offs

- **Security vs. Complexity**: Trading operational simplicity for maximum security
- **Cost vs. Assurance**: Trading infrastructure cost for higher assurance level

## Implementation Phases

### Phase 1: Vault Integration (Level 1)
- HashiCorp Vault Transit engine
- Encrypted key storage
- Key rotation procedures
- **Status**: Required for Level 1 (ADR-046)

### Phase 2: TEE Integration (Level 2 Preparation)
- Enarx TEE deployment
- TEE signing service
- Remote attestation setup
- **Status**: Optional for Level 1, required for Level 2

### Phase 3: HSM Integration (Level 2)
- HSM deployment and configuration
- PKCS#11 integration
- HSM-backed key rotation
- **Status**: Required for Level 2

## References

- ADR-046: Production Key Management with HashiCorp Vault (Level 1)
- ADR-045: C2PA Level 1 Conformance Execution Strategy
- ADR-049: PUT as C2PA Conforming Product Definition
- OriginVault ADR-0023: C2PA Integration Strategy (product workflow)
- C2PA Generator Product Security Requirements v0.1 (Level 2 requirements)
- Enarx Documentation: TEE deployment and attestation
- PKCS#11 Specification: HSM integration standard


