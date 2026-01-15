# ADR 057: Backup & Disaster Recovery

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0046  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0046) as it describes infrastructure patterns for backup and disaster recovery applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 057
Title: Backup & Disaster Recovery
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [053, 054]
BusinessImpact: >-
  - Ensures data resilience and business continuity
Runbook: |
  - Check backup job and restore test logs for errors
  - Initiate restore drill if backup integrity is in doubt
---

## Mission Alignment & Principle Coverage

- **Creator First**: Reliable backups protect creator outcomes; roadmap prioritised via creator feedback.
- **User Sovereignty**: Vault owners have user control to export or delete backups ensuring data portability and no lock-in.
- **Proof-First Trust**: Each backup snapshot is hashed and logged as a verifiable credential in an audit log for cryptographic proof.
- **Inclusive Integration**: Restore tools are optimised for low-bandwidth operations so inclusive international teams can recover quickly.
- **Community Collaboration**: Backup scripts and Terraform modules are open source welcoming community collaboration.
- **Empowerment Over Extraction**: Transparent pricing on storage tiers avoids hidden fees and supports fair value.
- **Privacy by Design**: Backups are encrypted by default, retention policies respect consent and GDPR requirements.
- **Modular & Open-Source Foundation**: Backup tooling is modular open source enabling operators to swap providers without vendor lock-in.
- **Security First**: Encryption, authenticated restores and regular penetration tests ensure secure-by-default backups.
- **Resilience by Design**: Off-site copies and automated drills guarantee graceful degradation and quick recovery under failure.

## Context
Data loss from infrastructure failures or human error must be mitigated.

## Decision
Schedule daily backups for PostgreSQL and MinIO snapshots, stored in encrypted S3 bucket. Define RTO of 1 hour and RPO of 24 hours. Test recovery quarterly via automated drills.

## Consequences
**Positives:** data resilience, compliance support
**Negatives:** storage costs, recovery process complexity

**Trade-offs:** RTO/RPO targets vs. backup storage expense.

## Business Impact
- Required for MVP: ensures all critical data can be restored after failure
- Supports future compliance and audit needs

## Runbook Stub
1. Check backup job and restore test logs for errors
2. Initiate restore drill if backup integrity is in doubt
3. Escalate to infra team if RTO/RPO targets are missed

## References
- ADR-053: Object Storage Solution
- ADR-054: Database Architecture Strategy


