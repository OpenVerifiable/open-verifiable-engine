# ADR 061: Schema-Driven UI Generation

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0031  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0031) as it describes infrastructure patterns for schema-driven UI generation applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 061
Title: Schema-Driven UI Generation Strategy
Date: 2025-06-23
Status: Accepted
Priority: Phase-2
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [058, 082]
BusinessImpact: >-
  - Accelerates front-end development and ensures UI consistency
Runbook: |
  - Check UI schema registry sync status
  - Roll back UI schema if breaking changes detected
---

## Context
The Open Verifiable ecosystem needs auto-generated form UIs and validation from schema registries to accelerate front-end development across platforms.

## Decision
Develop Open Verifiable UI generation libraries using react-jsonschema-form in combination with Open Verifiable JSON schemas. Build a layer that maps schema constraints to UI widgets and validation rules. Publish as reusable @openverifiable/ui-generator package with OriginVault-specific styling extensions. Store UI schema overrides in versioned configuration.

## Consequences
**Positives:** consistency, faster UI iterations
**Negatives:** limited customization, potential mismatch with custom designs

**Trade-offs:** speed of development vs. bespoke UI control.

## Business Impact
- Not required for MVP, but critical for rapid feature delivery and UI consistency
- Supports future design system integration

## Runbook Stub
1. Check UI schema registry for sync errors
2. Roll back UI schema if breaking changes detected
3. Escalate to frontend team if UI generation fails

## References
- ADR-058: Schema-Driven API Architecture
- ADR-082: UI Framework & Design System


