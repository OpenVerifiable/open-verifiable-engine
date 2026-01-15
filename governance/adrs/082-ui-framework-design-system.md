# ADR 082: UI Framework & Design System

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0032  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0032) as it describes infrastructure patterns for UI framework and design system applicable to all OVE-based products, not specific to OriginVault product.

---

ADR: 082
Title: UI Framework & Design System
Date: 2025-06-23
Status: Accepted
Priority: Phase-2
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [061]
BusinessImpact: >-
  - Ensures consistent, accessible, and maintainable UI across all apps
Runbook: |
  - Check design system package versioning
  - Roll back to previous version if breaking changes detected
---

## Context
Multiple front-end applications (vault UI, admin console) require a consistent look and feel, shared components, and must support server-side rendering for SEO and performance.

## Decision
Adopt React with Material-UI as the core UI framework. Leverage react-jsonschema-form (RJSF) for dynamic form generation from JSON schemas. Structure the frontend as a Next.js application to enable server-side rendering and routing. Publish shared components and theme overrides as an internal npm package, enforced via lint and CI checks.

## Consequences
**Positives:**
- Consistent, customizable Material-UI components across apps
- Dynamic, schema-driven forms via RJSF
- Improved SEO and performance through SSR with Next.js

**Negatives:**
- Increased initial complexity setting up Next.js and SSR
- Dependency on Material-UI and Next.js versions, requiring upkeep

**Trade-offs:**
Balances development speed with maintainable SSR, leveraging familiar React/MUI patterns at the cost of framework coupling.

## Business Impact
- Not required for MVP, but critical for long-term maintainability and accessibility
- Supports future multi-app ecosystem

## Runbook Stub
1. Check design system package versioning and CI logs
2. Roll back to previous version if breaking changes detected
3. Escalate to frontend team if UI regressions occur

## References
- ADR-061: Schema-Driven UI Generation


