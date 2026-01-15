# ADR 064: Secrets Management Strategy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0037  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0037) as it describes infrastructure patterns for secrets management applicable to all OVE-based products, not specific to OriginVault product.

**Note:** This ADR consolidates with OVE ADR-022 (Key Management Architecture). This ADR focuses on general secrets management, while ADR-022 covers cryptographic key management specifically.

---

ADR: 064
Title: Secrets Management Strategy
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [022, 046]
BusinessImpact: >-
  - Protects sensitive credentials and keys, supporting compliance and security
Runbook: |
  - Check Vault health and access logs
  - Rotate secrets if compromise is detected
---

## Context
API keys, DB credentials, and private keys must be stored securely.

## Decision
Use HashiCorp Vault as the central secrets store, integrated with Kubernetes or Consul templates for dynamic secrets. Rotate credentials quarterly.

## Consequences
**Positives:** secure secret storage, audit logs
**Negatives:** Vault operational overhead

**Trade-offs:** security vs. complexity.

## Business Impact
- Required for MVP: ensures all secrets are protected and auditable
- Supports future compliance and automation

## Runbook Stub
1. Check Vault health and access logs
2. Rotate secrets if compromise is detected
3. Escalate to security team if unauthorized access detected

## Mission Alignment & Principle Coverage

- **Creator First**: Secrets management protects creator data and API keys; key rotation policies are refined through creator feedback.
- **User Sovereignty**: Vault owners control their encryption keys and can export/backup secrets without vendor lock-in.
- **Proof-First Trust**: Every secret access and rotation is logged as a verifiable credential in cryptographic audit trails.
- **Inclusive Integration**: Secret access APIs work reliably on low-bandwidth networks for globally distributed development teams.
- **Community Collaboration**: Key management policies and rotation scripts are open source, inviting community security review.
- **Empowerment Over Extraction**: Secrets architecture empowers user control rather than extracting access for platform surveillance.
- **Privacy by Design**: Secrets are encrypted at rest and in transit; zero-knowledge architecture prevents platform access to user keys.
- **Modular Open Source**: Secret storage backends are modular and can integrate with alternative open source key management systems.
- **Security First**: Core security principle; multi-factor authentication, hardware security modules, and key rotation are mandatory.
- **Resilience by Design**: Secret access remains functional during outages with cached encrypted secrets and offline key derivation.

## References
- ADR-022: Key Management Architecture
- ADR-046: Production Key Management with HashiCorp Vault


