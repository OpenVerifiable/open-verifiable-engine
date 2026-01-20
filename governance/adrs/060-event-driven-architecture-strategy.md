# ADR 060: Event-Driven Architecture Strategy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0014  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0014) as it describes infrastructure patterns for event-driven architecture applicable to all OVE-based products, not specific to OriginVault product.

**Note:** This ADR overlaps with ADR-039 (Background Jobs Architecture) and ADR-056 (Queue Management Strategy). This ADR focuses on event-driven patterns, while ADR-039 covers job processing and ADR-056 covers queue infrastructure.

---

ADR: 060
Title: Event-Driven Architecture Strategy
Date: 2025-06-23
Status: Accepted
Priority: Phase-2
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [039, 056, 055]
BusinessImpact: >-
  - Enables scalable, decoupled cross-service workflows
Runbook: |
  - Check Kafka cluster health
  - Replay missed events from topic offsets if needed
---

## Context
Cross-service coordination (e.g., after VC issuance or content signing) needs reliable event propagation.

## Decision
Use Kafka as the event bus. Define topics: `vc-issued`, `content-signed`, `payment-processed`. Services subscribe and react to events for downstream processing.

## Consequences
**Positives:** high-throughput, decoupled services
**Negatives:** setup and operational overhead, operational learning curve

**Trade-offs:** consistency and scalability vs. complexity.

## Business Impact
- Not required for MVP, but critical for future scaling and real-time features
- Supports advanced analytics and automation

## Runbook Stub
1. Check Kafka dashboard for topic lag/errors
2. Replay events from last committed offset if consumers fall behind
3. Restart consumer group if stuck

## References
- ADR-039: Background Jobs Architecture
- ADR-055: Caching Strategy
- ADR-056: Queue Management Strategy


