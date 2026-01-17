## 4a. Critical Technology Dependencies

These components are mission-critical for the C2PA Minimal branch.

### Runtime & Infrastructure

| Dependency | Version | Purpose | Criticality |
|------------|---------|---------|-------------|
| **Node.js** | ≥ 20.x | Primary runtime | CRITICAL |
| **pnpm** | ≥ 10.x | Package management | CRITICAL |
| **Python** | 3.9+ | C2PA PDF signing (c2pie) | CRITICAL (PDF only) |

**Note**: No database required (stateless API).

### Core Functional Dependencies

| Dependency | Version | Purpose | License |
|------------|---------|---------|---------|
| **@contentauth/c2pa-node** | 0.5.0 | C2PA signing and verification | Apache 2.0 |
| **@contentauth/c2pa-types** | 0.4.1 | Type definitions for C2PA manifests | Apache 2.0 |
| **Fastify** | 5.7.0 | HTTP API server | MIT |
| **@fastify/multipart** | 9.3.0 | File upload handling | MIT |

### Optional Production Dependencies

| Dependency | Version | Purpose | When Required |
|------------|---------|---------|---------------|
| **HashiCorp Vault** | Any | Encrypted key storage (Level 1 compliant) | Production |
| **Caddy** | 2.x | TLS 1.3 termination, reverse proxy | Production |
| **Docker** | 20+ | Container deployment | Production |

**Failure Impact**: Loss of C2PA signing/validation functionality.

---

## 4b. Open-Source Libraries and Frameworks

### C2PA / Content Authenticity

| Library | License | Purpose | Repository |
|---------|---------|---------|------------|
| **@contentauth/c2pa-node** | Apache 2.0 | C2PA signing and verification | GitHub: contentauth/c2pa-node |
| **@contentauth/c2pa-types** | Apache 2.0 | Type definitions | GitHub: contentauth/c2pa-types |
| **c2pie** | Apache 2.0 | PDF signing (Python) | GitHub: ContentAuth/c2pie |

### Cryptography

| Library | License | Purpose | Version |
|---------|---------|---------|---------|
| **Node.js crypto** | MIT | AES-256-GCM, scrypt, SHA-256 | Built-in |
| **node-vault** | MIT | HashiCorp Vault client | 0.10.9 |

### Web Framework

| Library | License | Purpose | Version |
|---------|---------|---------|---------|
| **Fastify** | MIT | HTTP server framework | 5.7.0 |
| **@fastify/multipart** | MIT | Multipart form parsing | 9.3.0 |

### Build & Development

| Library | License | Purpose | Version |
|---------|---------|---------|---------|
| **TypeScript** | Apache 2.0 | Type safety | 5.3.3 |
| **Vitest** | MIT | Testing framework | 4.0.13 |
| **tsx** | MIT | TypeScript execution | 4.20.0 |
| **turbo** | MPL 2.0 | Monorepo build orchestration | 2.3.3 |

**All dependencies are open source** — no proprietary lock-in.

---

## 4c. Third-Party APIs and Services

### Required Services

| Service | Purpose | Provider | Cost |
|---------|---------|----------|------|
| **SSL.com Certificate API** | Certificate provisioning (O.1 requirement) | SSL.com | ~$200/year |

### Optional Services (Production)

| Service | Purpose | Provider | Cost |
|---------|---------|----------|------|
| **HashiCorp Vault** | Key management | Self-hosted or HCP | Free (self-hosted) / $0.03/hr (HCP) |
| **Let's Encrypt** | TLS certificates (via Caddy) | Let's Encrypt | Free |
| **Docker Hub** | Container registry | Docker Inc | Free (public images) |

**Note**: No AI APIs, no blockchain APIs, no authentication APIs (stateless).

---

## 4d. Standards Bodies and Specifications

### C2PA / Content Authenticity Initiative (CAI)

| Standard | Version | Purpose |
|----------|---------|---------|
| **C2PA Technical Specification** | 2.1 | Manifest structure, signing, validation |
| **C2PA Generator Product Security Requirements** | v0.1 (2025-06-02) | Level 1 conformance requirements |

### Cryptographic Standards

| Standard | Purpose |
|----------|---------|
| **NIST FIPS 186-4** | ECDSA signature algorithm (ES256) |
| **NIST FIPS 180-4** | SHA-256 hashing |
| **NIST SP 800-38D** | AES-GCM authenticated encryption |
| **RFC 7914** | scrypt key derivation function |
| **RFC 8446** | TLS 1.3 |

### Web Standards

| Standard | Purpose |
|----------|---------|
| **RFC 7230-7235** | HTTP/1.1 specification |
| **RFC 6797** | HTTP Strict Transport Security (HSTS) |

**All standards are open** — no proprietary specifications.

---

## 4e. Blockchain / Distributed Ledger Dependencies

### C2PA Minimal Branch

**None** ❌

The `c2pa-minimal` branch is **stateless** and does **not** depend on any blockchain or distributed ledger.

**Note**: DIDs and VCs are in the `demo` branch (full engine), not in `c2pa-minimal`.

---

## 4f. Other Dependencies and Considerations

### Operating System

