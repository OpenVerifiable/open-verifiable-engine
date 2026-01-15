# ADR 078: Service Discovery & Load Balancing

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0034  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0034) as it describes infrastructure patterns for service discovery and load balancing applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 078
Title: Service Discovery & Load Balancing
Date: 2025-06-23
Status: Accepted
Priority: Phase-2
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [077, 079]
BusinessImpact: >-
  - Enables dynamic routing and resilience for microservices as the platform grows
Runbook: |
  1. Check Consul dashboard for service registration status:
     ```bash
     consul members
     ```
  2. Inspect Envoy sidecar metrics in Grafana for request latency and healthy hosts.
  3. If discovery fails, switch to static routes via:
     ```bash
     kubectl apply -f k8s/static-routing.yaml
     ```
  4. Escalate to infrastructure team if service mesh remains degraded for > 5 minutes.
---

## Context
Microservices need to dynamically locate each other and distribute traffic evenly.

## Decision
- **Service Discovery:** Use Consul to register and discover service instances.
- **Sidecar Load Balancing:** Deploy Envoy as a sidecar proxy alongside each service. Envoy fetches healthy endpoints from Consul and performs client-side load balancing and health checks.

Emit service registration events to allow dynamic updates without relying on static routing configurations.

## Consequences
**Positives:**
- Automatic registration/deregistration of service instances
- Resilience through health-checked client-side load balancing
- Foundation for advanced traffic management (canary, A/B routing)

**Negatives:**
- Additional infrastructure and operational complexity
- Learning curve for teams unfamiliar with service meshes

**Trade-offs:**
Gained dynamic routing and resilience at the cost of increased infra and operational overhead.

## References
- ADR-077: Performance & Scalability Strategy
- ADR-079: Service DID Identity & Domain Binding


