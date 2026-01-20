# ADR 035: Logto Integration & Unified Auth Strategy

**Status**: Accepted  
**Date**: 2025-01-14  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine (OVE) requires a flexible authentication system that supports:
1. **User Sessions**: Browser-based user authentication with OAuth/social login
2. **API Keys**: Privacy-preserving API authentication for programmatic access
3. **Multi-Provider**: Support for multiple identity providers (Google, GitHub, etc.)
4. **Customer Management**: Link users to cheqd Studio customers for token billing
5. **Webhook Integration**: Bootstrap Studio accounts on user registration
6. **DID Integration**: Bridge traditional auth with decentralized identity

We evaluated several authentication providers:
- **Auth0**: Enterprise-focused, expensive for indie/open-source projects
- **Keycloak**: Feature-rich but complex to self-host and maintain
- **Supabase Auth**: Tied to Supabase ecosystem
- **Logto**: Open-source, self-hostable, designed for modern apps (selected)

## Decision

We adopt **Logto** as the primary authentication provider with a **Unified Auth Middleware** strategy that bridges traditional JWT auth with privacy-preserving credential-based auth.

### Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                   Unified Auth Middleware                     │
│                   (/middleware/unified-auth.ts)               │
└─────┬───────────────────┬───────────────────┬────────────────┘
      │                   │                   │
      ▼                   ▼                   ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────────┐
│   Logto JWT  │  │  Studio API  │  │  Verifiable      │
│   (Bearer    │  │  Key (Bearer │  │  Presentation    │
│    ey...)    │  │    zkp_...)  │  │  (VP <base64>)   │
└──────┬───────┘  └──────┬───────┘  └──────┬───────────┘
       │                 │                  │
       ▼                 ▼                  ▼
