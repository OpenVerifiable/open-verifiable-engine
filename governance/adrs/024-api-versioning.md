# ADR 024: API Versioning & Discovery Strategy

**Status**: Accepted
**Date**: 2025-11-28
**Deciders**: Core Engineering Team

## Context

The Open Verifiable Engine (OVE) exposes a REST API for credential issuance, verification, and management. As the engine evolves, we need a strategy to manage API changes without breaking existing clients (Federated Trust Network nodes, storage providers, verifiers).

ADR-017 introduced the `.well-known/presentation` endpoint for discovery, but did not fully define the versioning strategy.

We need to decide:
1.  **Versioning Scheme**: How versions are exposed (URL path, headers, etc.).
2.  **Discovery**: How clients find the correct API version.
3.  **Lifecycle**: How deprecation and sunsetting are handled.

## Decision

We will use **URI Path Versioning** (e.g., `/api/v1/...`) combined with **Semantic Versioning** in the OpenAPI specification, and leverage the **Well-Known Discovery** endpoint to publish available versions.

### Architecture

1.  **URI Path Versioning**:
    All API routes will be prefixed with the major version number.
    -   `POST /api/v1/credentials/issue`
    -   `GET /api/v1/verify`

    This provides clear isolation between breaking changes. Minor and patch updates (non-breaking) will occur within the same `vN` prefix.

2.  **Well-Known Discovery Update**:
    The `/.well-known/presentation` (or `/.well-known/ove-configuration`) endpoint will list available API versions.
    
    ```json
    {
      "service": "Open Verifiable Engine",
      "versions": [
        {
          "version": "v1",
          "status": "active",
          "baseUrl": "https://engine.example.com/api/v1",
          "specUrl": "https://engine.example.com/api/v1/spec"
        }
      ],
      "latest": "v1"
    }
    ```

3.  **OpenAPI Specification**:
    Each version will expose its own OpenAPI (Swagger) specification at `/api/v{N}/spec` (and UI at `/api/v{N}/docs`).
    This spec is anchored as a DID-Linked Resource (DLR) as per ADR-020 for immutability and auditability.

4.  **Deprecation Header**:
    Responses from deprecated versions will include standard HTTP headers:
    -   `Deprecation: <date>`
    -   `Link: <new-url>; rel="successor-version"`

### Lifecycle Policy

-   **Active**: Current supported version.
-   **Deprecated**: Supported but planned for removal. Announcements made 6 months prior to removal.
-   **Sunset**: API endpoints return `410 Gone`.

## Rationale

### Clarity & Tooling
URI Path Versioning (`/v1/`) is the most explicit and widely supported method for tooling (proxies, caches, logging). While Header-based versioning is more "RESTful", it complicates caching and browser-based testing.

### Discovery
By publishing versions in the well-known configuration, federated nodes can automatically discover and negotiate the highest compatible version they support.

### Auditability
Anchoring the OpenAPI spec for each version as a DLR (ADR-020) ensures that the contract for any given version is immutable and verifiable, which is critical for a trust engine.

## Consequences

### Positive
-   **Predictability**: Clients know exactly which version they are using.
-   **Parallel Support**: Can run v1 and v2 simultaneously during migration.
-   **Discoverability**: Automated tools can find API capabilities.
-   **Verification**: API contracts are signed and anchored.

### Negative
-   **Code Duplication**: May require maintaining parallel route handlers for different versions.
-   **URL Clutter**: URLs become longer.

## References

-   **ADR-017**: API Well-Known Presentation
-   **ADR-020**: Proof Anchoring via DLRs
-   **RFC 8594**: The Sunset HTTP Header Field













