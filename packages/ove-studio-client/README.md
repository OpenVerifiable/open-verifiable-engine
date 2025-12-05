# ove-studio-client

HTTP client for interacting with cheqd-studio, which provides DID, VC, and DLR (DID Linked Resource) operations on cheqd-testnet.

## Testing

### Unit Tests (Mocked)

Run unit tests with mocked Studio API:

```bash
npm test
# or
npm run test:unit
```

These tests use mocked `fetch` calls and don't require a running Studio instance.

### Integration Tests (Real cheqd-studio)

Integration tests connect to a real cheqd-studio instance connected to cheqd-testnet.

#### Prerequisites

1. **Start cheqd-studio** (via docker-compose or standalone):
   ```bash
   cd tools/dev-cluster
   docker-compose up studio
   ```

2. **Verify Studio is running**:
   ```bash
   curl http://localhost:3003/swagger/json
   ```

3. **Optional: Set TEST_ISSUER_DID** for anchoring tests:
   ```bash
   export TEST_ISSUER_DID="did:cheqd:testnet:your-issuer-did"
   ```

#### Running Integration Tests

```bash
# Set Studio URL (defaults to http://localhost:3003)
export CHEQD_STUDIO_URL=http://localhost:3003

# Run integration tests
npm run test:integration
```

Integration tests will automatically skip if Studio is not available.

## Environment Variables

- `CHEQD_STUDIO_URL`: Base URL for cheqd-studio (default: `http://localhost:3003`)
- `TEST_ISSUER_DID`: DID to use for anchoring tests (optional)

## API Methods

### `issueCredential(options)`
Issues a Verifiable Credential via Studio.

### `anchorProof(options)`
Anchors a proof (PoU or C2PA) as a DLR on cheqd-testnet.

### `getTrustList(listName)`
Fetches a trust list from Studio (e.g., trusted C2PA signers).

### `resolveDid(did)`
Resolves a DID (placeholder implementation).











