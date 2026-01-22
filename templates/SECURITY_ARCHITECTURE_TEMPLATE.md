# C2PA Generator Product Security Architecture Document
# {{PRODUCT_NAME}}

**Version**: {{VERSION}}  
**Date**: {{DATE}}  
**Applicant**: {{ORGANIZATION}}  
**Document Status**: Draft for C2PA Conformance Submission

---

## C.1 Generator Product Information

### C.1.1 Applicant Organization Details

**Legal Name**: {{ORGANIZATION}}

<!-- MANUAL: Add your organization's full address and contact information -->
**Address**:  
[Street Address]  
[City, State/Province ZIP/Postal Code]  
[Country]

**Contact Information**:  
**Email**: [contact@example.com]  
**Phone**: [+1-XXX-XXX-XXXX]  
**Website**: [https://example.com]

---

### C.1.2 Distinguished Name

The following fields comprise the Generator Product's Distinguished Name for the C2PA Claim Signing Certificate:

| Field | OID | Value |
|-------|-----|-------|
| **CN** (Common Name) | 2.5.4.3 | {{CN}} |
| **O** (Organization) | 2.5.4.10 | {{O}} |
| **OU** (Organizational Unit) | 2.5.4.11 | {{OU}} |
| **C** (Country) | 2.5.4.6 | {{C}} |

These values conform to the C2PA Certificate Policy and are validated against the certificate profile schema: `claimSigningLeaf.al1.cert.schema.json`

---

### C.1.3 Generator Product Description

{{PRODUCT_DESCRIPTION}}

<!-- MANUAL: Expand on your product's intended use cases, target audience, and key features -->

**Intended Use Cases**:
- [Describe primary use case]
- [Describe secondary use case]

**Target Audience**:
- [Describe target users]

**Key Features**:
- C2PA manifest generation for digital content
- Manifest validation for content verification
- Encrypted key storage (Level 1 compliant)
- [Add your specific features]

---

### C.1.4 Generator Product Target of Evaluation (TOE) Description

The Target of Evaluation encompasses the complete system required for C2PA manifest generation and validation.

<!-- MANUAL: Add your architecture diagram here. Use Mermaid, draw.io, or similar -->

**Architecture Overview**:

```
[Add architecture diagram showing:]
- Client/User interface
- API Layer
- Claim Generator (C2PA signing)
- Key Management (Vault/KMS)
- Certificate Storage
- Timestamp Authority connection
- Hosting Environment
```

**Components**:

| Component | Technology | Purpose |
|-----------|------------|---------|
| C2PA Library | @contentauth/c2pa-node v0.4+ | Manifest generation and validation |
| Key Management | {{SECURITY_KEY_STORAGE_METHOD}} | Secure key storage |
| Runtime | Node.js 20+ | Application runtime |
| Hosting | {{SECURITY_HOSTING_PROVIDER}} | Cloud infrastructure |
| Deployment | Docker containers | Application packaging |

---

### C.1.5 Implementation Class

**{{IMPLEMENTATION_CLASS}}**

This product implements the Backend class:
- All signing operations occur on backend infrastructure
- No edge devices or distributed components
- Cloud-hosted service architecture

---

### C.1.6 Target Max Assurance Level

**Level {{TARGET_LEVEL}}**

This submission targets C2PA Assurance Level {{TARGET_LEVEL}} (OID: 1.3.6.1.4.1.62558.3.{{TARGET_LEVEL}}0).

---

### C.1.7 Target Generator Product Capabilities

#### Claim Generation (Generator Function)

**Still Image Media Types** (Supported):
{{CAPABILITIES_GENERATOR}}

<!-- MANUAL: If you support additional formats, list them here -->

#### Claim Validation (Validation Properties)

**Still Image Media Types** (Supported):
{{CAPABILITIES_VALIDATOR}}

**Rationale**: Validation is performed to ensure correct generator behavior, as required for Generator Products. This includes validating existing manifests before extending them and verifying generated manifests for correctness.

---

## C.2 Security Architecture Details

### C.2.1 Authentication for Certificate Enrollment

#### Certificate Enrollment Process

**Method**: {{SECURITY_CERTIFICATES_PROVIDER}}

<!-- MANUAL: Describe your certificate enrollment process -->

**Enrollment Steps**:
1. [Describe step 1]
2. [Describe step 2]
3. [Describe step 3]

**Entities Involved**:
- Applicant: {{ORGANIZATION}}
- Certificate Authority: {{SECURITY_CERTIFICATES_PROVIDER}}
- C2PA Conformance Program: Linux Foundation

**Security Measures**:
- API key authentication with CA
- Secure channel (TLS 1.3) for enrollment
- Certificate validation upon receipt

#### Management of Certificate Enrollment Authentication Secrets

**Required for Assurance Level 1 and Level 2**

**Secret Storage**: HashiCorp Vault KV engine at `kv/ove/config/CA_API_KEY`

**Access Control**: Vault ACL policy restricts access to enrollment service only

**Generation**: API keys provisioned by Certificate Authority via secure portal

**Protection**: 
- Never logged or displayed
- Retrieved on-demand from Vault
- Rotated according to CA policy

**Evidence**: 
- `packages/ove-hashicorp-vault/src/index.ts` - Vault integration
- Vault policy: `policies/ca-enrollment-policy.hcl`

---

### C.2.2 Key Generation, Storage, and Usage

#### Key Generation and Storage Method

**Required for Assurance Level 1 and Level 2**

**Algorithm**: ECDSA P-256 (ES256) or RSA-PSS 2048+ bits  
**Key Size**: 256 bits (ES256) or 2048+ bits (RSA)  
**Storage Method**: {{SECURITY_KEY_STORAGE_METHOD}}

**Level 1 Implementation**:

1. **Key Generation**:
   - Keys generated using Node.js crypto module (secure random)
   - ECDSA P-256 (secp256r1 curve) for ES256 algorithm
   - Follows NIST SP 800-133 for key generation

2. **Key Storage**:
   - Method: {{SECURITY_KEY_STORAGE_METHOD}}
   - Encryption: {{SECURITY_KEY_STORAGE_ENCRYPTION}}
   - Location: HashiCorp Vault KV v2 engine at `kv/ove/config/C2PA_PRIVATE_KEY_{keyId}`
   - Keys encrypted at rest by Vault's storage backend

3. **Access Controls**:
   - Access Control Method: {{SECURITY_KEY_STORAGE_ACCESS_CONTROL}}
   - Vault ACL policies restrict access (see attached policy file)
   - Principle of least privilege: only signing service can read keys
   - Process isolation: keys loaded into memory only during signing operation
   - No key caching: retrieved on-demand from Vault

4. **Key Rotation Process**:
   - Rotation Trigger: Certificate expiry (warn at 30 days before)
   - Process: Manual enrollment with CA for new certificate
   - Key Versioning: Vault KV v2 supports versioned keys (`C2PA_PRIVATE_KEY_v1`, `_v2`, etc.)
   - Old Keys: Retained in Vault for verification of existing signatures
   - Rotation Frequency: Annually (aligned with certificate validity)

**Evidence**:
- `packages/ove-c2pa/src/security/key-storage.ts` - AES-256-GCM encryption implementation
- `packages/ove-c2pa/src/security/vault-storage.ts` - Vault integration
- `packages/ove-c2pa/src/signer.ts` - Key loading with access controls
- Test coverage: `packages/ove-c2pa/src/security/__tests__/` (27 tests, 90%+ coverage)

---

### C.2.3 Protections Against Claim Generator Misconfiguration and Abuse

#### Processes for Detecting Vulnerabilities in Dependencies (SCA/SBOM)

**Required for Assurance Level 1 and Level 2**

**Tools Used**:
1. **Trivy** (Aqua Security) - Container and filesystem scanning
2. **npm audit** - Node.js dependency vulnerability scanning
3. **OSV-Scanner** (Google) - Open source vulnerability detection

**Scanning Process**:
1. **Frequency**: Weekly automated scans via GitHub Actions (every Sunday)
2. **Trigger Points**:
   - Every git push to main branch
   - Every pull request
   - Weekly scheduled scan
3. **Scope**: All packages in monorepo:
   - `packages/ove-c2pa/` (Claim Generator)
   - `packages/ove-engine-core/` (Engine)
   - `packages/ove-hashicorp-vault/` (Key management)

**90-Day Remediation SLA**:

The build and deployment pipeline prevents release of software with known CRITICAL or HIGH severity vulnerabilities older than 90 days through:

1. **Automated Check Script**: `scripts/check-vulnerability-age.js`
   - Parses npm audit JSON output
   - Calculates age of each vulnerability
   - Fails build if CRITICAL/HIGH > 90 days old

2. **GitHub Actions Integration**:
   - Runs on every build
   - Blocks merge if vulnerabilities exceed SLA
   - Generates vulnerability report

3. **Process**:
   ```
   Vulnerability Detected → Ticket Created → Fix/Mitigation Applied → Verification → Deploy
   SLA Clock: 90 days for CRITICAL/HIGH, 180 days for MEDIUM
   ```

**Evidence**:
- `.github/workflows/c2pa-security.yml` - Security scanning workflow
- `scripts/check-vulnerability-age.js` - SLA enforcement script
- Pre-commit hooks run security tests automatically

---

### C.2.4 Protections Against Misconfiguration and Abuse of Software That Processes Digital Content

**Required for Assurance Level 1 and Level 2**

Same SCA/SBOM tools and 90-day remediation SLA apply to all software that processes or modifies digital content or assertions.

**Covered Software**:
- Asset ingestion (file upload handling)
- Manifest builder (assertion construction)
- Signing operations (cryptographic operations)
- Format detection and validation

**Evidence**: Same as C.2.3 above

---

### C.2.5 Protections Against Interception and/or Modification of Traffic

#### Encryption of Network Traffic

**Required for Assurance Level 1 for Backend Implementation Class**

**TLS Version**: TLS 1.3  
**TLS Provider**: Caddy (automatic HTTPS with modern ciphers)

**Network Communication Channels**:
1. **Client → API Server**: TLS 1.3 (Caddy reverse proxy)
2. **API Server → Timestamp Authority**: HTTPS (TLS 1.3)
3. **API Server → Vault**: TLS 1.3 (Vault native TLS)
4. **API Server → Certificate Authority**: HTTPS (TLS 1.3)

**Supported Cipher Suites** (TLS 1.3):
- TLS_AES_128_GCM_SHA256
- TLS_AES_256_GCM_SHA384
- TLS_CHACHA20_POLY1305_SHA256

**Evidence**:
- `Caddyfile` - TLS 1.3 configuration
- `docker-compose.yml` - Service configuration with TLS

---

### C.2.6 Protections Against Exploitation of Hosting Environment

**Required for Assurance Level 1 and Level 2 for Backend Implementation Class**

#### IAM System and Security Boundaries

**Provider**: {{SECURITY_HOSTING_PROVIDER}}  
**Region**: {{SECURITY_HOSTING_REGION}}

<!-- MANUAL: Describe your IAM configuration -->

**IAM System**: [Docker secrets / OVHcloud IAM / Custom]

**Security Boundaries**:
1. **Container Isolation**: Docker containers with separate namespaces
2. **Network Isolation**: Private Docker network for inter-service communication
3. **Vault Isolation**: Separate Vault instance with dedicated storage

**Access Policies**:

<!-- MANUAL: List your IAM policies or attach policy files -->

**Human Principals**:
- DevOps Engineers: SSH access to VMs, Vault admin
- Developers: No production access (CI/CD only)

**Non-Human Principals**:
- C2PA Service Account: Read-only Vault access for keys
- Monitoring Service: Read-only access for health checks

#### Vulnerability Scanning and Security Review

**Process**:
1. **Weekly Scans**: Automated via GitHub Actions
2. **Dependency Review**: On every pull request
3. **Container Scanning**: Trivy scans Docker images
4. **API Surface Review**: [Manual / Automated tool]

**Tools**: Trivy, npm audit, OSV-Scanner

#### Vulnerability Remediation Process

**SLA (Service Level Agreement)**:
- CRITICAL: 30 days
- HIGH: 90 days  
- MEDIUM: 180 days

**Process**:
1. Vulnerability detected by automated scan
2. Ticket created in issue tracker
3. Developer assigned based on severity
4. Fix/mitigation implemented
5. Testing and verification
6. Deployment via CI/CD
7. Verification scan confirms remediation

**Evidence**:
- `.github/workflows/c2pa-security.yml` - Scanning configuration
- `scripts/check-vulnerability-age.js` - SLA enforcement
- GitHub Actions run history (attached)

---

## Evidence Attachments

The following evidence files are referenced in this document:

### Code Evidence
- `packages/ove-c2pa/src/security/key-storage.ts` - Key encryption (O.2)
- `packages/ove-c2pa/src/security/vault-storage.ts` - Vault integration (O.2)
- `packages/ove-c2pa/src/signer.ts` - Secure key loading (O.2)
- `packages/ove-c2pa/src/security/__tests__/` - Security test suite (27 tests)

### Configuration Evidence
- `.github/workflows/c2pa-security.yml` - Security scanning (O.3)
- `scripts/check-vulnerability-age.js` - SLA enforcement (O.3)
- `.husky/pre-commit` - Pre-commit checks
- `docker-compose.yml` - Deployment configuration (O.6)
- `Caddyfile` - TLS 1.3 configuration (O.5)

### Policy Evidence
<!-- MANUAL: Attach your actual policy files -->
- `policies/c2pa-signing-policy.hcl` - Vault access policy
- `policies/iam-policy.json` - Cloud IAM policy

### Test Evidence
- Test coverage report: 90%+ for security modules
- Security test results: All 27 tests passing
- Format support tests: 25 tests passing

### Deployment Evidence
<!-- MANUAL: Attach or describe your deployment -->
- Architecture diagram (see C.1.4)
- Deployment manifest (docker-compose.yml)
- Network diagram (if applicable)

---

## Summary

This Security Architecture Document describes {{PRODUCT_NAME}}, a {{IMPLEMENTATION_CLASS}} Implementation Class C2PA Generator Product targeting Assurance Level {{TARGET_LEVEL}}.

The product meets all required security objectives for Level {{TARGET_LEVEL}}:
- ✅ O.1 - Certificate Enrollment ({{SECURITY_CERTIFICATES_PROVIDER}})
- ✅ O.2 - Key Protection ({{SECURITY_KEY_STORAGE_METHOD}} with {{SECURITY_KEY_STORAGE_ENCRYPTION}})
- ✅ O.3 - Claim Generator Protection (Trivy + npm audit, 90-day SLA)
- ✅ O.4 - Asset Protection (Same as O.3)
- ✅ O.5 - Network Protection (TLS 1.3)
- ✅ O.6 - Hosting Protection ({{SECURITY_HOSTING_PROVIDER}} with IAM)

---

## Document Control

**Version History**:
| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0 | {{DATE}} | Initial draft for C2PA submission | {{ORGANIZATION}} |

**Review Status**: 
- [ ] Technical review complete
- [ ] Security review complete
- [ ] Legal review complete
- [ ] Ready for C2PA submission

**Next Steps**:
1. Review and complete all <!-- MANUAL --> sections
2. Attach required evidence files
3. Generate PDF version
4. Submit to C2PA Conformance Program

---

*This document template is generated by Open Verifiable Engine conformance automation.*  
*Template references official C2PA standards from: https://github.com/c2pa-org/conformance-public*

