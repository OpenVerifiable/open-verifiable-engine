# ADR 075: Contract Testing Strategy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0045  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0045) as it describes infrastructure patterns for contract testing applicable to all OVE-based products, not specific to OriginVault product.

**Note:** This ADR consolidates with ADR-074 (Testing Strategy Across Services). ADR-074 covers cross-service integration testing, while this ADR focuses specifically on contract testing patterns.

---

ADR: 075
Title: Contract Testing Strategy
Date: 2025-06-23
Status: Accepted
Priority: Phase-2
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [073, 074]
BusinessImpact: >-
  - Prevents breaking changes and ensures API compatibility as services evolve
Runbook: |
  - Check Pact broker and CI contract test logs
  - Block merges if contract verification fails
---

## Context
APIs evolve independently, risking breaking changes for consumers.

## Decision
Implement Pact for consumer-driven contract tests. Store contracts in a broker, and enforce CI checks that providers verify pacts before merge.

## Consequences
**Positives:** aligns provider and consumer expectations, reduces runtime errors
**Negatives:** extra CI steps, contract maintenance

**Trade-offs:** early contract validation vs. added process.

## Business Impact
- Not required for MVP, but critical for long-term API reliability
- Supports future scaling and onboarding

## Runbook Stub
1. Check Pact broker and CI contract test logs
2. Block merges if contract verification fails
3. Escalate to QA if contract drift is detected

## References
- ADR-073: Testing & Validation Strategy
- ADR-074: Testing Strategy Across Services


