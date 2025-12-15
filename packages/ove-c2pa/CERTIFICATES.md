# Certificate Setup for C2PA Signing

## Overview

C2PA signing requires X.509 certificates and private keys. The key type requirements vary by file format:

- **Images, Videos, Audio**: EC (Elliptic Curve) or RSA keys supported
- **PDF**: **RSA-PSS keys required** (c2pie limitation)

## Obtaining Certificates from C2PA Tool API

### Prerequisites

1. Get an API key from https://api.c2patool.io/
2. Choose the appropriate profile:
   - **RSA C2PA Profile** (`6ba3b70c-38fe-44c3-803f-910c5873d1d6`) - Use this for PDF support
   - **ECC C2PA Profile** - For images/videos/audio only

### Step 1: Generate Private Key and CSR

```bash
# For PDF support, generate RSA-PSS key
openssl genpkey \
  -algorithm RSA-PSS \
  -pkeyopt rsa_keygen_bits:2048 \
  -pkeyopt rsa_pss_keygen_md:sha256 \
  -pkeyopt rsa_pss_keygen_mgf1_md:sha256 \
  -pkeyopt rsa_pss_keygen_saltlen:32 \
  -out private_key.pk8.pem

# Generate CSR
openssl req -new \
  -key private_key.pk8.pem \
  -out request.csr.pem \
  -subj "/C=US/O=YourOrg/CN=YourName"

# Extract CSR content
cat request.csr.pem
```

### Step 2: Request Certificate via API

```bash
curl --location 'https://api.c2patool.io/api/v1/certificate-requests' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer YOUR_API_KEY' \
  --data '{
    "certificate_profile_id": "6ba3b70c-38fe-44c3-803f-910c5873d1d6",
    "certificate_signing_request": "-----BEGIN CERTIFICATE REQUEST-----\nYOUR_CSR_CONTENT_HERE\n-----END CERTIFICATE REQUEST-----",
    "conforming_product_id": "YOUR_PRODUCT_UUID",
    "experimental": {
      "CN": "OriginVault",
      "O": "YourOrganization",
      "C": "US"
    }
  }'
```

### Step 3: Save Certificates

Save the downloaded files to:
```
packages/ove-c2pa/tests/fixtures/certs/
├── private_key.pk8.pem    # Your RSA private key
├── certificate.pem         # Certificate from API
└── request.csr.pem        # Your CSR (for reference)
```

### Step 4: Configure Environment (Optional)

For production, use environment variables instead of test fixture paths:

```bash
export OVE_C2PA_CERT_PATH=/path/to/your/certificate.pem
export OVE_C2PA_KEY_PATH=/path/to/your/private_key.pk8.pem
```

## Verifying Certificate Type

To verify your certificate has RSA keys:

```bash
# Check certificate
openssl x509 -in certificate.pem -noout -text | grep "Public Key Algorithm"
# Should show: rsassaPss or rsaEncryption

# Check private key
openssl pkey -in private_key.pk8.pem -text -noout | grep "Private-Key"
# Should show: RSA-PSS or RSA Private-Key: (2048 bit)
```

## Troubleshooting

### Error: "ECPrivateKey.sign() takes 2 positional arguments"

This means you're using EC keys for PDF signing. c2pie only supports RSA-PSS keys for PDFs.

**Solution**: Replace your certificates with RSA-PSS keys from the C2PA Tool API.

### Mixed Key Types

You can use different keys for different formats:
- EC keys (ES256) for images, videos, audio - smaller, faster
- RSA keys for PDFs - required by c2pie

To use different keys, configure the signer per-operation or use separate signer instances.







