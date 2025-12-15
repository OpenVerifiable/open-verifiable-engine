# ADR 032: OVE Node Architecture

**Status**: Accepted  
**Date**: 2025-01-28  
**Deciders**: Core Engineering Team  

## Context

Services in the Open Verifiable ecosystem (Cheqd Studio, Risk Engine, Storage services) need standardized identity, secure communication, and payload transformation capabilities. Currently, these services are isolated and rely on custom integration logic (e.g., Logto webhook format mismatches with Studio's expected payload structure).

We need a standardized pattern to:
1. Wrap any service as a sovereign, trust-enforcing node in the OV Network
2. Provide DIDComm v2 communication for inter-node messaging
3. Transform legacy webhook/API payloads into standardized formats
4. Enforce relationship-based trust protocols

## Decision

We will create the **OVE Node Architecture** pattern, implemented as:
1. **`@openverifiable/ove-node`**: A generic library in the `open-verifiable-node` repository that wraps `@openverifiable/open-verifiable-id-sdk`
2. **Reference Implementations**: Example nodes (e.g., `studio-node`) that demonstrate wrapping external services

### Architecture Components

#### 1. Identity Layer
- **Auto-provisioning**: Each node generates a `did:peer` (or `did:cheqd` for issuers) on startup
- **Key Management**: Uses `id-sdk` for key generation and storage
- **DID Document**: Publishes service endpoints for DIDComm messaging

#### 2. Communication Layer
- **Protocol**: DIDComm Messaging v2.0 (DIF)
- **Encryption**: All inter-node messages are encrypted (authcrypt)
- **Routing**: Messages routed to registered handlers based on message type

#### 3. Trust Protocol
- **Relationship Handshake**: Mandatory `relationship/1.0/init-request` → `init-response` flow
- **State Machine**: Relationships progress through `pending` → `active` states
- **Enforcement**: Messages from unestablished relationships are rejected

#### 4. Middleware Layer
- **Payload Transformation**: Pluggable adapters for legacy API/webhook formats
- **Validation**: Schema validation using Zod before transformation
- **Error Handling**: Graceful fallback when transformation fails

### Implementation Pattern

```typescript
// Core Node Class
class OVENode {
  async initialize(): Promise<void>
  async registerHandler(messageType: string, handler: MessageHandler): Promise<void>
  async registerMiddleware(path: string, transformer: PayloadTransformer): Promise<void>
  async start(port: number): Promise<void>
}

// Payload Transformer Interface
interface PayloadTransformer {
  name: string
  transform(input: unknown): Promise<unknown>
  validate(input: unknown): boolean
}
```

### Example: Studio Node

The `studio-node` wraps `cheqd-studio` and:
- Receives Logto webhooks in Logto format
- Transforms to Studio's expected format via `LogtoAdapter`
- Proxies requests to Studio API
- Returns standardized responses

## Rationale

### Standardization
- **Consistent Identity**: All nodes have DIDs and can participate in federated trust networks
- **Secure Communication**: DIDComm provides encryption and authentication out of the box
- **Relationship-Based Trust**: Mandatory handshake prevents unauthorized access

### Decoupling
- **Service Isolation**: External services (Studio) don't need to know about OVE protocols
- **Payload Transformation**: Legacy webhooks can be adapted without modifying source services
- **Flexible Integration**: New services can be wrapped without changing core node library

### Federation
- **Network Participation**: Nodes can join federated trust networks (see ADR-014)
- **Service Discovery**: DID Documents enable automatic discovery of node capabilities
- **Trust Chains**: Nodes can issue and verify credentials within the network

## Consequences

### Positive

- **Solves Integration Issues**: Webhook format mismatches (e.g., Logto → Studio) are handled by adapters
- **Enables Federation**: Nodes can participate in the federated trust network (ADR-014)
- **Standardizes Behavior**: All nodes follow the same identity and communication patterns
- **Reusability**: Generic library can wrap any service (Studio, Risk Engine, Storage)
- **Security**: DIDComm encryption and relationship enforcement provide strong security guarantees

### Negative

- **Additional Complexity**: Adds a layer between services and the network
- **Latency**: Additional hop for webhook/API requests (mitigated by sidecar pattern)
- **Maintenance**: Need to maintain adapters for each legacy service format
- **Learning Curve**: Developers need to understand DIDComm and relationship protocols

## Implementation Details

### Repository Structure

```
open-verifiable-node/
├── packages/
│   └── ove-node/              # Core library
│       ├── src/
│       │   ├── node.ts        # OVENode class
│       │   ├── agent.ts       # Wraps id-sdk Agent
│       │   ├── relationship.ts # Relationship protocol
│       │   └── middleware/    # Payload transformers
│       └── package.json
```

### Dependencies

- **`@openverifiable/open-verifiable-id-sdk`**: Core identity and DIDComm primitives
- **`express` or `fastify`**: HTTP server for webhook/API endpoints
- **`zod`**: Schema validation for payloads

### Deployment Pattern

Nodes are deployed as **sidecar containers** alongside the services they wrap:
- `studio-node` runs alongside `cheqd-studio` in `dev-cluster`
- Webhooks/APIs route to the node, which transforms and proxies to the service
- Service remains unchanged and can still be accessed directly if needed

### Testing Strategy

- **Unit Tests**: Mock `id-sdk` agent and test transformation logic
- **Integration Tests**: Test full flow with real DIDComm messages
- **E2E Tests**: Test with actual services (Studio) in dev-cluster

## Alternatives Considered

1. **Modify Services Directly**
   - **Rejected**: Would require changes to external services (Studio), breaking separation of concerns
   - **Reason**: Services should remain independent; transformation should happen at the boundary

2. **Use Existing DIDComm in Engine**
   - **Rejected**: Engine's DIDComm is tightly coupled to Engine-specific logic
   - **Reason**: Need a generic, reusable pattern that can wrap any service

3. **Separate Transformation Service**
   - **Rejected**: Would add another service dependency and increase latency
   - **Reason**: Sidecar pattern keeps transformation close to the service

## References

- **ADR-014**: Federated Trust Architecture
- **ADR-018**: cheqd-studio Integration Architecture
- **DIDComm Messaging v2.0**: https://identity.foundation/didcomm-messaging/spec/
- **W3C DID Core**: https://www.w3.org/TR/did-core/
- **Implementation**: `open-verifiable-node/packages/ove-node/`
- **Example**: `open-verifiable-engine/apps/studio-node/`

