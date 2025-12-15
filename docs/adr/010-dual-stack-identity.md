# ADR 010: Dual Stack Identity (Veramo + Credo)

## Status
Accepted

## Context
The OpenVerifiable Engine (OVE) historically used **Veramo** for all DID and VC operations. However, the requirements for Epic 2 introduced the need for **AnonCreds** (Hyperledger AnonCreds) to support privacy-preserving API keys and user identity credentials (zero-knowledge proofs/selective disclosure).

While Veramo is excellent for JWT-based VCs and DID management, its AnonCreds support is less mature than **Credo** (formerly Aries Framework JavaScript), which is the reference implementation for many AnonCreds flows.

We needed to decide whether to:
1.  Force AnonCreds support into our Veramo setup (complex, potentially unstable).
2.  Migrate entirely to Credo (disruptive, loses Veramo's plugin ecosystem).
3.  Adopt a **Dual Stack** approach.

## Decision
We will adopt a **Dual Stack** architecture:

*   **Veramo**: Remains the primary agent for:
    *   Server-side DID management (Key, Web, Cheqd).
    *   JWT-based VC issuance (Proof-of-Upload).
    *   DIDComm messaging (via `did-comm` plugin).
    *   StatusList2021 management.
*   **Credo**: Introduced specifically for:
    *   **User Agent**: Issuing and holding AnonCreds for users (API keys, identity).
    *   **VP Verification**: Verifying presentations with zero-knowledge proofs (predicates, selective disclosure).

Both agents will share the same **Postgres-backed Key Management System (KMS)** to avoid key duplication and ensure data consistency. We implement a custom `PostgresPrivateKeyStore` that allows both frameworks to access keys securely.

## Consequences
### Positive
- **Best of Breed**: Leverages Veramo's strength in DIDs/JWTs and Credo's maturity in AnonCreds/ZKPs.
- **Privacy**: Enables true selective disclosure for API keys and user data.
- **Risk Mitigation**: Avoids "putting all eggs in one basket" or waiting for feature parity.

### Negative
- **Overhead**: Running two agent instances increases memory/startup time slightly.
- **Complexity**: Developers need to know which agent to use for which task (documented in `packages/ove-vc`).

## References
- `packages/ove-vc/src/credo/user-agent.ts`
- `packages/ove-vc/src/status-list/status-list-manager.ts` (Veramo based)














