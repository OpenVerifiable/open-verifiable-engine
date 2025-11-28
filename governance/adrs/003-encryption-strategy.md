# ADR 003: Encryption Strategy for Sensitive Metadata

**Status**: Accepted  
**Date**: 2025-11-22  
**Deciders**: Core Engineering Team  

## Context

Uploaded assets contain sensitive metadata (EXIF camera data, GPS coordinates, device fingerprints, perceptual hashes) that must be protected from unauthorized access while still allowing the asset hash and public provenance data to be openly verifiable.

## Decision

We use **AES-256-GCM** (Galois/Counter Mode) for encrypting sensitive metadata before storing it in the `TrustRecord.encryptedData` field.

### Encryption Service:
```typescript
export class EncryptionService {
  private key: Buffer; // 32 bytes for AES-256

  encrypt(text: string): EncryptedData {
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    return { iv: iv.toString('hex'), authTag: authTag.toString('hex'), content: encrypted };
  }

  decrypt(encrypted: EncryptedData): string {
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(encrypted.iv, 'hex'));
    decipher.setAuthTag(Buffer.from(encrypted.authTag, 'hex'));
    let decrypted = decipher.update(encrypted.content, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }
}
```

### What Gets Encrypted:
- **EXIF Data**: Camera make, model, GPS coordinates, timestamps
- **Perceptual Hash (pHash)**: Used for duplicate detection
- **Private Risk Flags**: Internal scoring signals not shown publicly

### What Stays Public:
- Asset SHA-256 hash
- MIME type, file size, image dimensions
- C2PA manifest summary (public fields only)
- Public risk flags (e.g., "C2PA missing")

### Key Management:
- **Development**: Static key from environment variable or generated on startup (ephemeral).
- **Production**: Key derived from HSM/KMS or per-entity keys derived from DID + server master key.

## Consequences

### Positive:
- **Privacy**: Sensitive location/device data is protected even if the database is compromised.
- **Authenticated Encryption**: GCM mode provides both confidentiality and integrity (via auth tag).
- **Compliance**: Meets GDPR and privacy requirements for PII protection.

### Negative:
- **Access Control Needed**: We must implement permission checks before decrypting (not yet done in Epic 1).
- **Key Rotation**: Future work required to support key rotation and re-encryption.

## Alternatives Considered

1. **Field-Level Encryption (Rejected)**: Would require encrypting individual JSON fields, complicating queries.
2. **Transparent Database Encryption (Rejected)**: Doesn't protect against database-level access; we need application-layer control.
3. **Asymmetric Encryption (Deferred)**: Per-entity RSA encryption could allow selective decryption, but adds complexity. Reserved for Epic 6.

## References
- Node.js Crypto: https://nodejs.org/api/crypto.html
- NIST AES-GCM: https://csrc.nist.gov/publications/detail/sp/800-38d/final