┌──────────────────────────────────────────────────────┐
│              Authorization Decision                   │
│  - Extract userId, tenantId, scopes, roles           │
│  - Set req.auth context                              │
│  - Allow/deny based on policy                        │
└──────────────────────────────────────────────────────┘
```

### Components

#### 1. Logto Service (Identity Provider)
- **Purpose**: Primary user authentication and identity management
- **Deployment**: Self-hosted in dev-cluster, managed service for production
- **Features Used**:
  - **OAuth 2.0 / OIDC**: User authentication with JWT tokens
  - **Social Connections**: Google, GitHub, Discord login
  - **Management API**: M2M API for user data access
  - **Custom Data**: Store cheqd `customerId` in `user.customData.customer.id`
  - **Roles**: Admin, user, creator role management
  - **Webhooks**: PostRegister event for account provisioning

#### 2. Unified Auth Middleware
- **Purpose**: Accept multiple authentication methods
- **Implementation**: `apps/server-cloud/src/middleware/unified-auth.ts`
- **Supported Methods**:
  1. **Logto JWT** (`Bearer ey...`)
     - Standard OAuth 2.0 access token
     - Contains: `sub` (userId), `scope`, `tenant_id`, `roles`
     - Verified via JWKS endpoint
  2. **Studio API Key** (`Bearer zkp_...`)
     - Legacy/compatibility mode
     - Direct database lookup
     - No privacy features
  3. **Verifiable Presentation** (`VP <base64>`)
     - Privacy-preserving (preferred method)
     - AnonCreds with selective disclosure
     - Zero-knowledge proofs

- **Authentication Flow**:
  ```typescript
  export async function unifiedAuth(
    req, reply, apiKeyService, vpVerifier, logtoIssuer
  ): Promise<AuthContext | null> {
    const authHeader = req.headers.authorization;
    
    // Method 1: VP-based (privacy-preserving)
    if (authHeader.startsWith('VP ')) {
      return await requireVPAuth(req, reply, vpVerifier);
    }
    
    // Method 2: Studio API Key (legacy)
    if (authHeader.startsWith('Bearer zkp_')) {
      return await requireAPIKey(req, reply, apiKeyService);
    }
    
    // Method 3: Logto JWT (user sessions)
    if (authHeader.startsWith('Bearer ey')) {
      return await requireJWT(req, reply, token, logtoIssuer);
    }
  }
  ```

#### 3. Customer ID Management
- **Purpose**: Link Logto users to cheqd Studio customers for token billing
- **Storage**: `user.customData.customer.id` in Logto
- **Flow**:
  1. User registers via Logto (OAuth)
  2. Logto fires PostRegister webhook → Studio-Node
  3. Studio-Node transforms webhook → Studio API `/bootstrap`
  4. Studio creates customer → Returns customerId
  5. Studio-Node updates Logto user.customData
  6. OVE engine reads customerId from Logto for Studio API calls

- **Why Custom Data?**
  - Logto doesn't natively support "external customer IDs"
  - Custom data is mutable (can update after registration)
  - Accessible via Management API
  - Preserved across identity provider changes

#### 4. Studio-Node Webhook Transformation
- **Purpose**: Bridge Logto webhook format to Studio API expectations
- **Implementation**: `apps/studio-node/src/adapters/logto-adapter.ts`
- **Transformer Pattern** (OVE Node, ADR-032):
  ```typescript
  export class LogtoAdapter implements PayloadTransformer {
    validate(input: unknown): boolean {
      return LogtoWebhookSchema.safeParse(input).success;
    }
    
    async transform(input: unknown): Promise<StudioBootstrapPayload> {
      const webhook = LogtoWebhookSchema.parse(input);
      return {
        id: webhook.user.id,
        primaryEmail: webhook.user.primaryEmail,
        name: webhook.user.name || webhook.user.primaryEmail
      };
    }
  }
  ```

#### 5. Configuration Management
- **Purpose**: Centralized config with Vault integration
- **Implementation**: `apps/server-cloud/src/config.ts`
- **Hierarchy**:
  1. **Vault** (production secrets): Read from `ove/config/<key>`
  2. **Environment Variables** (development): Fallback for local dev
  3. **Defaults**: Hardcoded defaults for optional settings

- **Logto-Specific Config**:
  ```typescript
  // Authentication
  LOGTO_ISSUER           // OIDC issuer URL for JWT verification
  LOGTO_ENDPOINT         // Management API endpoint
  
  // M2M Credentials (for Management API)
  LOGTO_M2M_APP_ID       // Machine-to-machine app ID
  LOGTO_M2M_APP_SECRET   // Machine-to-machine app secret
  LOGTO_M2M_TOKEN        // Pre-generated M2M token (alternative)
  
  // Studio Integration
  LOGTO_STUDIO_M2M_APP_ID          // M2M app for Studio API
  LOGTO_STUDIO_M2M_APP_SECRET      // M2M secret for Studio API
  LOGTO_STUDIO_RESOURCE_URL        // Studio API resource URL
  
  // System Admin
  SYSTEM_ADMIN_USER_ID             // Admin user ID for bootstrap
  SYSTEM_ADMIN_CUSTOMER_ID         // Admin customer ID for tokens
  LOGTO_ADMIN_USERNAME             // Admin username for lookup
  ```

#### 6. JWT Verification
- **Library**: `jose` (OIDC-compliant)
- **Mechanism**: JWKS (JSON Web Key Set) validation
- **Implementation**:
  ```typescript
  const JWKS = createRemoteJWKSet(new URL(`${logtoIssuer}/oidc/jwks`));
  const { payload } = await jwtVerify(token, JWKS, { issuer: logtoIssuer });
  ```
- **Claims Extracted**:
  - `sub`: User ID
  - `scope`: OAuth scopes
  - `tenant_id`: Multi-tenant identifier (if present)
  - `roles` / `role_names`: User roles
  - `tier`: Subscription tier (free/pro/enterprise)

#### 7. Identity Endpoints
- **Purpose**: Expose verified identities from Logto to OVE apps
- **Implementation**: `apps/server-cloud/src/routes/identity.ts`
- **Endpoints**:
  - `GET /api/v1/identity/verified-identities`: All verified identities (CAWG format)
  - `GET /api/v1/identity/bluesky-profile`: Bluesky connection status and profile (see ADR-042)
- **Response** (CAWG format):
  ```json
  {
    "verifiedIdentities": [
      {
        "type": "cawg.social_media",
        "name": "John Doe",
        "address": "john@example.com",
        "provider": {
          "id": "google",
          "name": "Google",
          "type": "OAuthProvider"
        },
        "username": "johndoe",
        "method": "OAuth"
      }
    ]
  }
  ```

### Integration Points

#### Server-Cloud (Main Engine)
- **Unified Auth Middleware**: All protected routes use `unifiedAuth()`
- **JWT Verification**: `/api/v1/*` routes accept Logto JWTs
- **Customer ID Lookup**: DIDComm ingest fetches customerId from Logto
- **Identity Endpoints**: Expose verified OAuth identities

#### Studio-Node (Webhook Proxy)
- **Webhook Reception**: Receives Logto PostRegister webhook
- **Payload Transformation**: LogtoAdapter transforms to Studio format
- **Studio Bootstrap**: Calls Studio `/bootstrap` to create customer
- **Logto Update**: Updates user.customData with customerId

#### CLI / SDK
- **JWT Storage**: Store Logto access token from OAuth flow
- **Token Refresh**: Use refresh token for long-lived sessions
- **DIDComm Fallback**: Use DID-based auth if Logto unavailable

## Rationale

### Why Logto?

**Open Source**:
- Self-hostable, no vendor lock-in
- MIT license, transparent codebase
- Community-driven development

**Developer Experience**:
- Modern UI/UX for admin and user portals
- Well-documented REST API
- Webhook support for integrations
- Easy social login setup

**Feature Set**:
- OIDC compliance (JWT verification)
- Management API for programmatic access
- Custom data storage (for customerId)
- Role-based access control
- Multi-tenancy support

**Cost-Effective**:
- Free for self-hosted deployments
- Affordable cloud option for production
- No per-user pricing

**Technical Alignment**:
- TypeScript/Node.js native (like OVE)
- Postgres-backed (same stack as OVE)
- Docker-friendly (easy dev-cluster integration)

### Why Unified Auth?

**Migration Path**:
- Gradual migration from API keys → VPs
- Support legacy integrations during transition
- No breaking changes for existing clients

**Flexibility**:
- Different auth for different use cases:
  - Browser users → JWT
  - CLI tools → API keys or VPs
  - Federated nodes → VPs (privacy-preserving)

**Privacy Spectrum**:
- JWT: Standard, widely supported, but reveals userId
- API Key: Simple, but direct database lookup
- VP: Privacy-preserving, but requires wallet

### Why Custom Data for Customer ID?

**Logto Limitations**:
- No built-in "external ID" field
- User ID is auto-generated (UUID)
- Can't customize user ID format

**Custom Data Benefits**:
- Mutable (can update after registration)
- Accessible via Management API
- Persisted across provider changes
- No schema restrictions

**Alternative Rejected**:
- **Store mapping in OVE DB**: Would create sync issues, data duplication
- **Use Logto user ID as customerId**: Studio expects specific format

## Consequences

### Positive

- ✅ **Self-Hostable**: No dependency on external SaaS for core auth
- ✅ **Modern UX**: Great user experience for OAuth flows
- ✅ **Flexible Auth**: Supports JWT, API keys, and VPs
- ✅ **Studio Integration**: Seamless customer provisioning
- ✅ **Role Management**: Built-in RBAC for admin/user/creator
- ✅ **Social Login**: Easy Google/GitHub/Discord integration
- ✅ **Webhook Extensibility**: PostRegister event enables automation

### Negative

- ⚠️ **Additional Service**: Logto must be running for auth to work
- ⚠️ **Custom Data Complexity**: customerId management requires webhook
- ⚠️ **M2M Token Management**: Must maintain M2M credentials for Studio
- ⚠️ **Multi-Hop Auth**: JWT → Logto API → customerId adds latency
- ⚠️ **Docker Networking**: Logto service name resolution (logto: vs localhost:)

### Trade-offs

- **Simplicity vs Features**: More complex auth stack, but better UX
- **Self-Hosted vs Managed**: Operational overhead vs vendor dependency
- **JWT vs VP**: Standard auth vs privacy-preserving auth
- **Immediate vs Gradual**: Could have built DID-only auth, but JWT eases migration

## Alternatives Considered

### 1. Auth0
- **Rejected**: Expensive ($23/month + per-user fees), vendor lock-in
- **Reason**: Not sustainable for open-source / indie projects

### 2. Keycloak
- **Rejected**: Complex to configure and maintain
- **Reason**: Heavy Java stack, not aligned with TypeScript ecosystem

### 3. Supabase Auth
- **Rejected**: Tightly coupled to Supabase ecosystem
- **Reason**: Want flexibility to use any database/storage

### 4. Custom JWT Auth
- **Rejected**: Would require building OAuth flows, social login, etc.
- **Reason**: Reinventing the wheel, significant development effort

### 5. DID-Only Auth (No JWT)
- **Rejected**: Too big leap for users unfamiliar with DIDs
- **Reason**: JWT provides familiar OAuth flow, eases onboarding

## Implementation Details

### Logto Deployment

**Development** (Docker Compose):
```yaml
services:
  logto:
    image: svhd/logto:latest
    ports:
      - "3001:3001"
      - "3002:3002"
    environment:
      DB_URL: postgres://postgres:postgres@postgres:5432/logto
      ENDPOINT: http://localhost:3001
      ADMIN_ENDPOINT: http://localhost:3002
```

**Production** (Managed or Self-Hosted):
- Deploy behind HTTPS (required for OAuth)
- Configure custom domain (e.g., auth.openverifiable.org)
- Set up Redis for session storage
- Enable audit logs

### M2M Token Flow

1. Create M2M application in Logto admin
2. Assign Management API permissions
3. Get M2M credentials (appId + appSecret)
4. Exchange for access token:
   ```typescript
   const response = await fetch(`${logtoEndpoint}/oidc/token`, {
     method: 'POST',
     headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
     body: new URLSearchParams({
       grant_type: 'client_credentials',
       client_id: appId,
       client_secret: appSecret,
       resource: 'https://default.logto.app/api',
       scope: 'all'
     })
   });
   ```
5. Use token in Authorization header for Management API

### Webhook Setup

1. Configure webhook in Logto admin:
   - Event: `PostRegister`
   - URL: `https://studio-node/webhook/logto`
   - Headers: `Authorization: Bearer <webhook-secret>`

2. Studio-Node receives webhook:
   - Validate webhook signature
   - Transform via LogtoAdapter
   - Call Studio `/bootstrap`
   - Update Logto user.customData

### Error Handling

- **Logto Unavailable**: Fall back to API key auth, log warning
- **JWT Verification Failure**: Return 401 with clear error message
- **customerId Missing**: Use system admin customerId (for unauthenticated uploads)
- **M2M Token Expired**: Automatically refresh using client credentials

## Testing Strategy

### Unit Tests
- Mock JWT verification
- Test unified auth routing logic
- Test Logto adapter transformation

### Integration Tests
- Test JWT verification with real JWKS
- Test Logto Management API calls
- Test webhook transformation

### E2E Tests
- User registration → Studio bootstrap → customerId assignment
- OAuth login → JWT issuance → API access
- API key → VP migration flow

## Future Enhancements

1. **VP Migration Path**: Tools to help users migrate from API keys to VPs
2. **MFA Support**: Enable multi-factor auth via Logto
3. **Session Management**: Revoke sessions, device tracking
4. **Audit Logs**: Comprehensive auth event logging
5. **Federation**: SAML/OIDC federation with enterprise IdPs

## References

- **Logto Documentation**: https://docs.logto.io/
- **Logto GitHub**: https://github.com/logto-io/logto
- **OIDC Specification**: https://openid.net/connect/
- **Implementation**:
  - Unified Auth: `apps/server-cloud/src/middleware/unified-auth.ts`
  - Logto Adapter: `apps/studio-node/src/adapters/logto-adapter.ts`
  - Identity Routes: `apps/server-cloud/src/routes/identity.ts`
  - Config Manager: `apps/server-cloud/src/config.ts`
- **Related ADRs**:
  - ADR-010: Dual Stack (Veramo + Credo) - Complements with DID-based auth
  - ADR-015: Access as Credential - VP-based API keys (alternative to JWT)
  - ADR-032: OVE Node Architecture - Webhook transformation pattern
  - ADR-034: DIDComm Agent Architecture - DID-based auth integration
  - ADR-042: Bluesky/AT Protocol OAuth Integration - Social connector with PAR/PKCE/DPoP

---

**This ADR establishes Logto as the primary authentication provider with a unified auth middleware strategy that bridges traditional OAuth/JWT auth with privacy-preserving credential-based authentication.**

