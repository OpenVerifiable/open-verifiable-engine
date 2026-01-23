# Target of Evaluation (TOE) Description
# {{PRODUCT_NAME}}

**Version**: {{VERSION}}  
**Date**: {{DATE}}  
**Organization**: {{ORGANIZATION}}  
**Implementation Class**: {{IMPLEMENTATION_CLASS}}

---

## 1. TOE Overview

The Target of Evaluation for {{PRODUCT_NAME}} encompasses the complete system required for C2PA manifest generation and validation.

**Scope**: Backend Implementation Class  
**Components**: Application layer, key management, certificate storage, network services  
**Security Boundary**: Docker container + cloud infrastructure

---

## 2. Architecture Diagram

<!-- MANUAL: Add your architecture diagram here -->
<!-- Use Mermaid, draw.io, or similar -->
<!-- Command to generate: npx mmdc -i architecture.mmd -o architecture.png -->

```mermaid
graph TD
    Client[Client/User] -->|HTTPS| API[API Server]
    API -->|Sign Request| Signer[C2PA Signer]
    API -->|Validate Request| Reader[C2PA Reader]
    Signer -->|Load Keys| Vault[HashiCorp Vault]
    Signer -->|Request Timestamp| TSA[Timestamp Authority]
    Signer -->|Embed Manifest| Asset[Asset with C2PA Manifest]
    Reader -->|Extract Manifest| Asset
    Reader -->|Verify Signature| TrustList[C2PA Trust List]
```

---

## 3. Component Descriptions

### 3.1 API Server (HTTP Interface)

**Technology**: Fastify (Node.js)  
**Purpose**: HTTP endpoints for file upload and C2PA operations  
**Security**: TLS 1.3 termination, input validation  

**Endpoints**:
- `POST /v1/sign` - Generator function
- `POST /v1/validate` - Validation properties
- `GET /health` - Service status

**Input Validation**:
- File size limits: 100MB maximum
- MIME type validation: Whitelist of supported formats
- Multipart form data parsing

### 3.2 C2PA Signer (Claim Generator)

**Technology**: @contentauth/c2pa-node v0.5.0  
**Purpose**: Create and sign C2PA manifests  
**Security**: Encrypted key access, secure signing

**Functions**:
- Manifest builder: Construct JSON manifest
- Asset processor: Sign and embed manifest
- Format handler: Support for {{CAPABILITIES_GENERATOR}}

**Signing Process**:
1. Load encrypted private key
2. Build manifest JSON
3. Sign with ECDSA/RSA algorithm
4. Request timestamp from TSA
5. Embed in asset (JUMBF format)

### 3.3 C2PA Reader (Validator)

**Technology**: @contentauth/c2pa-node v0.5.0  
**Purpose**: Extract and validate C2PA manifests  
**Security**: Signature verification, trust list validation

**Functions**:
- Manifest extraction: Read JUMBF data
- Signature validation: Verify cryptographic signatures
- Certificate chain validation: Check against C2PA Trust List
- Ingredient chain extraction: Parse content history

### 3.4 Key Management System

**Method**: {{SECURITY_KEY_STORAGE_METHOD}}  
**Encryption**: {{SECURITY_KEY_STORAGE_ENCRYPTION}}  
**Access Control**: {{SECURITY_KEY_STORAGE_ACCESS_CONTROL}}

**Components**:
- **For Vault**: HashiCorp Vault KV v2 engine
- **For File**: AES-256-GCM encrypted files with scrypt key derivation
- **Access**: Environment-based decryption or Vault policies

**Storage Paths** (Vault):
- Private keys: `kv/ove/config/C2PA_PRIVATE_KEY_{keyId}`
- Certificates: `kv/ove/config/C2PA_CERTIFICATE_{keyId}`

### 3.5 Certificate Storage

**Format**: X.509 PEM  
**Provider**: {{SECURITY_CERTIFICATES_PROVIDER}}  
**Storage**: File system or Vault

**Certificate Requirements**:
- Issued by CA on C2PA Trust List
- Contains c2pa-kp-claimSigning extended key usage (OID 1.3.6.1.4.1.62558.2.1)
- Contains C2PA Assurance Level extension (OID 1.3.6.1.4.1.62558.3)
- Valid for ≤366 days

### 3.6 Timestamp Authority (TSA)

