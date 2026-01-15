# ADR 080: Issue & Feature Tracking

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0057  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0057) as it describes infrastructure patterns for issue and feature tracking applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 080
Title: Issue & Feature Tracking with FeatureBase
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [060]
BusinessImpact: >-
  - Centralizes bug reports and feature requests, improving visibility and ownership
  - Streamlines feedback loops between users, product, and engineering
Alternatives:
  - GitHub Issues only (rejected: limited workflow customization, lack of analytics)
  - Jira (rejected: heavyweight for early-stage team)
Runbook: |
  1. Verify FeatureBase instance health at `https://featurebase.originvault.box/health`.
  2. Inspect backlog query performance in the FeatureBase console.
  3. Rebuild indexes via `./scripts/featurebase-reindex.sh` if new issues don't appear.
---

## Context
OriginVault needs a lightweight, customizable system to collect, triage, and track bug reports and feature requests. The platform must offer rich search and analytics on issue metadata, but without the overhead of heavyweight enterprise tools.

## Decision
- **Adopt FeatureBase** (formerly Pilosa) as our issue and feature-tracking backend.
- **Data Model:**
  - Each ticket is stored as a document with fields: `id`, `title`, `description`, `type` (bug/feature), `status`, `priority`, `reporterDid`, `assigneeDid`, and `createdAt`.
- **API & UI:**
  - Expose a RESTful API (`/tickets`) for creating, updating, and querying tickets.
  - Build a React-based dashboard using Material-UI and RJSF that queries FeatureBase for real-time filtering and analytics.
- **Integration:**
  - Link tickets to user profiles via their DIDs.
  - Emit `TicketCreated`, `TicketUpdated`, and `TicketClosed` events on Kafka for audit and notification workflows.

## Consequences

**Positives:**
- Fast, scalable analytics on issue trends (by type, severity, module)
- Customizable schema and indexing for tailored workflows
- Lightweight compared to enterprise issue trackers

**Negatives:**
- Additional service to operate and secure
- Requires building custom UI and API layer atop FeatureBase

**Trade-offs:**
We accept the effort of developing and maintaining our own issue-tracking UI in exchange for flexible, high-performance querying and tight integration with our DID-based identity system.

## Mission Alignment & Principle Coverage

- **Creator First**: Issue tracking prioritises creator-reported problems and feature requests based on creator feedback metrics.
- **User Sovereignty**: Users can export their feature requests and voting data, maintaining control without platform lock-in.
- **Proof-First Trust**: Every issue and resolution is logged as a verifiable credential in cryptographic audit trails.
- **Inclusive Integration**: Tracking interfaces are accessible and function on low-bandwidth networks for inclusive participation.
- **Community Collaboration**: Issue templates and voting mechanisms are open source, inviting community collaboration on improvements.
- **Empowerment Over Extraction**: Feature prioritisation empowers user needs rather than extracting engagement for platform metrics.
- **Privacy by Design**: User feedback is collected with minimal personally identifiable information and clear consent flows.
- **Modular Open Source**: FeatureBase integration is modular and can be replaced with alternative open source tracking systems.
- **Security First**: Issue reports are sanitised to prevent injection attacks; access controls protect sensitive discussions.
- **Resilience by Design**: Issue tracking remains functional during outages with offline synchronisation and cached data.

## References
- ADR-060: Event-Driven Architecture Strategy


