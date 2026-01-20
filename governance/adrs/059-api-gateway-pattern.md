# ADR 059: API Gateway Pattern

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0013  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0013) as it describes infrastructure patterns for API gateway applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 059
Title: API Gateway Pattern
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [017, 024, 058, 064]
BusinessImpact: >-
  - Centralizes auth, rate limiting, and routing for all APIs
Runbook: |
  - Check Kong gateway health
  - Fail over to backup gateway if primary is degraded
---

## Context
Multiple microservices require consistent auth enforcement, rate limiting, and routing.

## Decision
Implement Kong as the central API gateway. Use Kong plugins for JWT auth (binding to Cheqd session VCs), rate limiting by user DID, and request logging.

## Consequences
**Positives:** unified entrypoint, simplified policy enforcement
**Negatives:** single point of failure, added latency layer

**Trade-offs:** centralized control vs. gateway complexity.

## Business Impact
- Required for MVP: ensures secure, consistent access to all APIs
- Supports future scaling and policy enforcement

## Runbook Stub
1. Check Kong dashboard for errors
2. Switch to backup gateway if primary is down
3. Alert ops if >5% 5xx errors in 10min

## References
- ADR-017: API Well-Known Presentation
- ADR-024: API Versioning
- ADR-058: Schema-Driven API Architecture
- ADR-064: Rate Limiting & Abuse Prevention


