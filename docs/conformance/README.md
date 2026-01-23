# C2PA Conformance - Getting Started Guide

Welcome to Open Verifiable Engine's C2PA Level 1 conformance toolkit!

This guide will help you achieve C2PA Generator Product conformance in 2-3 weeks instead of 8-12 weeks.

---

## Quick Start (5 Steps)

### 1. Configure Your Product

```bash
# Copy example config
cp .ove-conformance.example.json .ove-conformance.json

# Edit with your details
nano .ove-conformance.json
```

Update:
- `product.name` - Your product name
- `product.organization` - Your company name
- `product.distinguishedName` - Your X.509 DN fields
- `implementation.capabilities` - Which formats you support

### 2. Provision Test Certificate

```bash
# Set SSL.com API key
export SSL_COM_API_KEY="your-api-key"

# Provision certificate (stores in Vault)
npm run conformance:provision-cert
```

This will:
- Generate ECDSA P-256 key pair
- Create Certificate Signing Request (CSR)
- Request certificate from SSL.com
- Store encrypted in HashiCorp Vault

### 3. Generate Documentation

```bash
# Auto-generate Security Architecture Document
npm run conformance:generate-docs

# Output: docs/SECURITY_ARCHITECTURE.md (80% complete)
```

### 4. Review & Complete

```bash
# Open generated doc
code docs/SECURITY_ARCHITECTURE.md

# Complete sections marked <!-- MANUAL: ... -->
# Add your specific details
```

### 5. Test & Submit

```bash
# Run conformance tests
npm test

# Package submission
npm run conformance:package

# Output: c2pa-submission.zip
```

Upload to: https://c2pa.org/conformance

---

## What You Get

### Production-Ready Code

- **@ove/c2pa**: C2PA signing + validation + security
- **@ove/engine-core**: OVEngine (storage-independent)
- **@ove/hashicorp-vault**: Vault integration for keys
- **@ove/schemas**: Configuration with official C2PA OIDs

### Security (Level 1 Compliant)

- ✅ **O.1**: Certificate enrollment automated
- ✅ **O.2**: Encrypted keys (AES-256-GCM + Vault)
- ✅ **O.3**: Security scanning (Trivy + 90-day SLA)
- ✅ **O.4-O.6**: Hosting security ready

### Automation (80% Auto-Generated)

- Template engine fills documentation
- Evidence collector scans code
- Docker Compose generator
- Security scanning workflow

### Test Coverage

- 82 tests, all passing
- 97.82% security coverage
- End-to-end signing proven
- Real credential validation

---

## Architecture

```
┌─────────────────────────────────────┐
│  Your Application                   │
│  └── Uses @ove/engine-core          │
└─────────────────┬───────────────────┘
                  │
┌─────────────────▼───────────────────┐
│  @ove/engine-core (OVEngine)        │
│  ├── sign()                         │
│  ├── validate()                     │
│  └── isSupported()                  │
└─────────────────┬───────────────────┘
                  │
┌─────────────────▼───────────────────┐
│  @ove/c2pa                          │
│  ├── C2paSigner                     │
│  ├── C2paReader                     │
│  ├── AssetProcessor                 │
│  └── Security (encrypted keys)      │
└─────────────────┬───────────────────┘
                  │
        ┌─────────┴─────────┐
        │                   │
┌───────▼────────┐  ┌──────▼──────────┐
│ HashiCorp      │  │ SSL.com         │
│ Vault          │  │ Certificates    │
│ (Key Storage)  │  │ (CA)            │
└────────────────┘  └─────────────────┘
```

---

## Key Concepts

### C2PA Generator Product

A Generator Product:
1. **Signs** digital content with C2PA manifests
2. **Validates** existing manifests (validation properties)
3. Meets **security requirements** (Level 1 or 2)
4. Uses **certificates** from C2PA Trust List CAs

### Implementation Classes

- **Edge**: On-device (phones, cameras)
- **Backend**: Cloud-hosted service ← **We target this**
- **Distributed**: Hybrid edge + backend

### Assurance Levels

- **Level 1**: Encrypted keys, vulnerability scanning, cloud hosting
- **Level 2**: Hardware-backed keys, attestation, enhanced monitoring

### Security Requirements (Level 1)

- **O.1**: Certificate Enrollment - Automated ✅
- **O.2**: Key Protection - Encrypted + Vault ✅
- **O.3**: Vulnerability Management - Scanning + SLA ✅
- **O.4**: Asset Protection - Same as O.3 ✅
- **O.5**: Network Security - TLS 1.3 ✅
- **O.6**: Hosting Security - Docker + IAM ✅

---

## Next Steps

### For OVE (Our Own Conformance)

1. ✅ Core implementation complete
2. Generate documentation
3. Deploy to OVHcloud
4. Submit to C2PA

### For Customers (Using OVE)

1. Install OVE: `npm install @openverifiable/c2pa`
2. Configure: Create `.ove-conformance.json`
3. Generate docs: `npm run conformance:generate-docs`
4. Deploy: Follow deployment guide
5. Submit: Package and send to C2PA

---

## Support & Resources

- **Official C2PA**: https://c2pa.org
- **Conformance Program**: https://github.com/c2pa-org/conformance-public
- **OVE Repository**: https://github.com/OpenVerifiable/open-verifiable-engine
- **Issues**: https://github.com/OpenVerifiable/open-verifiable-engine/issues
- **Discussions**: https://github.com/OpenVerifiable/open-verifiable-engine/discussions

---

## Timeline

**With OVE**: 2-3 weeks to conformance  
**Without OVE**: 8-12 weeks

**OVE saves you**: 6-10 weeks of implementation work!

---

*Open Verifiable Engine - Accelerating C2PA Conformance*










