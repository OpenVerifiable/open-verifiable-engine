# ADR-044: Logto Endpoint Auto-Configuration

## Status

Accepted

## Context

Bluesky OAuth rejects redirect URIs containing `localhost` per RFC 8252 (OAuth 2.0 for Native Apps). When Logto constructs OAuth redirect URIs, it uses its configured `ENDPOINT` value. If this endpoint is not set or defaults to `http://localhost:3001`, Bluesky will reject PAR requests with:

```
"Use of \"localhost\" hostname is not allowed (RFC 8252), use a loopback IP such as \"127.0.0.1\" instead"
```

The Open Verifiable Engine uses ngrok for exposing local services to the internet during development. The ngrok domain for Logto is available via `NGROK_LOGTO_DOMAIN` environment variable, but this was not being used to configure Logto's endpoint.

## Decision

We will implement automatic endpoint configuration during `ove init` that:

1. **Detects the appropriate endpoint** from environment variables with priority:
   - `NGROK_LOGTO_DOMAIN` (highest priority) - Adds `https://` prefix if missing
   - `VITE_LOGTO_ENDPOINT` - Uses as-is
   - `ENDPOINT` - Uses as-is
   - Fallback to `http://127.0.0.1:3001` (RFC 8252 compliant)

2. **Auto-corrects localhost** - If any endpoint contains `localhost`, automatically replaces it with `127.0.0.1` and logs a warning

3. **Updates Logto configuration** via:
   - Admin API (if `/api/settings` endpoint exists)
   - Database fallback (updates `systems` table with key `oidc`)

4. **Integrates into provisioning**:
   - Shell script (`init-logto.sh`) - Early in initialization
   - TypeScript orchestrator (`reset-and-provision.ts`) - After Logto initialization completes

## Implementation

### Detection Logic

```typescript
export function detectLogtoEndpoint(): EndpointConfig {
  // Priority 1: NGROK_LOGTO_DOMAIN
  // Priority 2: VITE_LOGTO_ENDPOINT
  // Priority 3: ENDPOINT
  // Priority 4: Fallback to 127.0.0.1:3001
  
  // Auto-correct localhost to 127.0.0.1
  // Return endpoint, source, and warnings
}
```

### Configuration

```typescript
export async function configureLogtoEndpoint(
  apiClient: LogtoApiClient,
  config: EndpointConfig,
  dockerUtils?: DockerUtils
): Promise<void> {
  // Try API update first
  // Fallback to database update via DockerUtils
}
```

### Integration Points

1. **Shell Script** (`tools/dev-cluster/scripts/init-logto.sh`):
   - Called early in `main()` before `configure_urls()`
   - Updates database directly via `psql`

2. **TypeScript Orchestrator** (`tools/dev-cluster/src/reset-and-provision.ts`):
   - Called after `configureLogto()` completes
   - Uses Logto API client and DockerUtils

## Consequences

### Positive

- **RFC 8252 Compliance**: Redirect URIs automatically use compliant endpoints
- **Zero Manual Configuration**: Works out-of-the-box with ngrok domains
- **Developer Experience**: No need to manually set `ENDPOINT` in docker-compose
- **Automatic Correction**: Localhost is auto-corrected with clear warnings
- **Backward Compatible**: Falls back gracefully if auto-configuration fails

### Negative

- **Additional Complexity**: More code to maintain in provisioning
- **Database Dependency**: Requires PostgreSQL access for fallback
- **Potential Restart Required**: Logto may need restart to pick up endpoint changes

### Risks

- **API Endpoint May Not Exist**: Logto's `/api/settings` endpoint might not be available, requiring database fallback
- **Timing Issues**: Endpoint must be configured before connectors use it for redirect URIs
- **Environment Variable Conflicts**: Multiple env vars could cause confusion about which takes precedence

### Mitigations

- **Clear Priority Order**: Documented priority order reduces confusion
- **Comprehensive Logging**: All decisions and warnings are logged
- **Graceful Fallback**: Manual configuration still works if auto-config fails
- **Test Coverage**: Unit, integration, and E2E tests verify behavior

## Testing

- **Unit Tests**: 23 tests covering detection logic, priority order, localhost correction, edge cases
- **Integration Tests**: 10 tests covering API updates, database fallback, idempotency
- **E2E Tests**: 8 tests verifying redirect URI construction and RFC 8252 compliance

All tests pass and verify:
- Priority order is respected
- Localhost is auto-corrected
- Warnings are generated appropriately
- API and database updates work correctly

## References

- RFC 8252: OAuth 2.0 for Native Apps
- ADR-042: Bluesky/AT Protocol OAuth Integration
- Bluesky Setup Guide: `docs/bluesky-setup-guide.md`
- Implementation: `tools/dev-cluster/src/lib/logto-endpoint.ts`

