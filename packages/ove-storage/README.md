# OVE Storage Package

Storage services for Open Verifiable Engine, including object storage, index services, and trust registry management.

## Features

- **Object Storage**: S3-compatible storage for OVE envelopes (Garage, AWS S3, MinIO, etc.)
- **Index Service**: Fast Postgres-based queries for content registrations
- **Trust Registry Service**: Manage Engine DID, registry accreditations, and status lists
- **Upload Registry Service**: Proof-of-upload credentials and DLRs
- **Registration Registry Service**: Full content registration provenance
- **Envelope Builder**: Create OVE envelopes from credentials

## Environment Configuration

See `.env.example` for required environment variables.

### Key Variables

- `OVE_ENGINE_DID`: Engine DID (set by `ove init`). Acts as root of trust and custodian until user verification (EPIC 6).
- `CHEQD_STUDIO_URL`: Cheqd Studio API endpoint
- `OVE_UPLOAD_REGISTRY_DID`: Upload Registry DID (created during setup)
- `OVE_REGISTRATION_REGISTRY_DID`: Registration Registry DID (created during setup)

## Usage

### Trust Registry Service

```typescript
import { TrustRegistryService } from '@ove/storage';
import { CheqdStudioClient } from '@ove/studio-client';

const studioClient = new CheqdStudioClient({
  baseUrl: process.env.CHEQD_STUDIO_URL!,
  customerId: process.env.CHEQD_STUDIO_CUSTOMER_ID,
});

const trustRegistry = new TrustRegistryService({
  engineDid: process.env.OVE_ENGINE_DID!,
  studioClient,
});

// Register a registry DID
await trustRegistry.registerRegistryDid(
  'did:cheqd:testnet:upload-registry',
  'Content Upload Registry',
  'Proof of Upload Registry'
);

// Accredit the registry
await trustRegistry.accreditRegistry(
  'did:cheqd:testnet:upload-registry',
  [{ schemaId: 'ProofOfUpload', types: ['ProofOfUploadCredential'] }],
  'upload-proof-issuance'
);
```

### Upload Registry Service

```typescript
import { UploadRegistryService } from '@ove/storage';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const uploadRegistry = new UploadRegistryService({
  uploadRegistryDid: process.env.OVE_UPLOAD_REGISTRY_DID!,
  studioClient,
  pool,
});

// Create upload proof
const proof = await uploadRegistry.createUploadProof(
  'sha256-abc123...',
  'did:cheqd:testnet:creator123',
  {
    perceptual_hash_soft: 'soft_hash_abc',
  }
);
```

### Registration Registry Service

```typescript
import { RegistrationRegistryService, EnvelopeBuilder, ObjectStorageService, IndexService } from '@ove/storage';

const envelopeBuilder = new EnvelopeBuilder({
  engineDid: process.env.OVE_ENGINE_DID!,
});

const registrationRegistry = new RegistrationRegistryService({
  registrationRegistryDid: process.env.OVE_REGISTRATION_REGISTRY_DID!,
  engineDid: process.env.OVE_ENGINE_DID!,
  studioClient,
  objectStorage,
  indexService,
  envelopeBuilder,
});

// Create content registration
const registration = await registrationRegistry.createContentRegistration(
  credential,
  uploadProofDlrId // Optional reference to upload proof
);
```

## Database Migrations

Run migrations in order:

1. `005-ove-objects-index.sql` - General OVE objects index
2. `006-content-registration-index.sql` - Content registration index
3. `007-add-mnemonic-to-content-registration.sql` - Mnemonic support
4. `008-upload-proofs-index.sql` - Upload proofs index
5. `009-add-upload-proof-dlr-to-content-registration.sql` - Link registrations to upload proofs

## Architecture

### Custodian Model

- **Phase 2**: Engine DID acts as custodian for all content
- **EPIC 6 (Future)**: Verified users can become custodians of their own content

The `custodian_id` field in OVE envelopes defaults to `OVE_ENGINE_DID` until user verification is implemented.

### Trust Registry Flow

1. Engine DID accredits registry DIDs
2. Registry DIDs issue credentials (upload proofs, registrations)
3. Status lists track credential status
4. DLRs provide verifiable references on Cheqd blockchain

## Testing

Run tests with:

```bash
npm test
```

## License

See main project LICENSE file.



