# ADR 054: Database Architecture Strategy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0010  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0010) as it describes infrastructure patterns for database architecture applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 054
Title: Database Architecture Strategy
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [005, 028, 053, 055]
BusinessImpact: >-
  - Enables reliable storage and querying of all user, vault, and trust data
Runbook: |
  - Check PostgreSQL and Redis service health
  - Monitor DB replication lag and failover if needed
---

## Context
We require relational data (users, vault metadata) and high-performance queries on trust graphs.

## Decision
Primary RDBMS: PostgreSQL with JSONB for flexible fields. Use Redis for caching hot reads and Celery for event queues. Introduce Neo4j only if trust graph queries exceed 10K nodes.

## Consequences
**Positives:** proven tech, flexible schema, caching
**Negatives:** multiple moving parts, learning curve for Neo4j

**Trade-offs:** start simple, add graph DB later.

## Mission Alignment & Principle Coverage

### Creator First, Always
Schema decisions focus on fast **creator outcomes**—sub-second queries for vault dashboards—validated via regular **creator feedback** sessions.

### User Sovereignty
Backups include vault-scoped exports so users can **export** or **delete** their data, ensuring **no lock-in** and full **data portability**.

### Proof-First Trust
Write-paths emit change events signed with a service DID; hashed row digests are logged in an append-only **audit log** for **cryptographic** verification.

### Inclusive Integration
Read replicas close to edge regions reduce latency on **low-bandwidth** mobile connections; query APIs enforce WCAG-AA **accessibility** pagination patterns.

### Community Collaboration
Terraform modules, migration scripts, and observability dashboards live in public repos, welcoming **community** PRs and **collaboration** on performance tweaks.

### Empowerment Over Extraction
Database architecture empowers user data ownership rather than extracting maximum platform control through data lock-in.

### Privacy by Design
Row-level encryption, **consent**-driven data retention policies, and role-based access ensure **privacy by default** compliance (GDPR/CCPA).

### Modular Open Source
Database components are modular and built on open source foundations, enabling alternative implementations and preventing vendor lock-in.

### Security First
TLS-only connections, rotating service accounts, and quarterly penetration tests uphold a **secure by default** data layer.

### Resilience by Design
Streaming replication, automated failover, and offline write queues provide **graceful degradation** during network partitions.

## Business Impact
- Core to MVP: all user and vault data must be reliably stored and queried
- Supports future trust graph analytics

## Runbook Stub
1. Check PostgreSQL and Redis dashboards for errors
2. Promote replica if primary DB fails
3. Alert DB ops if replication lag > 1min

## References
- ADR-005: Storage Abstraction
- ADR-028: Two-Tier Storage Architecture
- ADR-053: Object Storage Solution
- ADR-055: Caching Strategy


