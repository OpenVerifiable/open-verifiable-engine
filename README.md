# Open Verifiable Engine

**Status**: EPIC 1 COMPLETE ✅  
**Version**: 0.1.0  
**Test Coverage**: 97.8% statements | 84.6% branches | 97.1% functions | 98.2% lines

## What Has Been Built

This monorepo contains the foundational architecture for the Open Verifiable Engine, a Trust Operating System for decentralized identity, verifiable credentials, and content provenance.

### Structure

```
open-verifiable-engine/
├── packages/              # Core Logic (The Brain)
│   ├── ove-schemas/       # Zod schemas (TrustRecord, PoU, Entity, RiskFlag)
│   ├── ove-storage/       # Storage adapters (S3, Postgres) + migrations
│   ├── ove-c2pa/          # C2PA reading (CAI c2pa library)
│   ├── ove-risk/          # RiskAnalyzer + TrustPolicyEngine
│   ├── ove-vc/            # VC building (LocalSigner, StudioSigner)
│   ├── ove-studio-client/ # Cheqd Studio API client
│   └── ove-engine-core/   # Main orchestration + services (ImageProcessor, Encryption)
├── apps/                  # Deployment Targets (The Runners)
│   ├── server-cloud/      # Fastify API (Swagger, validation, error handling)
│   ├── put-web/           # React/Vite (Drag/Drop, Progress, Identity CTA)
│   └── studio-node/       # DIDComm wrapper for Cheqd Studio (sidecar)
├── governance/
│   └── adrs/              # Architecture Decision Records (001-032)
└── tools/
    └── dev-cluster/       # Docker Compose (Postgres, SeaweedFS, Logto, Studio, Studio Node)
```

### EPIC 1: Evidence Ingestion & Proof-of-Upload (COMPLETE)

#### Implemented Stories:
- ✅ **1.1-1.4**: Upload + Ingestion (streaming SHA-256, real pHash, EXIF, duplicate detection)
- ✅ **2.1-2.2**: C2PA Detection (production-ready using CAI `c2pa` library)
- ✅ **3.1-3.2**: Risk Flags (c2pa_missing, device_unverified, duplicate_detected)
- ✅ **4.1-4.3**: PoU VC Creation & Signing (LocalSigner + StudioSigner with trust points)
- ✅ **5.1-5.3**: TrustRecord with encrypted evidence (AES-256-GCM)
- ✅ **6.1-6.3**: Verification API with public flags
- ✅ **7.1-7.3**: Full UI (Drag/Drop, Progress Bar, Results, Verify, Identity CTA)

## Entity-Native Architecture

This engine uses **Entity-Native** terminology (not "Vaults" or "Creators"):
- `entityId`: DID of the storage owner
- `TrustRecord`: Evidence + VC for each asset
- `Entity`: Generic container (storage/persona/group)

## Quick Start (CLI-First Approach)

### 1. Setup the CLI

```bash
# Install CLI and dependencies
npm run setup
```

### 2. Initialize the Engine

```bash
# Interactive setup with custom credentials
ove init

# Or use defaults
ove init --skip-prompts
```

### Important: restart the frontend after `ove init`

`ove init` creates a fresh Logto SPA application and writes a new `VITE_LOGTO_APP_ID`. If your frontend dev server is already running, it will keep the old `VITE_LOGTO_APP_ID` in memory and Logto will return `oidc.invalid_client`.

Fix:

```bash
cd apps/put-web
# stop the running dev server (Ctrl+C), then
npm run dev
```

**This command:**
- Resets database
- Provisions Logto
- Creates admin user with your credentials
- Configures SPA application
- Saves configuration

### 3. Start Services

```bash
ove start
```

### 4. Start Applications

```bash
# Terminal 1 - Backend
cd apps/server-cloud && npm run dev

# Terminal 2 - Frontend
cd apps/put-web && npm run dev
```

### 5. Access the Application
- **Frontend**: http://localhost:5173
- **API**: http://localhost:3000
- **API Docs**: http://localhost:3000/docs (Swagger UI)
- **Logto Admin**: http://localhost:3002
- **Logto Core**: http://localhost:3001
- **Studio Node**: http://localhost:3004 (DIDComm wrapper for Studio)

