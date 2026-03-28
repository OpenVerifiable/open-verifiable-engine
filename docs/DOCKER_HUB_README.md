# Open Verifiable C2PA Server

A production-ready C2PA (Coalition for Content Provenance and Authenticity) Level 1 conforming server for signing and validating digital content.

## Quick Start

```bash
docker run -d -p 3010:3010 -e PORT=3010 originvault/open-verifiable-engine:latest
```

## What is C2PA?

C2PA is an open technical standard that allows publishers, creators, and consumers to trace the origin and evolution of a piece of media. This server provides APIs to:

- **Sign** digital assets (images, videos, documents) with C2PA manifests
- **Validate** existing C2PA manifests in assets
- **Track** provenance and edit history

## Features

- ✅ **C2PA Level 1 Conformant** - Meets security requirements
- 🔐 **Multiple Key Storage Options** - Vault, encrypted keys, or plaintext (dev)
- 🐳 **Production Ready** - Multi-stage Docker build, health checks
- 📦 **Minimal** - Only ~700MB, focused on core C2PA functionality
- 🚀 **Fast** - Built on Fastify with native C2PA bindings

## Usage

### Basic Usage

```bash
# Start server
docker run -d -p 3010:3010 \
  -e PORT=3010 \
  originvault/open-verifiable-engine:latest

# Check health
curl http://localhost:3010/health
```

### Sign an Image

```bash
curl -X POST http://localhost:3010/v1/sign \
  -F "file=@your-image.png" \
  -o signed-image.png
```

### Validate an Image

```bash
curl -X POST http://localhost:3010/v1/validate \
  -F "file=@signed-image.png" | jq .
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `NODE_ENV` | Environment | `production` |
| `C2PA_KEY_PASSWORD` | Password for encrypted keys | - |
| `VAULT_ADDR` | HashiCorp Vault address | `http://vault:8200` |
| `VAULT_TOKEN` | Vault authentication token | - |
| `VAULT_KEY_ID` | Vault key identifier | `test-cert` (after `deploy/vault-init.sh`) |

## Key Storage Options

The server automatically selects the best available option:

### 1. HashiCorp Vault (Level 1 Compliant - Recommended)

```bash
docker run -d -p 3010:3010 \
  -e VAULT_ADDR=http://vault:8200 \
  -e VAULT_TOKEN=your-token \
  -e VAULT_KEY_ID=your-key-id \
  originvault/open-verifiable-engine:latest
```

### 2. Encrypted Keys (Level 1 Compliant)

```bash
docker run -d -p 3010:3010 \
  -e C2PA_KEY_PASSWORD=your-password \
  -v ./certs:/app/examples:ro \
  originvault/open-verifiable-engine:latest
```

### 3. Development Mode (NOT Level 1 Compliant)

```bash
# Uses example certificates (for testing only)
docker run -d -p 3010:3010 originvault/open-verifiable-engine:latest
```

## Docker Compose

```yaml
version: '3.8'
services:
  c2pa-server:
    image: originvault/open-verifiable-engine:latest
    ports:
      - "3010:3010"
    environment:
      - PORT=3010
      - NODE_ENV=production
      # Add your key configuration here
      - C2PA_KEY_PASSWORD=${C2PA_KEY_PASSWORD}
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3010/health"]
      interval: 30s
      timeout: 3s
      retries: 3
```

## API Endpoints

### GET /health

Health check endpoint

**Response:**
```json
{
  "status": "ok",
  "service": "ove-c2pa-minimal",
  "version": "1.0.0",
  "c2pa": {
    "library": "@contentauth/c2pa-node",
    "version": "0.5.0"
  }
}
```

### POST /v1/sign

Sign a digital asset with a C2PA manifest

**Request:**
- Content-Type: `multipart/form-data`
- Field: `file` (binary)

**Response:**
- Content-Type: Same as input
- Body: Signed asset with embedded C2PA manifest

### POST /v1/validate

Validate a C2PA manifest in an asset

**Request:**
- Content-Type: `multipart/form-data`
- Field: `file` (binary)

**Response:**
```json
{
  "hasManifest": true,
  "valid": true,
  "signer": {
    "organization": "SSL.com",
    "commonName": "..."
  },
  "summary": {
    "signer": "SSL.com",
    "claims": [...],
    "history": [...]
  }
}
```

## Supported Formats

- **Images**: JPEG, PNG, WebP, AVIF
- **Videos**: MP4 (planned)
- **Documents**: PDF (planned)

## Production Deployment

### With TLS (Recommended)

Use a reverse proxy like Caddy or nginx:

```yaml
services:
  c2pa-server:
    image: originvault/open-verifiable-engine:latest
    environment:
      - PORT=3000
      - VAULT_TOKEN=${VAULT_TOKEN}
    networks:
      - internal
  
  caddy:
    image: caddy:latest
    ports:
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
    networks:
      - internal
    depends_on:
      - c2pa-server
```

### Security Considerations

For production use:
- ✅ Use Vault or encrypted keys (never plaintext)
- ✅ Enable TLS 1.3 termination
- ✅ Implement rate limiting
- ✅ Use strong passwords/tokens
- ✅ Regular security updates
- ✅ Monitor and log access

## Building from Source

```bash
git clone https://github.com/openverifiable/open-verifiable-engine
cd open-verifiable-engine
docker build -t c2pa-server .
```

## Links

- **GitHub**: https://github.com/openverifiable/open-verifiable-engine
- **C2PA Specification**: https://c2pa.org/specifications/specifications/1.3/index.html
- **Documentation**: https://github.com/openverifiable/open-verifiable-engine/tree/main/docs

## License

Apache 2.0

## Support

For issues and questions:
- GitHub Issues: https://github.com/openverifiable/open-verifiable-engine/issues
- Documentation: https://github.com/openverifiable/open-verifiable-engine/tree/main/docs



