# ADR 079: Service DID Identity & Domain Binding

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0053  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0053) as it describes infrastructure patterns for service DID identity applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 079
Title: Service DID Identity & Domain Binding
Date: 2025-06-23
Status: Accepted
Priority: Phase-2
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [078, 022]
BusinessImpact: >-
  - Establishes cryptographic identities for each microservice, enabling mTLS and decentralized trust
  - Allows services to resolve each other via DID methods, improving security and auditability
Alternatives:
  - X.509 certificates via Vault PKI (rejected: centralized CA, less portable)
  - Consul Connect mTLS only (rejected: no cross-cluster or cross-org DID compatibility)
Runbook: |
  1. Inspect service DIDs in Consul KV at `dids/services/{serviceName}`
  2. Rotate service key via `./scripts/rotate-service-did.sh {serviceName}`
  3. On key rotation, update Envoy sidecars to pull new DID document
---

## Context
As OriginVault grows, we need each microservice to present a verifiable, decentralized identity—not just an IP or X.509 cert. Using DIDs for services lets us:
- Bind domains and endpoints (`service.endpoint`) in the DID document
- Leverage the same SSI ecosystem (Cheqd trust registry) for service authentication
- Integrate with Consul for discovery and Envoy for mTLS

## Decision

1. **Certificate Inheritance**
   - All service DIDs inherit the public key from a central TLS certificate authority. The certificate's public key is stored as a DID Linked Resource (`linkedResource`) in each service's DID document, enabling proof that the DID is bound to the certificate.

2. **DID Method**
   - Use `did:cheqd` for service identities. Each deployment of a service (e.g. `content-manager`) uses a DID like `did:cheqd:svc-content-manager`.

3. **DID Document Structure**
   - **`service`** entries point to the service's domain or IP (e.g. `https://content.api.originvault.box`).
   - **`verificationMethod`** references the public key, inherited from the central certificate.
   - **`linkedResource`** includes the TLS certificate public key as a DID Linked Resource for cryptographic verification.
   - Additional **`linkedResource`** entries list auxiliary endpoints (health, metrics).

4. **Resolution & Caching**
   - Store each DID Document in Cheqd's trust registry.
   - Cache resolved documents in Consul KV under `dids/services/{serviceName}` with a TTL of 5 minutes.

5. **Consul & Envoy Integration**
   - On service startup, fetch its DID document from Consul KV and inject the inherited public key into Envoy sidecar config for mTLS and TLS termination.
   - Consul health checks validate that the DID document's `service.endpoint` aligns with the registered IP:port.

Emit these DID documents as part of service registration events in Consul.

## Consequences

**Positives:**
- Decentralized, tamper-evident service identities across clusters and clouds
- Unified SSI governance model extends to infrastructure
- Simplifies cross-org trust (other parties can resolve service DIDs)

**Negatives:**
- Onboarding complexity: generating and managing service DIDs
- Additional Consul KV entries and Envoy configuration steps

**Trade-offs:**
We accept extra "SSI plumbing" to gain a future-proof, interoperable service identity layer, at the cost of setup complexity and slight startup latency.

## Mission Alignment & Principle Coverage

- **Creator First**: Service DIDs improve creator outcomes by ensuring reliable microservice provenance validated through creator feedback.
- **User Sovereignty**: Consumers maintain user control by inspecting and revoking service certificates; no vendor lock-in thanks to DID standards.
- **Proof-First Trust**: Each service binding emits a verifiable credential and cryptographic audit log entry.
- **Inclusive Integration**: Lightweight DID resolution works on low-bandwidth mobile networks ensuring inclusive integration.
- **Community Collaboration**: The DID binding scripts are open source and developed with public roadmap inviting community collaboration.
- **Empowerment Over Extraction**: Transparent pricing for domain verification avoids hidden fees and supports fair value.
- **Privacy by Design**: Only minimal service metadata is published; logs comply with GDPR via consented disclosure.
- **Modular & Open-Source Foundation**: Binding tooling is modular open source preventing vendor lock-in.
- **Security First**: Mutual-TLS, encrypted credentials and regular audits ensure secure-by-default service identity.
- **Resilience by Design**: Offline caches ensure DID resolution and graceful degradation during network partitions.

## References
- ADR-022: Key Management Architecture
- ADR-078: Service Discovery & Load Balancing


