# DIDComm Architecture & Implementation

**Status**: Production Ready ✅  
**Version**: 1.0

---

## Overview

The Open Verifiable Engine implements a secure, relationship-based DIDComm messaging layer using the Veramo framework. This enables secure, encrypted, and authenticated communication between the frontend (client) and backend (server), as well as between server nodes.

## Core Architecture

### 1. DID:peer Network
- **Identity**: Each actor (client or server) generates a unique `did:peer` identifier.
- **Decentralization**: No central registry required; DIDs are self-describing.
- **Security**: Keys are managed locally; DIDs are cryptographically verifiable.

### 2. Message Security (Authcrypt)
- **Encryption**: All messages are encrypted using the recipient's public key.
- **Authentication**: All messages are signed by the sender's private key.
- **Privacy**: Only the intended recipient can decrypt and read the message.
- **Integrity**: Any tampering with the message invalidates the signature.

### 3. Relationship Protocol (Mandatory)
To prevent unauthorized access, a strict relationship protocol is enforced:
1. **Init**: Client sends a `relationship/1.0/init-request`.
2. **Accept**: Server validates and sends `relationship/1.0/init-response`.
3. **Active**: Only after this handshake can operational messages (like upload/verify) be sent.

## Implementation Details

### Packages
- **`@ove/didcomm`**: Core logic, agent setup, message handling, relationship management.
- **`@ove/schemas`**: Zod schemas for all DIDComm message types.

### Integration
- **Server**: `apps/server-cloud` exposes `/didcomm/*` endpoints.
- **Client**: `apps/put-web` uses `DIDCommClient` to communicate.

### Key Components
- **`DIDCommAgent`**: Wraps Veramo agent with DIDComm plugins.
- **`DIDCommManager`**: High-level API for packing/unpacking messages.
- **`RelationshipManager`**: Manages lifecycle (pending, active, suspended).

## Usage

### Client-Side
```typescript
import { DIDCommClient } from '@ove/didcomm-client';

const client = new DIDCommClient('http://localhost:3000');
await client.initialize(); // Auto-generates DID and establishes relationship

// Send secure message
const response = await client.sendMessage({
  type: 'https://openverifiable.org/ingest/1.0/request',
  body: { ... }
});
```

### Server-Side
Middleware automatically handles decryption and relationship verification:
```typescript
app.post('/didcomm/ingest', didcommMiddleware, async (req, res) => {
  const decryptedMessage = req.body.message;
  // Process message...
});
```

## Testing

- **Unit Tests**: 100% coverage of core logic.
- **E2E Tests**: Full flow validation (handshake -> message -> response).
- **Security Tests**: Verification of encryption and relationship enforcement.

## Reference Documentation

- [DIDComm V2 Specification](https://identity.foundation/didcomm-messaging/spec/)
- [Veramo Documentation](https://veramo.io/)
- [DID:peer Specification](https://identity.foundation/peer-did-method-spec/)


