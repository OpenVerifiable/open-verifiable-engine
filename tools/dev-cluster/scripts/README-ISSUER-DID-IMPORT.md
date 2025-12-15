# Importing Issuer DID from Mnemonic/Hex/Base64

## Overview

The SDK v0.0.2 (published) provides `importKey` function that can handle multiple key formats:
- **Mnemonic** (BIP39): 12 or 24 word phrases
- **Hex**: 64-character hexadecimal string
- **Base64**: Base64-encoded key

The SDK is available as `@openverifiable/open-verifiable-id-sdk@0.0.2` on npm.

## SDK Functions Available

The `@openverifiable/open-verifiable-id-sdk@0.0.2` package exports:

```typescript
// Note: The SDK uses CommonJS in dist files, so use require() in Node.js scripts
const { importKey, KeyImportExportFormat } = require('@openverifiable/open-verifiable-id-sdk/dist/core/key-management/key-import-export');

// Convert mnemonic to private key
const result = await importKey(mnemonicPhrase, {
  format: KeyImportExportFormat.MNEMONIC
});

// Convert hex to private key
const result = await importKey(hexString, {
  format: KeyImportExportFormat.HEX
});

// Convert base64 to private key
const result = await importKey(base64String, {
  format: KeyImportExportFormat.BASE64
});

// Result contains:
// - privateKey: Uint8Array
// - publicKey: Uint8Array
// - algorithm: KeyAlgorithm
```

## Usage

### Option 1: Using the Import Script

1. Store the key in Vault:
   ```bash
   # For mnemonic
   docker compose exec vault vault kv put kv/ove/config/ISSUER_DID_KEY value="your twelve or twenty four word mnemonic phrase here"
   
   # OR for hex
   docker compose exec vault vault kv put kv/ove/config/ISSUER_PRIVATE_KEY_HEX value="your64characterhexstring"
   ```

2. Run the import script:
   ```bash
   # From studio-node container (recommended - has SDK installed)
   docker compose exec studio-node node /app/tools/dev-cluster/scripts/import-did-from-mnemonic.js
   
   # OR from host (if SDK is built locally)
   cd open-verifiable-engine/tools/dev-cluster
   node scripts/import-did-from-mnemonic.js
   ```

### Option 2: Using Studio API Directly

The Studio API `/did/import` endpoint accepts keys in the request body:

```bash
curl -X POST http://localhost:3000/did/import \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -H "customer-id: YOUR_CUSTOMER_ID" \
  -d '{
    "did": "did:cheqd:testnet:...",
    "keys": [{
      "type": "Ed25519",
      "privateKeyHex": "converted_hex_key_here",
      "encrypted": false
    }]
  }'
```

## For Engine Initialization

To make the engine import the TEST_ISSUER_DID on initialization using ISSUER_DID_KEY:

1. **Add initialization code** to Studio's startup (in `app.ts` or a startup script):
   ```typescript
   import { importKey, KeyImportExportFormat } from '@openverifiable/open-verifiable-id-sdk/core/key-management/key-import-export';
   
   async function initializeIssuerDid() {
     const issuerDidKey = process.env.ISSUER_DID_KEY;
     const testIssuerDid = process.env.TEST_ISSUER_DID;
     
     if (issuerDidKey && testIssuerDid) {
       // Convert key to hex
       const keyResult = await importKey(issuerDidKey, {
         format: KeyImportExportFormat.MNEMONIC // or HEX, BASE64
       });
       
       const privateKeyHex = Buffer.from(keyResult.privateKey).toString('hex');
       
       // Import DID via Studio's importDid method
       // ... use PostgresIdentityService.importDid()
     }
   }
   ```

2. **Or use the import script** as a startup hook in docker-compose or init scripts.

## Key Format Detection

The script automatically detects the format:
- **12 or 24 words** → Mnemonic
- **64 hex characters** → Hex
- **Base64 pattern** → Base64

## Troubleshooting

- **"SDK not found"**: Build the SDK first: `cd open-verifiable-id-sdk && npm run build`
- **"Module not found"**: Run from studio-node container which has SDK installed
- **"Invalid mnemonic"**: Ensure it's a valid BIP39 mnemonic (12 or 24 words)

