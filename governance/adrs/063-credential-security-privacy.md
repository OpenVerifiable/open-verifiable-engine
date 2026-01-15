# ADR 063: Credential Security & Privacy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0027  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0027) as it describes infrastructure patterns for credential security and privacy applicable to all OVE-based products, not specific to OriginVault product.

**Note:** This ADR consolidates with OVE ADR-003 (Encryption Strategy) and ADR-019 (Evidence Storage & Selective Disclosure). This ADR focuses on credential-specific security patterns.

---

ADR: 063
Title: Credential Security & Privacy
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [security_first, privacy_by_design, user_sovereignty, proof_first_trust, modular_open_source, inclusive_integration, community_collaboration, creator_first, resilience_by_design, empowerment_over_extraction]
Related_ADRs: [003, 019, 022, 023, 025]
BusinessImpact: >-
  - Protects user identity and sensitive data, supporting compliance
Runbook: |
  - Check encryption key status in Vault
  - Rotate keys if compromise is detected
---

## Context
VCs contain sensitive identity data and must be stored and transmitted securely.

## Decision
Encrypt VC payloads at rest using AES-256-GCM with keys in Vault. Transmit via TLS. Implement selective disclosure using JSON-LD framing and zero-knowledge proofs where supported.

## Consequences
**Positives:** data confidentiality, privacy-preserving proofs
**Negatives:** cryptographic complexity, performance impact

**Trade-offs:** privacy vs. system complexity.

## Business Impact
- Required for MVP: ensures user data is protected and compliant
- Supports future privacy-preserving features

## Runbook Stub
1. Check Vault logs for key access anomalies
2. Rotate encryption keys if compromise is detected
3. Escalate to security team if privacy breach suspected

## Mission Alignment & Principle Coverage

### Creator First, Always
We will design credential flows that **prioritise creator outcomes**—private proofs that can be embedded in content without adding friction.  **Creator feedback** sessions will guide UX tweaks each sprint.

### User Sovereignty
All verifiable credentials are encrypted with keys that **users control**, and they can **export** or **delete** them at any time ensuring **no lock-in**.

### Proof-First Trust
Every credential is backed by a DID-signed **cryptographic** proof which can be verified in an open **audit log** or **trust registry**.

### Inclusive Integration
Credential interactions degrade gracefully on **low-bandwidth** connections, and the UI follows WCAG-AA **accessibility** guidelines so all users can participate.

### Community Collaboration
Encryption helpers and selective-disclosure libraries will be published under an **open source** licence and developed via public roadmap to invite **community** contributions.

### Empowerment Over Extraction
Credential storage features will always be free of **opaque fees**; advanced verification tiers will use **transparent pricing** with **revenue sharing** for ecosystem tooling authors.

### Privacy by Design
Default payload encryption, data minimisation, and optional **consent** prompts keep personal data fully **privacy-preserving** and compliant with **GDPR**/**CCPA**.

### Modular & Open-Source Foundation
Components are **modular**, published as composable NPM packages (e.g., `@originvault/ov-cred-secure`) so integrators can mix-and-match without facing vendor barriers.

### Security First
AES-256-GCM encryption, rotating KMS keys, and continuous penetration tests uphold a **secure by default** stance.

### Resilience by Design
Offline issuance caches and retry queues ensure credentials remain usable on intermittent networks, fulfilling **resilience by design**.

## References
- ADR-003: Encryption Strategy
- ADR-019: Evidence Storage & Selective Disclosure
- ADR-022: Key Management Architecture
- ADR-023: Credential Canonicalization
- ADR-025: Selective Disclosure Phases