| OS | Support | Notes |
|----|---------|-------|
| **Linux** | ✅ Primary | Ubuntu 22.04+, production recommended |
| **macOS** | ✅ Development | ARM64 and x86_64 supported |
| **Windows** | ✅ Development | WSL2 recommended |

### Containerization

| Technology | Purpose | Required |
|------------|---------|----------|
| **Docker** | Container deployment | Production |
| **Docker Compose** | Local development | Development |

### Security Tooling

| Tool | Purpose | Required |
|------|---------|----------|
| **OpenSSL** | Certificate operations | Yes |
| **Trivy** | Container vulnerability scanning | CI/CD |
| **npm audit** | Dependency vulnerability scanning | CI/CD |

### Build & Package Management

| Tool | Version | Purpose |
|------|---------|---------|
| **pnpm** | ≥ 10.x | Monorepo package management |
| **turbo** | 2.3.3 | Build orchestration |

**No proprietary lock-in** — all critical components are open source or open standard–based.

---

## Key Differences from Full Engine (demo branch)

### ❌ **NOT in c2pa-minimal:**
- PostgreSQL (no database)
- Veramo / Credo-TS (no VC/DID operations)
- Cheqd blockchain (no blockchain dependency)
- Object storage (S3/MinIO)
- Redis caching
- Message queues (RabbitMQ/Kafka)
- Logto authentication
- Identity SDK (`@originvault/ov-id-sdk`)
- Image processing (sharp)
- Metadata extraction (exifr)
- DIDComm
- Status lists
- Trust registries

### ✅ **IN c2pa-minimal:**
- C2PA signing/validation
- Encrypted key storage
- HashiCorp Vault integration
- HTTP API (Fastify)
- TLS 1.3 (Caddy)
- Basic logging
- File uploads

---

## Dependency Mapping by Branch

| Dependency | c2pa-minimal | demo (full engine) |
|------------|--------------|-------------------|
| Node.js | ✅ | ✅ |
| Python (c2pie) | ✅ | ✅ |
| PostgreSQL | ❌ | ✅ |
| @contentauth/c2pa-node | ✅ | ✅ |
| Veramo | ❌ | ✅ |
| Credo-TS | ❌ | ✅ |
| Cheqd blockchain | ❌ | ✅ |
| Logto | ❌ | ✅ |
| Redis | ❌ | ✅ |
| MinIO/S3 | ❌ | ✅ |

---

## Risk Profile

### Single Points of Failure

1. **@contentauth/c2pa-node**
   - **Risk**: Library abandonment or breaking changes
   - **Mitigation**: Active Adobe-led project, large community, open source
   - **Fallback**: Direct C2PA Rust library bindings (significant work)

2. **SSL.com Certificate API**
   - **Risk**: Service outage or price increase
   - **Mitigation**: Certificates valid for 1 year, multiple CA options available
   - **Fallback**: DigiCert, Entrust, or other C2PA-listed CAs

3. **Python (c2pie for PDFs)**
   - **Risk**: Python runtime dependency for PDF-only workflows
   - **Mitigation**: Optional (images work without Python), c2pie is open source
   - **Fallback**: Skip PDF support or use alternative PDF library

### Dependency Health

| Category | Count | Health |
|----------|-------|--------|
| **Direct dependencies** | 4 | ✅ All actively maintained |
| **Dev dependencies** | 13 | ✅ All stable/mature |
| **Build dependencies** | 4 | ✅ Standard toolchain |

---

## Compliance & Security

### Standards Compliance

✅ **C2PA Technical Specification 2.1**  
✅ **NIST Cryptographic Standards**  
✅ **TLS 1.3 (RFC 8446)**  
✅ **OWASP Security Headers**

### License Compliance

✅ **All dependencies are permissively licensed**  
✅ **No GPL or copyleft licenses** (except MPL 2.0 for turbo, which is build-time only)  
✅ **Commercial use allowed**

### Vulnerability Posture

**c2pa-minimal dependencies:**
- ✅ Minimal attack surface (4 runtime dependencies)
- ✅ All dependencies actively maintained
- ✅ Regular updates available
- ⚠️ Needs automated CI/CD scanning

---

## Summary

### C2PA Minimal Branch Dependencies

**Runtime**: Node.js 20+, Python 3.9+ (PDF only)  
**Core**: @contentauth/c2pa-node, Fastify  
**Security**: AES-256-GCM, scrypt, TLS 1.3  
**Production**: HashiCorp Vault (optional), Caddy, Docker

**Total Critical Dependencies**: 4 (minimal attack surface)  
**Total Dev Dependencies**: 13 (standard toolchain)  
**Blockchain Dependencies**: 0 (stateless API)  
**Database Dependencies**: 0 (stateless API)

### Full Engine (demo branch)

For the full engine dependencies (VCs, DIDs, storage, etc.), see separate documentation in the `demo` branch.

---

## References

- **Package Manifest**: `package.json` (root)
- **C2PA Package**: `packages/ove-c2pa/package.json`
- **Vault Package**: `packages/ove-hashicorp-vault/package.json`
- **Requirements Check**: `docs/REQUIREMENTS_CHECK.md`



