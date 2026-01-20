# ADR 074: Testing Strategy Across Services

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0044  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0044) as it describes infrastructure patterns for cross-service testing applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 074
Title: Testing Strategy Across Services
Date: 2025-06-23
Status: Accepted
Priority: Phase-2
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [073, 075]
BusinessImpact: >-
  - Ensures microservices remain compatible and reliable as the platform grows
Runbook: |
  - Check contract test broker and integration pipeline logs
  - Block releases if contract tests fail
---

## Context
Microservices must be tested both in isolation and as part of integrated workflows.

## Decision
Use contract testing (Pact) between services to verify API contracts. Combine with shared test pipelines that deploy services in a test namespace and execute integration scenarios via REST and GraphQL calls.

## Consequences
**Positives:** catch contract drift early, maintain service compatibility
**Negatives:** setup complexity, versioning of contracts

**Trade-offs:** reliability vs. initial integration overhead.

## Business Impact
- Not required for MVP, but critical for long-term microservice reliability
- Supports future scaling and onboarding

## Runbook Stub
1. Check contract test broker and integration pipeline logs
2. Block releases if contract tests fail
3. Escalate to QA if contract drift is detected

## References
- ADR-073: Testing & Validation Strategy
- ADR-075: Contract Testing Strategy


