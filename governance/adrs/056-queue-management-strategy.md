# ADR 056: Queue Management Strategy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0012  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0012) as it describes infrastructure patterns for queue management applicable to all OVE-based products, not specific to OriginVault product.

**Note:** This ADR overlaps with ADR-039 (Background Jobs Architecture). This ADR focuses on queue infrastructure, while ADR-039 covers job processing patterns.

---

ADR: 056
Title: Queue Management Strategy
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [039, 060]
BusinessImpact: >-
  - Enables reliable background processing for all async tasks
Runbook: |
  - Check RabbitMQ service health
  - Purge stuck or dead-letter queues if needed
---

## Context
Background tasks (content DID minting, notifications, batch payments) must run asynchronously without blocking API threads.

## Decision
Use RabbitMQ as the message broker. Define queues for `ContentDIDQueue`, `NotificationQueue`, and `PaymentQueue`. Worker services will consume messages and acknowledge on success.

## Consequences
**Positives:** reliable task processing, decoupled services
**Negatives:** broker management overhead, potential message backlogs

**Trade-offs:** reliability vs. operational complexity.

## Business Impact
- Required for MVP: ensures async tasks do not block user flows
- Supports future scaling of background jobs

## Runbook Stub
1. Check RabbitMQ dashboard for queue depth and errors
2. Purge dead-letter queues if jobs are stuck
3. Restart worker services if not consuming

## References
- ADR-039: Background Jobs Architecture
- ADR-060: Event-Driven Architecture Strategy


