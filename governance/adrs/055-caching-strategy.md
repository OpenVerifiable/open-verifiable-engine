# ADR 055: Caching Strategy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0011  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0011) as it describes infrastructure patterns for caching applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 055
Title: Caching Strategy
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [054, 058, 060]
BusinessImpact: >-
  - Reduces DB load and improves API response times
Runbook: |
  - Check Redis cluster health
  - Flush or rebuild cache if stale data detected
---

## Context
High-frequency reads of metadata (vault listings, content summaries) can overload the database. A caching layer will improve response times.

## Decision
Adopt Redis as the primary cache store. Cache vault metadata and recent activity feeds with TTLs of 5 minutes. Invalidate caches on write events via a `CacheInvalidation` message on the event bus.

## Mission Alignment & Principle Coverage

### Creator First, Always
Sub-second API responses improve **creator outcomes**.  Cache TTLs and invalidation policies will be iterated based on direct **creator feedback** rather than vanity metrics.

### User Sovereignty
Cache layers store only deterministic copies of data that users can **export** or purge via vault controls, guaranteeing **no lock-in**.

### Proof-First Trust
Write-path invalidation events are logged in a DID-signed **audit log**; cache stamps include a **cryptographic** hash of the source row for verifiability.

### Inclusive Integration
Edge replicas shorten round-trip latency on **low-bandwidth** mobile links, and cache headers respect **accessibility** requirements for limited-data devices.

### Community Collaboration
Redis Helm charts, cache middleware, and benchmark scripts live in public repos inviting **community** pull-requests and collaboration.

### Empowerment Over Extraction
OriginVault will publish **transparent pricing** for cache tiers, capping overage fees and avoiding **hidden fees** that extract undue value.

### Privacy by Design
Personally identifiable data is excluded from cache keys; sensitive payloads expire quickly, respecting **data minimization** and **consent**.

### Modular & Open-Source Foundation
Caching libraries (`ov-cache-kit`) are **modular** NPM packages released under Apache-2.0, enabling integrators to swap back-ends without proprietary constraints.

### Security First
Mutual-TLS between application and Redis, role-based ACLs, and encrypted at-rest keys uphold a **secure by default** stance.

### Resilience by Design
Read-through fallbacks and circuit-breaker retries ensure graceful degradation when cache nodes are unavailable, exemplifying **resilience by design**.

## Consequences
**Positives:** reduced DB load, faster API responses
**Negatives:** added operational component, cache consistency challenges

**Trade-offs:** TTL-based freshness vs. event-driven invalidation complexity.

## Business Impact
- Required for MVP: ensures fast user experience and scalable API
- Supports future real-time features

## Runbook Stub
1. Check Redis dashboard for errors
2. Flush cache if stale or corrupted
3. Restart cache service if unresponsive

## References
- ADR-054: Database Architecture Strategy
- ADR-058: Schema-Driven API Architecture
- ADR-060: Event-Driven Architecture Strategy


