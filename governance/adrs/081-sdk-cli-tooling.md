# ADR 081: SDK & CLI Tooling

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0030  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-23

## Migration Note

This ADR was migrated from OriginVault architecture-decision-records (ADR-0030) as it describes infrastructure patterns for SDK and CLI tooling applicable to all OVE-based products, not specific to OriginVault product.

**Note:** This ADR overlaps with Universal Standards ADR-0036 (SDK Architecture). This ADR focuses on OVE-specific SDK/CLI patterns, while Universal ADR-0036 covers cross-platform SDK standards.

---

ADR: 081
Title: SDK & CLI Tooling
Date: 2025-06-23
Status: Accepted
Priority: Phase-2
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [036]
BusinessImpact: >-
  - Enables developer adoption, automation, and ecosystem integrations
Runbook: |
  - Check SDK/CLI release pipeline status
  - Roll back to previous version if critical bugs reported
---

## Context
Developers need programmatic access to Open Verifiable ecosystem capabilities and OriginVault-specific features for automation and integration.

## Decision
Publish TypeScript and Python SDKs as part of the Open Verifiable ecosystem that wrap core APIs and identity integrations. Provide CLI tools (`open-verifiable-cli`, `originvault-cli`) for common workflows including namespace management, credential issuance, and content signing. Core Open Verifiable functionality published as open-source with OriginVault-specific extensions.

## Consequences
**Positives:** improved developer UX, standardized workflows
**Negatives:** maintenance of multiple languages, version skew risk

**Trade-offs:** broad ecosystem support vs. maintenance overhead.

## Business Impact
- Not required for MVP, but critical for developer ecosystem and automation
- Supports future integrations and scripting

## Runbook Stub
1. Check SDK/CLI release pipeline for failures
2. Roll back to previous version if critical bugs reported
3. Escalate to devrel if >3 bug reports in 24h

## References
- Universal Standards ADR-0036: SDK Architecture


