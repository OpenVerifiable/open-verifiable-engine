# ADR 018: cheqd-studio Integration Architecture

**Status**: Accepted  
**Date**: 2025-01-28  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine needs to interact with the cheqd blockchain for:
- **DID Operations**: Creating and managing DIDs on cheqd-testnet/mainnet
- **Credential Issuance**: Issuing Verifiable Credentials via cheqd infrastructure
- **Proof Anchoring**: Anchoring proofs (PoU, C2PA) as DID-Linked Resources (DLRs)
- **Trust Registry Access**: Fetching dynamic trust lists from on-chain registries
- **Status Lists**: Managing credential revocation via StatusList2021

We considered several approaches:
1. **Direct Blockchain Access**: Use cheqd SDK directly to interact with the blockchain
2. **cheqd-studio Service**: Use cheqd-studio as an intermediary service
3. **Hybrid Approach**: Direct access for some operations, studio for others

## Decision

We will use **cheqd-studio as the primary integration point** for all cheqd blockchain operations via the `@ove/studio-client` package.

### Architecture

1. **HTTP Client Pattern**: `CheqdStudioClient` is a lightweight HTTP client that communicates with cheqd-studio
   - No direct blockchain dependencies in the Engine
   - Studio handles fee payment, transaction signing, and network management
   - Engine remains blockchain-agnostic

2. **Service Abstraction**: Studio provides a unified API for:
   - Credential issuance (`issueCredential`)
   - Proof anchoring (`anchorProof`)
   - Trust list fetching (`getTrustList`)
   - DID resolution (`resolveDid`)

3. **Network Configuration**: Studio handles network selection (testnet/mainnet)
   - Engine passes `network` parameter (defaults to 'cheqd-testnet')
   - Studio manages network-specific configuration

4. **Testing Strategy**: Three-tier approach
   - **Unit Tests**: Mocked `fetch` calls (fast, reliable, no blockchain)
   - **Integration Tests**: Real Studio instance connected to cheqd-testnet (validates full blockchain integration)
   - **Production**: Real cheqd-testnet/mainnet via Studio

### Implementation

```typescript
// packages/ove-studio-client/src/index.ts
export class CheqdStudioClient {
  async issueCredential(options: IssueCredentialOptions): Promise<unknown>
  async anchorProof(options: AnchorProofOptions): Promise<AnchorProofResult>
  async getTrustList(listName: string): Promise<string[]>
  async resolveDid(did: string): Promise<unknown>
}
```

### Integration Points

- **Engine Core**: Uses Studio client for proof anchoring
- **Risk Analyzer**: Fetches trust lists from Studio
- **VC Builder**: Can use Studio for credential issuance (optional, LocalSigner also available)
- **API Routes**: Studio client available for admin operations (spec anchoring)

## Rationale

### Separation of Concerns

- **Engine**: Focuses on business logic (risk analysis, credential building)
- **Studio**: Handles blockchain complexity (fees, transactions, network management)
- **Clear Boundaries**: Engine doesn't need to know about cheqd-specific details

### Operational Simplicity

- **No Key Management in Engine**: Studio manages blockchain keys
- **No Fee Handling**: Studio handles CHEQ token management
- **Network Abstraction**: Engine doesn't need to know about RPC endpoints

### Testability

- **Unit Tests**: Can mock Studio API without blockchain dependencies (fast, reliable)
- **Integration Tests**: Test against real Studio connected to cheqd-testnet (validates full blockchain workflow)
- **Production**: Studio handles real blockchain interactions on testnet/mainnet

### Flexibility

- **Multiple Networks**: Studio can route to different networks
- **Service Evolution**: Studio can evolve without breaking Engine
- **Alternative Implementations**: Could swap Studio for another service provider

## Consequences

### Positive

- **Simplicity**: Engine code is simpler without blockchain dependencies
- **Testability**: Easy to test with mocked Studio responses
- **Maintainability**: Blockchain changes isolated to Studio
- **Operational**: No need to manage blockchain keys in Engine
- **Scalability**: Studio can handle rate limiting, caching, etc.

### Negative

- **Dependency**: Engine depends on Studio availability
- **Latency**: Additional network hop (Engine → Studio → Blockchain)
- **Vendor Lock-in**: Tied to cheqd-studio implementation (mitigated by HTTP API)
- **Error Handling**: Must handle Studio failures gracefully

## Implementation Details

### Package Structure

```
packages/ove-studio-client/
├── src/
│   ├── index.ts              # CheqdStudioClient class
│   └── __tests__/
│       ├── client.test.ts    # Unit tests (mocked fetch)
│       └── client.integration.test.ts  # Integration tests (real Studio → cheqd-testnet)
```

### Error Handling

- Studio client throws descriptive errors on API failures
- Engine catches and handles gracefully (fallback to local operations when possible)
- Integration tests skip if Studio unavailable or not connected to testnet

### Testing Strategy

- **Unit Tests** (`client.test.ts`): Mocked `fetch` calls, no blockchain dependency
- **Integration Tests** (`client.integration.test.ts`): Real Studio instance connected to cheqd-testnet
  - Tests actual blockchain transactions (DLR creation, trust list fetching)
  - Requires Studio running and connected to cheqd-testnet
  - Automatically skips if Studio/testnet unavailable
  - Validates end-to-end workflow: Engine → Studio → cheqd-testnet → Studio → Engine

### Configuration

- `CHEQD_STUDIO_URL`: Base URL for Studio (defaults to `http://localhost:3003`)
- `TEST_ISSUER_DID`: DID for testing (optional)
- Network selection via `network` parameter (defaults to 'cheqd-testnet')

## Alternatives Considered

1. **Direct Blockchain Access**
   - **Rejected**: Would require blockchain dependencies, key management, fee handling in Engine
   - **Reason**: Too much complexity for Engine to manage

2. **Hybrid Approach**
   - **Rejected**: Would create inconsistent patterns and increase complexity
   - **Reason**: Simpler to have one integration point

3. **Multiple Service Providers**
   - **Deferred**: Could add support for multiple providers later
   - **Reason**: Start with Studio, abstract interface for future expansion

## References

- **cheqd-studio**: https://github.com/cheqd/cheqd-studio
- **DID-Linked Resources**: https://docs.cheqd.io/identity/guides/did-linked-resources
- **Implementation**: `packages/ove-studio-client/src/index.ts`
- **Tests**: `packages/ove-studio-client/src/__tests__/`
- **Related ADRs**: 
  - ADR-012 (Federated Trust Network)
  - ADR-016 (User-Defined Trust Registries)
  - ADR-020 (Proof Anchoring via DLRs)
  - ADR-032 (OVE Node Architecture) - Studio Node sidecar pattern