**Admin Credentials**: Run `ove config --show-password` to view

## Studio Node Architecture

Studio Node is a DIDComm-enabled sidecar service that wraps Cheqd Studio, providing:
- **Payload Transformation**: Converts Logto webhooks to Studio's expected format
- **DIDComm Interface**: Enables secure inter-node communication
- **Relationship Protocol**: Enforces trust handshakes before processing requests

See [Studio Node Migration Guide](workingDocs/STUDIO_NODE_MIGRATION.md) for details.

## Features

### Evidence Ingestion
- ✅ Streaming SHA-256 hash (optimized for large files)
- ✅ Perceptual hash (pHash) using blockhash-core
- ✅ EXIF metadata extraction
- ✅ Duplicate detection via Hamming distance
- ✅ File validation (size limits, MIME type whitelist)

### Trust & Verification
- ✅ Trust Policy Engine (configurable scoring)
- ✅ C2PA manifest detection (CAI library)
- ✅ Risk flags (provenance, identity, duplicates)
- ✅ Proof-of-Upload VC with trust points
- ✅ AES-256-GCM encryption for sensitive data

### API & UI
- ✅ RESTful API with OpenAPI/Swagger docs
- ✅ Drag & Drop upload with progress bar
- ✅ Verification page with permalink
- ✅ Identity call-to-action for anonymous users
- ✅ Error handling with structured responses

### Infrastructure
- ✅ Docker Compose dev cluster
- ✅ Database auto-migration on startup
- ✅ Cheqd Studio integration
- ✅ GitHub Actions CI/CD pipeline

### Future Epics
- **EPIC 2**: Tenant Access Policies
- **EPIC 3**: X.402 & Verification Wallet
- **EPIC 4**: Enhanced Risk Engine
- **EPIC 5**: C2PA Signing (Write)
- **EPIC 6**: Identity & Personas (FPP-aligned)
- **EPIC 7**: Entity Storage (Producer Vaults)
- **EPIC 8**: Public Entity Resolver
- **EPIC 9**: Platform API
- **EPIC 10**: Plugin Runtime
- **EPIC 11**: AI Rights & Licensing

## Configuration

See `env.example` for all configuration options. Key variables:
- `OVE_DB_URL`: Postgres connection string
- `OVE_S3_ENDPOINT`: SeaweedFS S3 endpoint
- `CHEQD_STUDIO_URL`: Studio API for VC signing
- `ENCRYPTION_KEY`: 32-byte hex key for AES-256
- `MAX_FILE_SIZE_BYTES`: Upload size limit (default 100MB)

## Testing

```bash
pnpm test        # Run tests with coverage
pnpm lint        # Run ESLint
pnpm typecheck   # Run TypeScript checks
pnpm build       # Build all packages
```

## Documentation

### Interactive Documentation (Davia)

Explore the project architecture, data flows, and epic status with interactive visualizations:

```bash
davia open
```

This opens the Davia documentation viewer with:
- **Epics Overview** - All 14 epics with completion status and dependencies
- **Architecture Separation** - OVE infrastructure vs OriginVault business logic
- **Data Flow** - Complete upload → verification pipeline
- **Standards Integration** - C2PA, W3C VC, DID integration with extensions
- **Package Structure** - Monorepo organization and dependencies
- **Epic Dependencies** - Visual dependency graph

Documentation files are in `.davia/assets/` and can be edited directly in the Davia interface.

### Epic Documentation

- **Master Epic List**: [`workingDocs/epics/ALL_EPICS_COMBINED.md`](workingDocs/epics/ALL_EPICS_COMBINED.md)
- **Implementation Audits**: [`workingDocs/epics/audits/`](workingDocs/epics/audits/)
- **Code Domain Classification**: [`workingDocs/epics/audits/CODEBASE_DOMAIN_CLASSIFICATION.md`](workingDocs/epics/audits/CODEBASE_DOMAIN_CLASSIFICATION.md)

## References

- Legacy OriginVault code: `/home/luke-nispel/apps/OriginVault/`
  - `ov-vault-agent/src/services/credentialIssuer.service.ts` - VC issuance patterns
  - `ov-content-manager/packages/ov-storage` - Storage adapters
  - `ov-public-utility-tool/src` - UI/UX flows

