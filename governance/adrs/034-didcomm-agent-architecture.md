# ADR 034: DIDComm Agent Architecture (Credo Integration)

**Status**: Accepted  
**Date**: 2025-01-14  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine (OVE) requires DIDComm messaging for peer-to-peer communication with:
- **CLI Clients**: Desktop/mobile apps uploading content via encrypted channels
- **Wallet Applications**: External identity wallets requesting API keys and credentials
- **Federated Nodes**: Other OVE instances in a trust network

We already use Veramo (ADR-010) for DID management and JWT-based VCs. However, to support:
1. **Aries Protocols**: DID Exchange, Issue Credential, Present Proof (industry standard for interoperability)
2. **AnonCreds**: Privacy-preserving API key credentials with selective disclosure
3. **Wallet Compatibility**: Integration with mobile wallets (Bifold, Credo-based wallets)

We needed to decide:
- Use Veramo's DIDComm plugin (less mature for Aries protocols)
- Migrate entirely to Credo (lose Veramo's strengths)
- **Adopt dual-agent architecture with message routing** (selected)

## Decision

We implement a **Dual-Agent DIDComm Architecture** where:
1. **Veramo Agent**: Handles custom OVE message types (ingest, verify, presign, content-list)
2. **Credo Agent**: Handles Aries protocol messages (DID Exchange, Credential Issuance, Present Proof)
3. **Message Router**: Routes messages based on type to appropriate agent

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     DIDComm Endpoint                        │
│                  POST /didcomm/message                      │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
         ┌─────────────────────────┐
         │ didcommAuthMiddleware   │  ← Decrypt + Authenticate
         │   (Veramo DIDComm)      │
         └───────────┬─────────────┘
                     │
                     ▼
         ┌───────────────────────────┐
         │  DIDCommMessageRouter     │  ← Route by @type
         └─────┬───────────┬─────────┘
               │           │
       Custom  │           │  Aries Protocol
         OVE   │           │  (didcomm.org/*)
               ▼           ▼
    ┌──────────────┐  ┌──────────────┐
    │   Veramo     │  │    Credo     │
    │   Handlers   │  │    Agent     │
    └──────────────┘  └──────────────┘
         │                  │
         │                  │
         ▼                  ▼
    ┌──────────────────────────────┐
    │   handleIngestRequest         │
    │   handleVerifyRequest         │
    │   handlePresignRequest        │
    │   handleContentListRequest    │
    └──────────────────────────────┘
                     │
                     ▼
    ┌──────────────────────────────┐
    │  CredoConnectionManager      │  ← Track connections
    │  setupConnectionListeners    │  ← Auto-issue credentials
    └──────────────────────────────┘
```

### Components

#### 1. Veramo Agent (Primary)
- **Purpose**: Custom OVE DIDComm protocols
- **Responsibilities**:
  - DID management (did:key, did:web, did:cheqd)
  - Message encryption/decryption (DIDComm v2)
  - Custom message type handling
  - JWT-based VC issuance (PoU credentials)
- **Configuration**:
  ```typescript
  const veramoAgent = await createAgent<IDIDManager & IDIDComm & IKeyManager>({
    plugins: [
      new KeyManager({ store: keyStore, kms: { local: new KeyManagementSystem() } }),
      new DIDManager({ providers: [new KeyDIDProvider(), new WebDIDProvider()] }),
      new DIDComm()
    ]
  });
  ```

#### 2. Credo Agent (Aries Protocol)
- **Purpose**: Aries interoperability and AnonCreds
- **Responsibilities**:
  - DID Exchange protocol (RFC 0023 Out-of-Band invitations)
  - Issue Credential protocol (RFC 0036/0453)
  - Present Proof protocol (RFC 0037)
  - Connection management
  - AnonCreds issuance and verification
- **Configuration**:
  ```typescript
  const credoAgent = await createCredoAgent({
    kmsSecretKey: process.env.OVE_KMS_SECRET_KEY,
    walletId: 'ove_wallet_sqlite',  // SQLite for simplicity
    label: 'OVE-Engine',
    endpoint: publicEndpoint
  });
  ```
- **Storage**: Uses SQLite wallet (not Postgres) to avoid wallet provisioning complexity
- **Modules**: DIDExchange, Credentials, ProofExchange, Connections

#### 3. Message Router (`DIDCommMessageRouter`)
- **Purpose**: Route messages to correct agent
- **Implementation**: `apps/server-cloud/src/middleware/didcomm-router.ts`
- **Routing Logic**:
  ```typescript
  isCredoMessage(messageType: string): boolean {
    return (
      messageType.includes('didcomm.org/') ||      // Standard DIDComm
      messageType.includes('didexchange') ||        // RFC 0023
      messageType.includes('issue-credential') ||   // RFC 0036
      messageType.includes('present-proof') ||      // RFC 0037
      messageType.includes('messagepickup')         // RFC 0212
    );
  }
  ```
- **Custom OVE Message Types**:
  - `https://openverifiable.org/ingest/1.0/request` - Upload content
  - `https://openverifiable.org/verify/1.0/request` - Verify hash
  - `https://openverifiable.org/presign/1.0/request` - Get presigned upload URL
  - `https://openverifiable.org/content/1.0/list-request` - List content

#### 4. Connection Manager (`CredoConnectionManager`)
- **Purpose**: Track and manage peer connections
- **Source**: `@openverifiable/open-verifiable-id-sdk`
- **Capabilities**:
  - Store connection metadata (uploadHash, entityId)
  - Link Out-of-Band invitations to connections
  - Query connections by ID, DID, or metadata
  - Track connection state (pending, active, completed)
- **Metadata Tracking**:
  ```typescript
  connectionService.storeConnection(connectionId, {
    connectionId,
    state: 'completed',
    theirDid: 'did:key:...',
    metadata: { uploadHash: 'sha256-abc123...', entityId: 'did:key:user' }
  });
  ```

#### 5. Autonomous Agent (`setupConnectionListeners`)
- **Purpose**: Automatically respond to connection events
- **Implementation**: `apps/server-cloud/src/services/autonomous-agent.ts`
- **Event Handlers**:
  - **ConnectionStateChanged**: Send welcome message, auto-issue credentials
  - **BasicMessageStateChanged**: Handle chat commands (help, offer, status)
  - **CredentialStateChanged**: Log credential issuance flow
- **Auto-Issue Flow**:
  1. User uploads content → generates invitation with metadata
  2. User scans QR code → establishes connection
  3. Connection completes → agent detects uploadHash in metadata
  4. Automatically issues PoU credential to connection

### Message Flow

#### Custom OVE Message (Ingest)
```
1. CLI → POST /didcomm/message (DIDComm encrypted JWE)
2. didcommAuthMiddleware → Decrypt with Veramo
3. Router → Detect custom type → Route to handleIngestRequest
4. handleIngestRequest → Call engine.ingest()
5. Pack response with Veramo DIDComm → Return encrypted response
```

#### Aries Protocol Message (DID Exchange)
```
1. Wallet → POST /didcomm/message (Aries DID Exchange Request)
2. didcommAuthMiddleware → Decrypt with Veramo
3. Router → Detect Aries protocol → Route to Credo
4. Credo Agent → receiveMessage() → Process DID Exchange
5. Credo → Emit ConnectionStateChanged event
6. setupConnectionListeners → Send welcome, auto-issue credential
```

### Integration Points

#### API Key Credentials (AnonCreds)
- **Route**: `/api-keys/issue-credential`
- **Agent**: Credo (for AnonCreds privacy)
- **Flow**:
  1. User requests API key
  2. Credo issues AnonCreds credential
  3. User stores in wallet
  4. User presents credential with selective disclosure
  5. Engine verifies and grants API access
- **Schema**: Defined by `API_KEY_CRED_DEF_ID` environment variable

#### Verifiable Presentation Authentication
- **Middleware**: `unifiedAuth()` in `middleware/unified-auth.ts`
- **Agent**: Credo (via `CredoIssuer.verifyPresentation()`)
- **Supported**:
  - AnonCreds presentations with predicates
  - Selective disclosure (reveal only required claims)
  - Zero-knowledge proofs (prove age > 18 without revealing birthdate)

#### Out-of-Band Invitations
- **Route**: `/connect/create-invitation`
- **Agent**: Credo (RFC 0023 Out-of-Band)
- **Capabilities**:
  - Generate QR codes for mobile wallet scanning
  - Attach metadata (uploadHash, entityId) to invitation
  - Support both DID Exchange and Connection protocols

## Rationale

### Why Dual Agents?

**Veramo Strengths**:
- Excellent DID management (did:key, did:web, did:cheqd)
- Flexible plugin system
- JWT-based VCs (simple, widely supported)
- Good for custom protocols

**Credo Strengths**:
- Reference implementation for Aries protocols
- Mature AnonCreds support
- Wallet compatibility (mobile wallets use Credo)
- Active Hyperledger community

**Combined Benefits**:
- Best of both worlds
- Gradual migration path (if needed)
- Protocol specialization (custom vs standard)

### Why Separate Router?

- **Separation of Concerns**: Each agent handles what it's good at
- **Extensibility**: Easy to add new message types
- **Flexibility**: Can swap agents without changing routing logic
- **Debugging**: Clear visibility into which agent handles which message

### Why SQLite for Credo Wallet?

- **Simplicity**: Avoids Postgres wallet provisioning complexity
- **Isolation**: Wallet data is internal to agent, doesn't need shared DB
- **Performance**: Faster for agent operations
- **Portability**: Easier to backup/restore agent state

## Consequences

### Positive

- ✅ **Aries Compatibility**: Full support for standard mobile wallets
- ✅ **Privacy**: AnonCreds for selective disclosure API keys
- ✅ **Autonomy**: Auto-issue credentials on connection
- ✅ **Flexibility**: Custom protocols + standard protocols
- ✅ **Interoperability**: Works with Bifold, Lissi, Trinsic wallets

### Negative

- ⚠️ **Complexity**: Two agents to maintain
- ⚠️ **Memory**: ~50MB additional memory for Credo agent
- ⚠️ **Learning Curve**: Developers need to understand routing logic
- ⚠️ **Testing**: Must test both agents and routing layer

### Trade-offs

- **Simplicity vs Capability**: More complex architecture, but supports more use cases
- **Memory vs Features**: Additional memory overhead, but gains Aries compatibility
- **Consistency vs Specialization**: Dual storage (Postgres + SQLite), but each agent optimized

## Alternatives Considered

### 1. Veramo-Only with Aries Plugin
- **Rejected**: Veramo's Aries plugin less mature than Credo
- **Reason**: Would require significant development to match Credo's capabilities

### 2. Credo-Only (Migrate from Veramo)
- **Rejected**: Lose Veramo's flexible DID management and custom protocols
- **Reason**: Credo focused on Aries, less flexible for custom protocols

### 3. Separate DIDComm Server
- **Rejected**: Additional service dependency, latency, complexity
- **Reason**: Better to integrate agents directly into server

### 4. No DIDComm (HTTP API Only)
- **Rejected**: No privacy, no peer-to-peer, no wallet integration
- **Reason**: DIDComm is core to decentralized architecture

## Implementation Details

### Agent Initialization

**Veramo** (Existing ADR-010):
```typescript
const veramoAgent = await createVeramoAgent({
  dbConnection,
  kmsSecretKey,
  endpoints: { didcomm: publicEndpoint }
});
```

**Credo** (New):
```typescript
const credoAgent = await createCredoAgent({
  kmsSecretKey,
  walletId: 'ove_wallet_sqlite',
  label: 'OVE-Engine',
  endpoint: publicEndpoint
});
```

### Message Handler Registration

```typescript
// Custom OVE handlers (Veramo)
didcommRouter.register(
  'https://openverifiable.org/ingest/1.0/request',
  handleIngestRequest
);

// Aries handlers (Credo) - implicit via receiveMessage()
credoAgent.events.on('ConnectionStateChanged', handleConnectionEvent);
```

### Error Handling

- **Decryption Failure**: Log and return 400 Bad Request
- **Agent Unavailable**: Graceful degradation (disable DIDComm features)
- **Routing Error**: Log message type, return error response
- **Timeout**: 30s timeout for agent operations

## Testing Strategy

### Unit Tests
- Mock both agents
- Test routing logic independently
- Test message handlers in isolation

### Integration Tests
- Test Veramo → Custom handler flow
- Test Credo → Aries protocol flow
- Test routing between agents

### E2E Tests
- CLI upload via DIDComm
- Mobile wallet connection flow
- API key credential issuance
- Cross-agent scenarios

## Future Enhancements

1. **Message Queue**: Redis-backed message queue for async processing
2. **Multi-Instance**: Scale horizontally with shared connection state
3. **Analytics**: Track message types, routing decisions, agent performance
4. **Monitoring**: Prometheus metrics for DIDComm operations
5. **Migration**: Potential migration to Credo-only if Veramo gaps close

## References

- **ADR-010**: Dual Stack (Veramo + Credo) - Foundational decision
- **ADR-014**: Federated Trust Architecture - Uses DIDComm for federation
- **Implementation**:
  - Veramo Agent: `apps/server-cloud/src/server.ts` (line 799-835)
  - Credo Agent: `@openverifiable/open-verifiable-id-sdk`
  - Message Router: `apps/server-cloud/src/middleware/didcomm-router.ts`
  - Handlers: `apps/server-cloud/src/handlers/didcomm-handlers.ts`
  - Connection Service: `@openverifiable/open-verifiable-id-sdk` (`CredoConnectionManager`)
  - Autonomous Agent: `apps/server-cloud/src/services/autonomous-agent.ts`
- **Standards**:
  - [DIDComm Messaging v2.0](https://identity.foundation/didcomm-messaging/spec/)
  - [RFC 0023: Out-of-Band Protocol](https://github.com/hyperledger/aries-rfcs/tree/main/features/0023-did-exchange)
  - [RFC 0036: Issue Credential Protocol](https://github.com/hyperledger/aries-rfcs/tree/main/features/0036-issue-credential)
  - [RFC 0037: Present Proof Protocol](https://github.com/hyperledger/aries-rfcs/tree/main/features/0037-present-proof)
- **Related ADRs**:
  - ADR-015: Access as Credential (uses AnonCreds for API keys)
  - ADR-032: OVE Node Architecture (similar dual-agent pattern)

---

**This ADR establishes the dual-agent DIDComm architecture that enables both custom OVE protocols and standard Aries interoperability, supporting privacy-preserving credentials and wallet integration.**

