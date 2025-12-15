# Studio Node

DIDComm-enabled wrapper for Cheqd Studio that transforms Logto webhooks and provides secure inter-node communication.

## Overview

Studio Node acts as a sidecar service that:
- Transforms Logto `PostRegister` webhooks to Studio's expected format
- Provides DIDComm v2.0 interface for secure messaging
- Proxies requests to Studio API

## Configuration

Environment variables:
- `STUDIO_URL`: Studio API base URL (default: `http://studio:3000`)
- `PORT`: HTTP server port (default: `3004`)
- `KMS_SECRET_KEY`: 32-byte hex key for KMS (required)
- `DB_PATH`: SQLite database path (default: `:memory:`)

## Usage

```bash
# Development
pnpm dev

# Production
pnpm build
node dist/index.js
```

## Endpoints

- `POST /webhooks/logto`: Transform and forward Logto webhooks to Studio
- `POST /didcomm`: Receive DIDComm messages
- `GET /health`: Health check

## Architecture

See [ADR 032](../../governance/adrs/032-ove-node-architecture.md) for the complete architecture.

