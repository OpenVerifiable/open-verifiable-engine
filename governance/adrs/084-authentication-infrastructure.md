# ADR 084: Authentication Infrastructure

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0007 (Infrastructure portion)  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was extracted from OriginVault architecture-decision-records (ADR-0007) as it describes infrastructure patterns for authentication applicable to all OVE-based products, not specific to OriginVault product workflows.

The product-specific authentication workflow remains in OriginVault ADR-0007.

---

ADR: 084
Title: Authentication Infrastructure
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [035, 083]
BusinessImpact: >-
  - Enables secure authentication infrastructure for all OVE-based products
Runbook: |
  - Check authentication service health
  - Monitor session management and DID binding
---

## Context

OVE-based products require authentication infrastructure for user sign-in, session management, and DID verification. This includes:
- OAuth provider integration
- Session management
- DID binding and verification
- Secure token handling

## Decision

### Authentication Service
- **Use Logto** as the primary authentication service
- **Support multiple OAuth providers**: Google, Facebook, LinkedIn, Discord, GitHub
- **Generate unique user identifiers** from OAuth provider data
- **Integrate with DID systems** for identity binding

### Security Infrastructure
- **Mutual-TLS** between authentication service and backend
- **JWK key rotation** for token signing
- **Quarterly penetration tests** to maintain security posture
- **Secure token storage** with proper access controls

### Integration Points
- **Logto integration** for OAuth authentication
- **ov-id-sdk integration** for DID operations
- **Session VC issuance** for verifiable session credentials
- **Audit logging** for authentication events

## Consequences

### Positive
- **Reusable infrastructure** for all OVE-based products
- **Robust SSO** with multiple providers
- **Secure by default** with industry-standard practices
- **Modular design** enabling alternative providers

### Negative
- **Dependency on authentication service** (Logto)
- **Custom extensions needed** for DID binding
- **Operational overhead** for service management

### Trade-offs
- **Speed to market vs. vendor lock-in**: Mitigate via abstraction layer
- **Centralized vs. Decentralized**: Initial centralized auth enables seamless UX

## Mission Alignment & Principle Coverage

### Creator First, Always
Authentication infrastructure prioritises **creator outcomes**—sign-in in under 30 seconds—validated through recurring **creator feedback** studies.

### User Sovereignty
Users can **export** or **delete** their authentication linkage at any moment, guaranteeing **no lock-in** and full **data portability**.

### Proof-First Trust
Each login issues a DID-signed **verifiable credential** (session VC) stored in an append-only **audit log** and verified by downstream services.

### Inclusive Integration
The SDK degrades gracefully on **low-bandwidth** mobile networks and complies with WCAG-AA **accessibility** guidelines, broadening reach.

### Community Collaboration
Authentication integration glue code lives in a public repo; roadmap discussions occur in open RFCs, inviting **community** pull-requests.

### Empowerment Over Extraction
All core auth features remain free; premium tiers follow **transparent pricing** with caps, avoiding **hidden fees** and extractive practices.

### Privacy by Design
Only OAuth provider ID and DID bindings are stored; analytics require explicit **consent** and comply with **GDPR**/**CCPA**.

### Modular & Open-Source Foundation
Auth adapters and VC issuance middleware are released as **modular** NPM packages, preventing proprietary lock-in.

### Security First
Mutual-TLS between authentication service and backend, JWK key rotation, and quarterly penetration tests uphold a **secure by default** stance.

### Resilience by Design
Offline token caches and retry queues allow sign-ins to proceed when authentication service is temporarily unreachable, ensuring **graceful degradation**.

## References
- ADR-035: Logto Integration & Unified Auth
- ADR-083: Identity Onboarding Infrastructure
- OriginVault ADR-0007: Newsroom Authentication Workflow (product-specific)


