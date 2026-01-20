# ADR 058: Schema-Driven API Architecture

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0008  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0008) as it describes infrastructure patterns for schema-driven API architecture applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 058
Title: Schema-Driven API Architecture
Date: 2025-06-23
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [053, 059, 060, 061]
BusinessImpact: >-
  - Ensures API payloads are validated and consistent
Runbook: |
  - Check schema registry service health
  - Roll back to previous schema version if validation errors spike
---

## Context
The OriginVault Schema Registry defines JSON schemas for all domain objects, inheriting from the Open Verifiable Schema Registry (ADR 0086) which provides cross-platform interoperability. We need our REST and GraphQL APIs to enforce these schemas at runtime while maintaining compatibility with the broader verifiable credential ecosystem.

## Decision
Integrate the three-tier schema architecture into API layer:
1. **OriginVault Schema Registry** - Platform-specific schemas for content authenticity
2. **Open Verifiable Registry** - Cross-platform interoperability schemas (non-profit governed)
3. **DIF Credential Schemas** - Community-approved standards from Decentralized Identity Foundation

On each request, validate payloads against appropriate schema tier. Generate OpenAPI specs and GraphQL types from the unified schema source while maintaining inheritance relationships.

## Mission Alignment & Principle Coverage

### Creator First, Always
Well-documented, schema-generated endpoints accelerate **creator outcomes** by reducing integration guess-work. Regular **creator feedback** drives schema evolution rather than internal vanity metrics.

### User Sovereignty
Schemas are published under a permissive licence; consumers can **export** them and self-host validation, ensuring **no lock-in**.

### Proof-First Trust
Each schema version is signed and recorded in a DID-linked **audit log**—API responses include a schema hash so clients can cryptographically prove contract integrity.

### Inclusive Integration
JSON Schema tooling degrades gracefully on **low-bandwidth** connections and generates **mobile-friendly** TypeScript types to support diverse devices.

### Community Collaboration
The schema repo is open and governed via public request for comments (RFCs), inviting **community** pull-requests and collaborative reviews.

### Empowerment Over Extraction
All tooling is free and open; premium tiers only add value-add services with **transparent pricing**, never hiding schemas behind paywalls.

### Privacy by Design
Schemas explicitly mark Personally Idenfitifiable Information (PII) fields and enforce **data minimization** by rejecting extraneous properties unless users **consent**.

### Modular & Open-Source Foundation
Generators will be **modular**, released under Apache-2.0, and can be composed into any CI pipeline.

### Security First
Validation middleware rejects untrusted payloads, preventing injection attacks, achieving a **secure by default** API layer.

### Resilience by Design
If the schema registry is offline, cached validators provide **graceful degradation**, ensuring APIs remain operational on constrained networks.

## Consequences
**Positives:** single source of truth, reduces drift
**Negatives:** added validation overhead

**Trade-offs:** robustness vs. latency. Use compiled validators for hot paths.

## Business Impact
- Prevents invalid data from entering the system, reducing downstream bugs
- Supports contract-first API development for partners

## Runbook Stub
1. Check schema registry logs for errors
2. Revert to last known good schema if critical validation failures
3. Notify API consumers of schema changes

## References
- ADR-024: API Versioning
- ADR-059: API Gateway Pattern
- ADR-060: Event-Driven Architecture Strategy
- ADR-061: Schema-Driven UI Generation


