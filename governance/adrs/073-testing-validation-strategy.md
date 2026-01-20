# ADR 073: Testing & Validation Strategy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0043  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0043) as it describes infrastructure patterns for testing and validation applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 073
Title: Testing & Validation Strategy
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [069, 072, 074, 075]
BusinessImpact: >-
  - Ensures code quality and prevents regressions for all services
Runbook: |
  - Check CI test coverage and failure logs
  - Block merges if coverage drops below threshold
---

## Context
Ensuring code quality and preventing regressions across services and libraries.

## Decision
Adopt a testing pyramid: unit tests with Jest, integration tests with testcontainers (spinning up dependent services), and end-to-end tests with Cypress. Enforce 80% coverage minimum, measured in CI.

## Consequences
**Positives:** high confidence in code changes
**Negatives:** longer CI times, maintenance of test suites

**Trade-offs:** testing depth vs. developer velocity.

## Business Impact
- Required for MVP: ensures all code is reliable and maintainable
- Supports future scaling and onboarding

## Runbook Stub
1. Check CI dashboards for test failures and coverage
2. Block merges if coverage drops below threshold
3. Escalate to QA if repeated failures occur

## References
- ADR-069: CI/CD Pipeline Strategy
- ADR-072: Development Environment Strategy
- ADR-074: Testing Strategy Across Services
- ADR-075: Contract Testing Strategy


