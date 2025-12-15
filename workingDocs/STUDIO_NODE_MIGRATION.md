# Studio Node Migration Guide

## Overview

Studio Node is a DIDComm-enabled sidecar service that wraps Cheqd Studio, providing payload transformation and secure inter-node communication. This guide explains why we need it, how it works, and how to extend it.

## Why Studio Node?

### Problem: Webhook Format Mismatch

Logto's `PostRegister` webhook sends user data in this format:
```json
{
  "event": "PostRegister",
  "user": {
    "id": "user-123",
    "primaryEmail": "admin@originvault.io",
    "name": "System Admin"
  }
}
```

But Studio's `/account/bootstrap` endpoint expects:
```json
{
  "data": {
    "id": "user-123",
    "primaryEmail": "admin@originvault.io",
    "name": "System Admin"
  }
}
```

### Solution: Payload Transformation

Studio Node acts as an **Anti-Corruption Layer** that:
1. Receives Logto webhooks in Logto's format
2. Transforms them to Studio's expected format
3. Forwards the transformed payload to Studio
4. Returns the response to Logto

This decouples Logto and Studio, allowing each service to use its native format without modification.

## Architecture

```
┌─────────┐         ┌──────────────┐         ┌─────────┐
│  Logto  │────────▶│ Studio Node  │────────▶│ Studio  │
│         │ Webhook │ (Sidecar)     │  HTTP   │         │
└─────────┘         └──────────────┘         └─────────┘
                           │
                           │ DIDComm v2.0
                           │
                    ┌──────▼──────┐
                    │ OVE Network │
                    └─────────────┘
```

### Components

1. **Logto Adapter** (`src/adapters/logto-adapter.ts`)
   - Transforms Logto webhook payloads to Studio format
   - Validates input payloads
   - Handles multiple payload formats (user object, data object)

2. **Bootstrap Handler** (`src/handlers/bootstrap.ts`)
   - Forwards transformed payloads to Studio API
   - Handles Studio responses
   - Provides error handling

3. **OVE Node** (`@openverifiable/ove-node`)
   - Provides DIDComm v2.0 interface
   - Manages relationships with other nodes
   - Handles secure messaging

## How It Solves the Logto Issue

### Before (Direct Integration)

```bash
Logto → POST http://studio:3000/account/bootstrap
        {
          "event": "PostRegister",
          "user": { ... }  # ❌ Wrong format
        }
        
Studio → 400 Bad Request: "User id is not specified"
```

### After (With Studio Node)

```bash
Logto → POST http://studio-node:3004/webhooks/logto
        {
          "event": "PostRegister",
          "user": { ... }  # ✅ Logto format
        }
        
Studio Node → Transforms to Studio format
            → POST http://studio:3000/account/bootstrap
              {
                "data": {
                  "id": "...",
                  "primaryEmail": "...",
                  "name": "..."
                }
              }
              
Studio → 200 OK: Customer created
```

## Adding New Transformers

To add a new payload transformer:

1. **Create Adapter Class**

```typescript
// src/adapters/my-adapter.ts
import { BaseTransformer } from '@openverifiable/ove-node';
import { z } from 'zod';

export class MyAdapter extends BaseTransformer {
  name = 'my-adapter';

  validate(input: unknown): boolean {
    // Validate input schema
    return MyInputSchema.safeParse(input).success;
  }

  async transform(input: unknown): Promise<unknown> {
    // Transform input to output format
    const parsed = MyInputSchema.parse(input);
    return {
      // Transformed output
    };
  }
}
```

2. **Register in index.ts**

```typescript
import { MyAdapter } from './adapters/my-adapter.js';

const myAdapter = new MyAdapter();
await node.registerMiddleware('my-adapter', myAdapter);
```

3. **Add Route Handler**

```typescript
app.post('/webhooks/my-adapter', async (req, res) => {
  const transformed = await myAdapter.transform(req.body);
  // Forward to target service
});
```

## Future: Wrapping Other Services

The Studio Node pattern can be extended to wrap other services:

### Risk Engine Node

```typescript
// Wraps risk analysis service
const riskNode = new OVENode({ ... });
await riskNode.registerMiddleware('risk-request', riskAdapter);
```

### Storage Node

```typescript
// Wraps storage service
const storageNode = new OVENode({ ... });
await storageNode.registerMiddleware('storage-request', storageAdapter);
```

## Deployment

Studio Node is deployed as a **sidecar container** alongside Studio:

```yaml
# docker-compose.yml
studio:
  image: originvault/cheqd-studio:latest
  # ... Studio config

studio-node:
  build: ../../apps/studio-node
  depends_on:
    - studio
  # ... Node config
```

This pattern:
- Keeps transformation logic close to the service
- Allows Studio to remain unchanged
- Enables secure DIDComm communication
- Provides a standardized interface for all OVE services

## Testing

Run integration tests:

```bash
cd apps/studio-node
pnpm test
```

Tests cover:
- Logto webhook transformation
- Payload validation
- Error handling
- Multiple payload formats

## References

- [ADR 032: OVE Node Architecture](../governance/adrs/032-ove-node-architecture.md)
- [ADR 018: cheqd-studio Integration](../governance/adrs/018-cheqd-studio-integration.md)
- [Studio Node README](../apps/studio-node/README.md)

