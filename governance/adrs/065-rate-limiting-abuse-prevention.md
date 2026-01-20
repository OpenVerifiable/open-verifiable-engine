# ADR 065: Rate Limiting & Abuse Prevention

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0038  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0038) as it describes infrastructure patterns for rate limiting and abuse prevention applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 065
Title: Rate Limiting & Abuse Prevention
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [059]
BusinessImpact: >-
  - Protects platform stability and fairness for all users
Runbook: |
  - Check Kong rate limiting plugin metrics
  - Adjust quotas or unblock users if false positives detected
---

## Mission Alignment & Principle Coverage

- **Creator First**: Rate limiting protects platform health, ensuring better creator outcomes and is refined through ongoing creator feedback.
- **User Sovereignty**: Users maintain user control; they can export or delete usage data, avoiding lock-in and supporting data portability.
- **Proof-First Trust**: Each limitation decision is recorded as a verifiable credential and stored as a cryptographic proof in an append-only audit log.
- **Inclusive Integration**: Policies respect accessibility and remain effective on low-bandwidth mobile networks for inclusive international reach.
- **Community Collaboration**: The rate-limiting plugins are open source, governed via a public roadmap and community collaboration.
- **Empowerment Over Extraction**: Transparent pricing and fair value tiers prevent hidden fees while supporting revenue sharing where applicable.
- **Privacy by Design**: Only minimal request metadata is logged under explicit consent in full compliance with GDPR.
- **Modular & Open-Source Foundation**: Implementation is modular, composable open source with no vendor lock-in.
- **Security First**: Enforcement logic uses encryption and strong authentication, maintaining a secure-by-default posture.
- **Resilience by Design**: Graceful degradation and offline-tolerant queues keep the gateway functional during network interruptions.

## Context
Prevent malicious or accidental overuse of APIs by tenants or bad actors.

## Decision
Implement rate limiting at the Kong gateway per DID and per IP. Use dynamic quotas for premium vs. free tiers and integrate abuse detection via custom plugins.

## Consequences
**Positives:** protects backend, enforces fair use
**Negatives:** risk of false positives, additional gateway logic

**Trade-offs:** strict limits vs. user experience.

## Business Impact
- Required for MVP: ensures platform stability and fair access
- Supports future abuse detection and premium features

## Runbook Stub
1. Check Kong rate limiting plugin metrics
2. Adjust quotas or unblock users if false positives detected
3. Escalate to support if abuse patterns persist

## References
- ADR-059: API Gateway Pattern


