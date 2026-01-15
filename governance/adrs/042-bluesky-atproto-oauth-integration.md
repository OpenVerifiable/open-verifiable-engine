# ADR 042: Bluesky/AT Protocol OAuth Integration

**Status**: Accepted  
**Date**: 2025-01-23  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine requires support for Bluesky/AT Protocol authentication to enable users to sign in with their Bluesky accounts. AT Protocol uses a decentralized OAuth 2.0 flow with specific security requirements:

1. **PAR (Pushed Authorization Requests)**: RFC 9126 - Required for security
2. **PKCE (Proof Key for Code Exchange)**: RFC 7636 - Required for public clients
3. **DPoP (Demonstrating Proof of Possession)**: RFC 9449 - Required for token binding
4. **Confidential Client**: `private_key_jwt` authentication for token endpoint
5. **Custom PDS Support**: Users may use custom Personal Data Server instances
6. **Token Storage**: Long-lived access/refresh tokens need secure storage

We need to integrate this with our existing Logto-based authentication system (ADR-035) while maintaining security best practices.

## Decision

We implement Bluesky/AT Protocol OAuth as a **Logto Social Connector** using a **confidential client** (`private_key_jwt`) with full PAR, PKCE, and DPoP support. All OAuth tokens, DPoP keys, and client assertion keys are stored in **HashiCorp Vault** (ADR-022) for security.

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Logto Social Connector                     │
│              (bluesky-web connector package)                  │
└─────┬───────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────────────┐
│              Bluesky OAuth Flow (AT Protocol)                │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│  │   PAR    │→ │   PKCE   │→ │   DPoP   │→ │ Client   │    │
│  │ (RFC9126)│  │ (RFC7636)│  │ (RFC9449)│  │Assertion │    │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘    │
└─────┬───────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────────────┐
│              State & Token Storage (Vault)                  │
│  - OAuth state (PKCE verifier, DPoP keys, PAR request_uri)  │
│  - User tokens (access, refresh, DPoP keys, nonces)         │
│  - Client keys (ES256 keypair for client assertion)         │
└─────┬───────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────────────┐
│              Server Endpoints                                │
│  - /.well-known/oauth-client-metadata.json (client metadata)│
│  - /.well-known/jwks.json (public keys for client auth)     │
│  - /api/v1/bluesky/client-assertion (JWT generation)       │
│  - /api/v1/bluesky/state (state store API)                  │
│  - /api/v1/identity/bluesky-profile (user profile)         │
└─────────────────────────────────────────────────────────────┘
```

### Components

#### 1. Logto Social Connector
- **Package**: `@openverifiable/connector-bluesky`
- **Location**: `open-verifiable-logto-connectors/connectors/bluesky/`
- **Type**: Custom social connector for Logto
- **Features**:
  - PAR request generation with DPoP proof
  - PKCE code challenge generation
  - DPoP keypair generation per user
  - State persistence via server API
  - Client assertion JWT generation
  - PDS discovery from handle/DID

#### 2. Client Key Management
- **Purpose**: ES256 keypair for OAuth client assertion (`private_key_jwt`)
- **Storage**: Vault (`kv/ove/config/bluesky/client/{public_key,private_key,kid}`)
- **Service**: `apps/server-cloud/src/services/bluesky-key-service.ts`
- **Auto-generation**: Keys generated on first use if not in Vault
- **JWKS Endpoint**: `/.well-known/jwks.json` exposes public keys

#### 3. OAuth State Store
- **Purpose**: Persist PKCE verifier, DPoP keypair, PAR request_uri during auth flow
- **Storage**: Vault (`kv/ove/config/bluesky/state/{state}`)
- **Service**: `apps/server-cloud/src/services/bluesky-state-store.ts`
- **Expiry**: 10 minutes (STATE_EXPIRY_MS)
- **API**: `/api/v1/bluesky/state` (store/get/delete)

#### 4. Token Storage & Refresh
- **Purpose**: Store user OAuth tokens and DPoP keys per Logto user
- **Storage**: Vault (`kv/ove/config/user/{userId}/bluesky/*`)
- **Service**: `apps/server-cloud/src/services/bluesky-token-service.ts`
- **Features**:
  - Access/refresh token storage (encrypted)
  - DPoP keypair storage (encrypted)
  - Nonce storage (auth server, PDS)
  - Automatic token refresh with client assertion + DPoP
  - Token expiry checking with 5-minute buffer

#### 5. PDS Discovery
- **Purpose**: Resolve Bluesky handle/DID to Personal Data Server URL
- **Implementation**: `connectors/bluesky/src/pds-discovery.ts`
- **Flow**:
  1. Handle → DID (via `.well-known/atproto-did`)
  2. DID → DID Document (via DID resolver)
  3. DID Document → PDS service endpoint
- **Security**: SSRF hardening (no localhost/private IPs, HTTPS only)

#### 6. OAuth Metadata Endpoints
- **Purpose**: Expose client metadata and JWKS for OAuth discovery
- **Endpoints**:
  - `/.well-known/oauth-client-metadata.json`: Client metadata (redirect URIs, scopes, auth method)
  - `/.well-known/jwks.json`: Public keys for client authentication
- **Security**: URL validation, HTTPS enforcement in production

#### 7. Identity API
- **Purpose**: Expose Bluesky connection status and profile
- **Endpoint**: `GET /api/v1/identity/bluesky-profile`
- **Auth**: Unified auth middleware (Logto JWT required)
- **Response**: Connection status, DID, handle, PDS URL

### Integration with Logto

The Bluesky connector is configured during Logto initialization:

1. **Connector Registration**: `tools/dev-cluster/src/lib/logto-connectors.ts`
   - Creates/updates `bluesky-web` connector
   - Config includes: `clientMetadataUri`, `clientId`, `jwksUri`, `tokenEndpointAuthMethod: 'private_key_jwt'`
   - Optional: `assertionEndpoint`, `stateEndpoint` for server-side support

2. **User Flow**:
   - User clicks "Sign in with Bluesky" in Logto UI
   - Logto calls connector's `getAuthorizationUri()`
   - Connector generates PAR request, PKCE, DPoP keys
   - Stores state in Vault via server API
   - Redirects user to Bluesky authorization
   - User authorizes → callback to Logto
   - Logto calls connector's `getUserInfo()`
   - Connector retrieves state, exchanges code for tokens
   - Stores tokens in Vault, returns user info to Logto
   - Logto creates/links user account

3. **Token Refresh**:
   - Server-side token refresh via `bluesky-token-service.ts`
   - Uses client assertion JWT + DPoP proof
   - Updates stored tokens and nonces in Vault

## Rationale

### Why Confidential Client (`private_key_jwt`)?

**Security**:
- Stronger than public client (`none`)
- Client authentication at token endpoint
- Defense in depth: PAR + PKCE + DPoP + client assertion

**AT Protocol Requirements**:
- AT Protocol OAuth spec recommends confidential clients
- Better token security with client-bound assertions
- JWKS-based key rotation support

**Operational**:
- Keys stored in Vault (not in connector config)
- Automatic key generation on first use
- JWKS endpoint for public key exposure

### Why Vault for Token Storage?

**Security** (ADR-022):
- Encryption at rest
- Access control via Vault policies
- Audit logging
- Key rotation support

**Separation of Concerns**:
- Logto manages user sessions (JWT)
- Vault manages OAuth tokens (Bluesky)
- No token leakage in Logto user data

**Scalability**:
- Vault handles high-volume secret storage
- No database schema changes needed
- Supports multiple OAuth providers

### Why Server-Side State Store?

**Logto Connector Limitation**:
- Connectors run in Logto's context
- No direct Vault access from connector
- State must persist across authorization flow

**Solution**:
- Server API endpoint for state storage
- Connector calls API with API key auth
- State stored in Vault with expiry

**Alternative Rejected**:
- **In-memory state**: Not persistent, lost on restart
- **Database state**: Adds complexity, Vault already available

### Why PAR + PKCE + DPoP?

**AT Protocol Requirements**:
- PAR (RFC 9126): Required for security
- PKCE (RFC 7636): Required for public clients (we use confidential, but still recommended)
- DPoP (RFC 9449): Required for token binding

**Security Benefits**:
- PAR: Prevents authorization code interception
- PKCE: Prevents authorization code replay
- DPoP: Binds tokens to client device

## Consequences

### Positive

- ✅ **Secure OAuth Flow**: PAR + PKCE + DPoP + client assertion
- ✅ **Vault Integration**: Leverages existing key management (ADR-022)
- ✅ **Logto Integration**: Seamless social login via Logto UI
- ✅ **Custom PDS Support**: Users can use any AT Protocol PDS
- ✅ **Token Refresh**: Automatic refresh with proper nonce handling
- ✅ **SSRF Protection**: Hardened PDS discovery and metadata fetching

### Negative

- ⚠️ **Complexity**: Multiple OAuth extensions (PAR, PKCE, DPoP)
- ⚠️ **State Management**: Requires server API for state persistence
- ⚠️ **Key Management**: ES256 keys must be generated and stored
- ⚠️ **Nonce Handling**: DPoP nonce retry logic adds complexity
- ⚠️ **PDS Discovery**: Additional network calls and SSRF hardening needed

### Trade-offs

- **Confidential vs Public Client**: More secure but requires key management
- **Vault vs Database**: Better security but adds Vault dependency
- **Server API vs Direct Storage**: More complex but works with Logto connector pattern

## Alternatives Considered

### 1. Public Client (`token_endpoint_auth_method: none`)
- **Rejected**: Less secure, no client authentication
- **Reason**: Confidential client provides defense in depth

### 2. Store Tokens in Logto User Data
- **Rejected**: Tokens would be exposed in user profile
- **Reason**: Vault provides better security and separation

### 3. Database State Store
- **Rejected**: Adds schema complexity
- **Reason**: Vault already available, better for secrets

### 4. In-Memory State Store
- **Rejected**: Not persistent, lost on restart
- **Reason**: OAuth flow requires state persistence

## Implementation Details

### Key Generation

Keys are auto-generated on first server startup:

```typescript
// apps/server-cloud/src/services/bluesky-key-service.ts
export async function getClientKeyPair(): Promise<ClientKeyPair> {
  // Check Vault first
  const existing = await getClientKeyPairFromVault();
  if (existing) return existing;
  
  // Generate new keys
  const keyPair = await generateClientKeyPair();
  await storeClientKeyPair(keyPair);
  return keyPair;
}
```

### API Key Auto-Configuration

During provisioning, the Bluesky connector automatically uses `SYSTEM_ADMIN_API_KEY` from Vault for the assertion endpoint if `BLUESKY_ASSERTION_API_KEY` is not explicitly set. This provides zero-configuration setup after `ove init`.

**Implementation**:
- After API key creation, `reconfigureBlueskyWithApiKey()` is called
- Reads `SYSTEM_ADMIN_API_KEY` from Vault
- Adds `assertionEndpoint` and `assertionApiKey` to connector config
- Explicit `BLUESKY_ASSERTION_API_KEY` environment variable takes precedence

See ADR-043 for detailed rationale and alternatives considered.

### Client Assertion JWT

Generated for each token request:

```typescript
const assertion = await createClientAssertion(
  clientId,
  tokenEndpoint,
  kid
);
// JWT with: iss=clientId, sub=clientId, aud=tokenEndpoint
```

### State Storage Flow

1. **Authorization**:
   ```typescript
   // Connector generates state
   const state = crypto.randomBytes(16).toString('hex');
   const pkce = generatePKCECodePair();
   const dpopKeyPair = await generateDPoPKeyPair();
   
   // Store via server API
   await fetch('/api/v1/bluesky/state', {
     method: 'POST',
     body: JSON.stringify({ state, action: 'store', data: { pkce, dpopKeyPair } })
   });
   ```

2. **Callback**:
   ```typescript
   // Retrieve state
   const stateData = await fetch('/api/v1/bluesky/state', {
     body: JSON.stringify({ state, action: 'get' })
   });
   
   // Use stored PKCE/DPoP for token exchange
   ```

### Token Refresh

```typescript
// apps/server-cloud/src/services/bluesky-token-service.ts
export async function refreshBlueskyToken(userId: string): Promise<string> {
  const tokenData = await getBlueskyTokens(userId);
  const clientAssertion = await createClientAssertion(...);
  const dpopProof = await createDPoPProofForToken(...);
  
  // Refresh with client assertion + DPoP
  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: tokenData.refreshToken,
      client_assertion: clientAssertion,
      client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    }),
    headers: { 'DPoP': dpopProof },
  });
}
```

### Configuration

**Environment Variables** (synced to Vault):
- `BLUESKY_CLIENT_METADATA_URI`: Client metadata URL
- `BLUESKY_CLIENT_ID`: OAuth client ID
- `BLUESKY_JWKS_URI`: JWKS endpoint URL
- `BLUESKY_SCOPE`: OAuth scopes (default: `atproto transition:generic`)
- `BLUESKY_TOKEN_ENDPOINT_AUTH_METHOD`: `private_key_jwt`
- `BLUESKY_ASSERTION_API_KEY`: API key for connector-server communication
- `BLUESKY_STATE_ENDPOINT`: State store API endpoint

**Vault Storage**:
- `kv/ove/config/bluesky/client/public_key`: ES256 public key (JWK)
- `kv/ove/config/bluesky/client/private_key`: ES256 private key (JWK, encrypted)
- `kv/ove/config/bluesky/client/kid`: Key ID
- `kv/ove/config/bluesky/state/{state}`: OAuth state (PKCE, DPoP, PAR)
- `kv/ove/config/user/{userId}/bluesky/*`: User tokens and keys

## Testing Strategy

### Unit Tests
- PKCE code pair generation
- DPoP keypair generation
- Client assertion JWT creation
- Config validation
- PDS discovery (mocked)

### Integration Tests
- PAR request with DPoP nonce retry
- Token exchange with client assertion
- State store API (store/get/delete)
- Token refresh flow
- JWKS endpoint validation

### E2E Tests
- Full OAuth flow: authorization → callback → token storage
- Token refresh on expiry
- Custom PDS discovery
- SSRF protection validation

## Future Enhancements

1. **Key Rotation**: Automated ES256 key rotation with JWKS key ID management
2. **Multiple PDS Support**: Per-user PDS selection and switching
3. **Token Revocation**: Revoke access tokens on user disconnect
4. **Audit Logging**: Log OAuth events for security monitoring
5. **Rate Limiting**: Protect state store and assertion endpoints

## References

- **AT Protocol OAuth Spec**: https://atproto.com/specs/oauth
- **PAR (RFC 9126)**: https://datatracker.ietf.org/doc/html/rfc9126
- **PKCE (RFC 7636)**: https://datatracker.ietf.org/doc/html/rfc7636
- **DPoP (RFC 9449)**: https://datatracker.ietf.org/doc/html/rfc9449
- **Client Assertion (RFC 7523)**: https://datatracker.ietf.org/doc/html/rfc7523
- **Implementation**:
  - Connector: `open-verifiable-logto-connectors/connectors/bluesky/`
  - Key Service: `apps/server-cloud/src/services/bluesky-key-service.ts`
  - Token Service: `apps/server-cloud/src/services/bluesky-token-service.ts`
  - State Store: `apps/server-cloud/src/services/bluesky-state-store.ts`
  - Metadata Routes: `apps/server-cloud/src/routes/oauth-metadata.ts`
  - Identity Routes: `apps/server-cloud/src/routes/identity.ts`
- **Related ADRs**:
  - ADR-035: Logto Integration & Unified Auth - Social connector integration
  - ADR-022: Key Management Architecture - Vault storage for keys/tokens
  - ADR-003: Encryption Strategy - Token encryption in Vault

---

**This ADR establishes Bluesky/AT Protocol OAuth integration as a Logto social connector with confidential client authentication, PAR/PKCE/DPoP security, and Vault-backed token storage.**


