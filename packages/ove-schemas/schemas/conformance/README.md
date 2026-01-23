# C2PA Conformance Configuration Schema

Machine-readable configuration schema for C2PA Generator Product conformance automation.

## Official C2PA Standards References

This schema is designed to work with official C2PA standards from the [C2PA Conformance Program Public Repository](https://github.com/c2pa-org/conformance-public).

### Official Schemas Referenced

1. **Certificate Profiles** ([cert-profiles/](https://github.com/c2pa-org/conformance-public/tree/main/docs/current/schemas/cert-profiles))
   - `claimSigningLeaf.al1.cert.schema.json` - Assurance Level 1 certificate requirements
   - `claimSigningLeaf.al2.cert.schema.json` - Assurance Level 2 certificate requirements
   - Validates X.509 certificate structure for C2PA claim signing

2. **OID Registry** ([mib/oid.txt](https://github.com/c2pa-org/conformance-public/blob/main/docs/current/schemas/mib/oid.txt))
   - **1.3.6.1.4.1.62558** - C2PA root OID namespace
   - **1.3.6.1.4.1.62558.1.1** - C2PA Certificate Policy
   - **1.3.6.1.4.1.62558.2.1** - c2pa-kp-claimSigning (Key Usage)
   - **1.3.6.1.4.1.62558.3.10** - Assurance Level 1
   - **1.3.6.1.4.1.62558.3.20** - Assurance Level 2
   - **1.3.6.1.4.1.62558.4** - CPL Record ID

3. **Trust List** ([trust-list/](https://github.com/c2pa-org/conformance-public/tree/main/trust-list))
   - Approved Certificate Authorities
   - Timestamp Authorities (TSA)

## Usage

### 1. Create Configuration File

```bash
# Copy example config
cp .ove-conformance.example.json .ove-conformance.json

# Or use customer template
cp examples/customer-conformance-config.json .ove-conformance.json
```

### 2. Customize for Your Product

```json
{
  "product": {
    "name": "Your Product Name",
    "organization": "Your Company",
    "distinguishedName": {
      "cn": "Your Product C2PA Generator",
      "o": "Your Company Inc",
      "c": "US"
    }
  }
}
```

### 3. Validate Configuration

```bash
npm run conformance:validate-config
```

### 4. Generate Documentation

```bash
npm run conformance:generate-docs
```

## Distinguished Name (DN) Requirements

Per [C2PA Certificate Policy](https://github.com/c2pa-org/conformance-public/blob/main/docs/current/C2PA%20Certificate%20Policy.pdf) and certificate schemas, the DN must contain:

- **CN (Common Name)** - Required - Your product name
- **O (Organization)** - Required - Legal organization name
- **OU (Organizational Unit)** - Optional - Department/subdivision
- **C (Country)** - Required - Two-letter ISO 3166-1 alpha-2 code

These will appear in your C2PA claim signing certificate subject field.

## Assurance Levels

### Level 1 (OID: 1.3.6.1.4.1.62558.3.10)
- Encrypted key storage (AES-256-GCM)
- Access controls (Vault policies or file-based)
- Vulnerability scanning (90-day SLA)
- Cloud hosting with IAM

### Level 2 (OID: 1.3.6.1.4.1.62558.3.20) - Future
- Hardware-backed keys (Vault Transit, KMS)
- Platform attestation
- Enhanced monitoring (HIDS, network segmentation)
- Static analysis

## Certificate Requirements

Your certificate MUST include these X.509 v3 extensions (per [claimSigningLeaf.al1.cert.schema.json](https://github.com/c2pa-org/conformance-public/blob/main/docs/current/schemas/cert-profiles/claimSigningLeaf.al1.cert.schema.json)):

- **Key Usage** (OID 2.5.29.15, critical=true)
  - digitalSignature = true
  - contentCommitment = true
  - All others = false

- **Extended Key Usage** (OID 2.5.29.37, critical=false)
  - c2pa-kp-claimSigning (1.3.6.1.4.1.62558.2.1) - Required
  - id-kp-emailProtection (1.3.6.1.5.5.7.3.4) OR id-kp-documentSigning (1.2.840.113583.1.1.5) - Required

- **C2PA Assurance Level** (OID 1.3.6.1.4.1.62558.3, critical=false)
  - Value: 1.3.6.1.4.1.62558.3.10 (for Level 1)

- **C2PA CPL Record** (OID 1.3.6.1.4.1.62558.4, critical=false)
  - Value: 36-character UUID

- **Basic Constraints** (OID 2.5.29.19, critical=true)
  - cA = false

- **Subject/Authority Key Identifiers** (OIDs 2.5.29.14, 2.5.29.35)

## Certificate Authorities

Your certificate MUST come from a CA on the [C2PA Trust List](https://github.com/c2pa-org/conformance-public/tree/main/trust-list):

- SSL.com (recommended for automation)
- DigiCert
- GlobalSign
- Others listed in trust-list/

## Resources

- **Official Repository**: https://github.com/c2pa-org/conformance-public
- **Certificate Schemas**: https://github.com/c2pa-org/conformance-public/tree/main/docs/current/schemas/cert-profiles
- **OID Registry**: https://github.com/c2pa-org/conformance-public/blob/main/docs/current/schemas/mib/oid.txt
- **Conformance Docs**: https://github.com/c2pa-org/conformance-public/tree/main/docs/current
- **Trust List**: https://github.com/c2pa-org/conformance-public/tree/main/trust-list

## License

This schema is part of Open Verifiable Engine.
Official C2PA schemas are licensed under CC-BY-4.0 by C2PA.