**Protocol**: RFC 3161  
**Connection**: HTTPS (TLS 1.3)  
**Default**: FreeTSA.org (https://freetsa.org/tsr)  
**Purpose**: Provide trusted timestamps for manifests

---

## 4. Data Flow

### Signing Flow

```
1. Client uploads asset (HTTPS)
   ↓
2. API validates format and size
   ↓
3. Signer loads encrypted key from Vault/File
   ↓
4. Signer builds manifest JSON
   ↓
5. Signer signs manifest with private key
   ↓
6. TSA provides timestamp
   ↓
7. Manifest embedded in asset (JUMBF)
   ↓
8. Signed asset returned to client
```

### Validation Flow

```
1. Client uploads signed asset (HTTPS)
   ↓
2. Reader extracts manifest from JUMBF
   ↓
3. Reader verifies signature
   ↓
4. Reader validates certificate chain
   ↓
5. Reader checks C2PA Trust List
   ↓
6. Validation result returned to client
```

---

## 5. Security Boundaries

### Trust Boundary

**Inside Trust Boundary**:
- Docker container runtime
- Key management system (Vault or encrypted files)
- C2PA signing process
- Certificate storage

**Outside Trust Boundary**:
- Client applications
- Uploaded assets (untrusted until validated)
- External TSA
- External CA

### Security Perimeter

**Protected**:
- Private signing keys (encrypted at rest, access controlled)
- API server (TLS 1.3)
- Internal service communication

**Monitored**:
- File uploads (size and format validation)
- Signing operations (logged)
- Certificate access (Vault audit logs)

---

## 6. Dependencies

### Core Dependencies

| Component | Version | Purpose |
|-----------|---------|---------|
| @contentauth/c2pa-node | v0.5.0 | C2PA implementation |
| Node.js | 20+ | Runtime |
| HashiCorp Vault | Latest | Key storage (optional) |
| Fastify | v5.7.0 | HTTP server |

### Security Dependencies

| Component | Purpose | Compliance |
|-----------|---------|------------|
| AES-256-GCM | Key encryption | NIST approved |
| scrypt | Key derivation | Memory-hard KDF |
| TLS 1.3 | Network security | O.5 requirement |
| Trivy | Vulnerability scanning | O.3 requirement |

---

## 7. Platform Requirements

### Hosting Environment

**Provider**: {{SECURITY_HOSTING_PROVIDER}}  
**Region**: {{SECURITY_HOSTING_REGION}}  
**Deployment**: Docker containers  
**OS**: Linux (container-based)

### System Resources

**Minimum**:
- CPU: 2 vCPU
- RAM: 2GB
- Storage: 10GB
- Network: 100Mbps

**Recommended**:
- CPU: 4 vCPU
- RAM: 4GB
- Storage: 50GB
- Network: 1Gbps

---

## 8. External Integrations

### Certificate Authority

**Provider**: {{SECURITY_CERTIFICATES_PROVIDER}}  
**Protocol**: HTTPS API  
**Purpose**: Certificate enrollment and management  
**Trust**: On C2PA Trust List

### Timestamp Authority

**Default**: FreeTSA.org  
**Protocol**: RFC 3161 over HTTPS  
**Purpose**: Trusted timestamps for manifests  
**Fallback**: Configurable TSA URL

### C2PA Trust List

**Source**: https://github.com/c2pa-org/conformance-public/tree/main/trust-list  
**Update Frequency**: As published by C2PA  
**Validation**: Certificate chain verification against trust list

---

## 9. Security Controls

### Access Control

**Key Access**:
- Method: {{SECURITY_KEY_STORAGE_ACCESS_CONTROL}}
- Principle: Least privilege
- Audit: Vault logs or file system logs

**Certificate Access**:
- Storage: Vault or file system
- Permissions: Read-only for signing service
- Rotation: Manual with versioning

### Network Security

**TLS Configuration**:
- Version: TLS 1.3 only
- Provider: Caddy (automatic cert management)
- Cipher suites: Modern, secure defaults

**Firewall**:
- Inbound: Port 443 (HTTPS) only
- Outbound: HTTPS to TSA and CA

---

## 10. Monitoring & Logging

<!-- MANUAL: Describe your monitoring setup -->

**Logging**:
- Application logs: JSON format
- Access logs: HTTP requests
- Security events: Key access, signing operations

**Monitoring**:
- Health checks: /health endpoint
- Metrics: [Describe if applicable]
- Alerts: [Describe if applicable]

---

## 11. Disaster Recovery

### Key Backup

**Backup Strategy**:
- Vault: Periodic vault snapshots
- Files: Encrypted key files backed up to secure storage

**Recovery Process**:
1. Restore Vault from snapshot, OR
2. Load encrypted key from backup file
3. Verify certificate is still valid
4. Test signing operation

### Certificate Expiry

**Warning**: 30 days before expiry  
**Process**: Request new certificate from CA  
**Versioning**: Store as new key ID (e.g., cert-v2)

---

## 12. Compliance Summary

This TOE implements C2PA Generator Product requirements:

- ✅ Claim generation: {{CAPABILITIES_GENERATOR}}
- ✅ Claim validation: {{CAPABILITIES_VALIDATOR}}
- ✅ Security: Level {{TARGET_LEVEL}} requirements met
- ✅ Backend class: Cloud-hosted service
- ✅ Certificates: From C2PA Trust List CA

**Target Assurance Level**: {{TARGET_LEVEL}}  
**Certificate Policy OID**: 1.3.6.1.4.1.62558.1.1  
**Assurance Level OID**: 1.3.6.1.4.1.62558.3.{{TARGET_LEVEL}}0

---

*This document is part of the C2PA Generator Product conformance submission.*  
*Auto-generated by Open Verifiable Engine conformance automation.*










