# C2PA Certificate Provisioning for Testing

## Overview

This guide explains how to provision test certificates from SSL.com for C2PA conformance testing.

**Purpose**: Automate certificate enrollment (O.1 requirement) with secure key storage (O.2 requirement).

## Prerequisites

1. **SSL.com API Key**: Get from https://api.c2patool.io
2. **HashiCorp Vault**: Running at `http://localhost:8200`
3. **Vault Token**: Set `VAULT_TOKEN` environment variable
4. **OpenSSL**: Required for CSR generation

## Quick Start

### Option 1: Automated Provisioning (Recommended)

```bash
# Set API key
export SSL_COM_API_KEY="your-api-key-here"
export VAULT_TOKEN="your-vault-token"

# Provision certificate (uses .ove-conformance.json for DN)
npm run conformance:provision-cert -- --api-key=$SSL_COM_API_KEY

# Certificate will be stored in Vault at:
# - kv/ove/config/C2PA_PRIVATE_KEY_test-cert
# - kv/ove/config/C2PA_CERTIFICATE_test-cert
```

### Option 2: Manual Provisioning

#### Step 1: Generate Key Pair

```bash
# Generate ECDSA P-256 key (ES256 algorithm)
openssl ecparam -name prime256v1 -genkey -noout -out private_key.pem

# Convert to PKCS#8 format
openssl pkcs8 -topk8 -nocrypt -in private_key.pem -out private_key.pk8.pem
```

#### Step 2: Create CSR

```bash
# Create Certificate Signing Request
openssl req -new -key private_key.pk8.pem -out request.csr \
  -subj "/C=US/O=Your Company/CN=Your Product C2PA Generator"
```

#### Step 3: Request Certificate from SSL.com

```bash
# Extract CSR as single line (for JSON)
CSR=$(cat request.csr | tr -d '\n')

# Request certificate
curl --location 'https://api.c2patool.io/api/v1/certificate-requests' \
  --header 'Content-Type: application/json' \
  --header "Authorization: Bearer $SSL_COM_API_KEY" \
  --data "{
    \"certificate_profile_id\": \"764b6cdd-1c1b-4a46-9967-22a112a0b390\",
    \"certificate_signing_request\": \"$CSR\",
    \"conforming_product_id\": \"21a5cca2-b9fe-4091-8a98-a1b59c5bae95\",
    \"experimental\": {
      \"CN\": \"Your Product C2PA Generator\",
      \"O\": \"Your Company\",
      \"C\": \"US\"
    }
  }" > certificate-response.json
```

#### Step 4: Store in Vault

```bash
# Store private key (encrypted)
npm run conformance:encrypt-key -- \
  --input private_key.pk8.pem \
  --output certs/private_key.encrypted.json

# Extract certificate from response
cat certificate-response.json | jq -r '.certificate' > certificate.pem

# Store in Vault
vault kv put kv/ove/config/C2PA_PRIVATE_KEY_test-cert \
  value="$(cat private_key.pk8.pem)"

vault kv put kv/ove/config/C2PA_CERTIFICATE_test-cert \
  value="$(cat certificate.pem)"
```

## SSL.com API Configuration

### Certificate Profiles

**Test Profile** (for development):
- Profile ID: `764b6cdd-1c1b-4a46-9967-22a112a0b390`
- Product ID: `21a5cca2-b9fe-4091-8a98-a1b59c5bae95`
- Validity: 1 year
- Type: C2PA Claim Signing (Level 1)

**Production Profile** (for conformance submission):
- Contact SSL.com for production profile IDs
- Must be on C2PA Trust List
- Annual cost: ~$200-500

### API Endpoints

- **Base URL**: `https://api.c2patool.io/api/v1`
- **Certificate Requests**: `POST /certificate-requests`
- **Documentation**: https://api.c2patool.io/docs

## Distinguished Name (DN) Fields

Per [C2PA Certificate Policy](https://github.com/c2pa-org/conformance-public/blob/main/docs/current/C2PA%20Certificate%20Policy.pdf):

| Field | OID | Required | Description |
|-------|-----|----------|-------------|
| **C** | 2.5.4.6 | Yes | Two-letter country code (ISO 3166-1) |
| **O** | 2.5.4.10 | Yes | Legal organization name |
| **CN** | 2.5.4.3 | Yes | Product name/model |
| **OU** | 2.5.4.11 | No | Organizational unit |

## Certificate Validation

Verify your certificate meets C2PA requirements:

```bash
# Check certificate details
openssl x509 -in certificate.pem -text -noout

# Verify key matches certificate
openssl x509 -in certificate.pem -pubkey -noout > public.pem
openssl pkey -in private_key.pk8.pem -pubout > public-from-key.pem
diff public.pem public-from-key.pem
```

### Required X.509 Extensions

Per [claimSigningLeaf.al1.cert.schema.json](https://github.com/c2pa-org/conformance-public/blob/main/docs/current/schemas/cert-profiles/claimSigningLeaf.al1.cert.schema.json):

- **Key Usage** (OID 2.5.29.15, critical=true)
  - digitalSignature = true
  - contentCommitment = true
  
- **Extended Key Usage** (OID 2.5.29.37, critical=false)
  - c2pa-kp-claimSigning (1.3.6.1.4.1.62558.2.1)
  
- **C2PA Assurance Level** (OID 1.3.6.1.4.1.62558.3)
  - Value: 1.3.6.1.4.1.62558.3.10 (Level 1)
  
- **C2PA CPL Record** (OID 1.3.6.1.4.1.62558.4)
  - 36-character UUID

## Testing the Certificate

```bash
# Test signing with new certificate
cd packages/ove-c2pa
pnpm vitest run src/__tests__/credential-verification.test.ts

# Or test with OVEngine
npm run test:integration
```

## Security Notes

### Key Storage (O.2 Compliance)

**Level 1** (Current):
- Keys stored in HashiCorp Vault KV engine
- Encrypted at rest by Vault (AES-256-GCM)
- Access controlled by Vault policies
- ✅ Meets Level 1 requirements

**Level 2** (Future):
- Use Vault Transit engine for signing
- Keys never leave Vault
- Hardware-backed signing

### Certificate Rotation

**When to Rotate**:
- 30 days before expiry (warning)
- Annual rotation recommended
- After key compromise (immediate)

**How to Rotate**:
1. Generate new key pair
2. Request new certificate
3. Store with versioned key ID (e.g., `test-cert-v2`)
4. Update application config
5. Keep old key for verification of existing signatures

## Troubleshooting

### "CSR generation failed"
- Ensure OpenSSL is installed: `openssl version`
- Check key format: `openssl pkey -in private_key.pem -text -noout`

### "SSL.com API error: 401"
- Verify API key is correct
- Check API key has certificate request permissions

### "Vault connection failed"
- Ensure Vault is running: `vault status`
- Verify VAULT_TOKEN is set
- Check Vault address: `echo $VAULT_ADDR`

## References

- **SSL.com API**: https://api.c2patool.io
- **C2PA OID Registry**: https://github.com/c2pa-org/conformance-public/blob/main/docs/current/schemas/mib/oid.txt
- **Certificate Schemas**: https://github.com/c2pa-org/conformance-public/tree/main/docs/current/schemas/cert-profiles
- **Trust List**: https://github.com/c2pa-org/conformance-public/tree/main/trust-list

---

*This process is automated by Open Verifiable Engine for faster C2PA conformance.*

