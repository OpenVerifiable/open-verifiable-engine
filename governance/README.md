# Architecture Decision Records (ADRs)

This directory contains Architecture Decision Records (ADRs) for the Open Verifiable Engine.

## What is an ADR?

An Architecture Decision Record captures an important architectural decision made along with its context and consequences. ADRs help teams understand why decisions were made and track the evolution of the system architecture.

## ADR Index

### Core Architecture (001-010)
- [ADR-001: Entity-Native Architecture](001-entity-native-architecture.md) - Universal Entity primitive with DIDs
- [ADR-002: Monorepo Structure](002-monorepo-structure.md) - pnpm workspaces + Turbo
- [ADR-003: Encryption Strategy](003-encryption-strategy.md) - AES-256-GCM encryption
- [ADR-004: Trust Policy Engine](004-trust-policy-engine.md) - Point-based trust scoring
- [ADR-005: Storage Abstraction](005-storage-abstraction.md) - Pluggable storage adapters
- [ADR-006: Duplicate Detection](006-duplicate-detection.md) - Perceptual hashing strategy
- [ADR-007: Upload Validation](007-upload-validation.md) - Multi-layer validation
- [ADR-008: Streaming Hash](008-streaming-hash.md) - Memory-efficient hashing
- [ADR-009: Custody Control Model](009-custody-control-model.md) - Entity/custodian separation
- [ADR-010: Dual Stack Identity](010-dual-stack-identity.md) - Veramo + Credo agents

### Identity & Trust (011-020)
- [ADR-011: Multi-Tenancy Architecture](011-multi-tenancy-architecture.md) - Row-Level Security (RLS)
- [ADR-012: Federated Trust Network](012-federated-trust-network.md) - Trust federation
- [ADR-013: Smallest Useful Form](013-smallest-useful-form.md) - Minimal viable credentials
- [ADR-014: Federated Trust Architecture](014-federated-trust-architecture.md) - ToIP + cheqd DTC
- [ADR-015: Access as Credential](015-access-as-credential.md) - Verifiable access control
- [ADR-016: User-Defined Trust Registries](016-user-defined-trust-registries.md) - Dynamic trust lists
- [ADR-017: API Well-Known Presentation](017-api-well-known-presentation.md) - VC-based API auth
- [ADR-018: cheqd Studio Integration](018-cheqd-studio-integration.md) - Primary cheqd integration
- [ADR-019: Evidence Storage & Selective Disclosure](019-evidence-storage-selective-disclosure.md) - Privacy-preserving credentials
- [ADR-020: Proof Anchoring via DLRs](020-proof-anchoring-dlrs.md) - Blockchain anchoring

### Governance & Policy (021-027)
- [ADR-021: Dynamic Registry Trust Policy](021-dynamic-registry-trust-policy.md) - Registry-based trust
- [ADR-022: Key Management Architecture](022-key-management-architecture.md) - HashiCorp Vault integration
- [ADR-023: Credential Canonicalization](023-credential-canonicalization.md) - RFC 8785 (JCS)
- [ADR-024: API Versioning](024-api-versioning.md) - `/api/v1/` prefix pattern
- [ADR-025: Selective Disclosure Phases](025-selective-disclosure-phases.md) - Phased ZKP approach
- [ADR-026: Registry Isolation](026-registry-isolation.md) - Tenant registry separation
- [ADR-027: IPTC Newscodes Integration](027-iptc-newscodes-integration.md) - Digital source types

### Storage & Data (028-032)
- [ADR-028: Two-Tier Storage Architecture](028-two-tier-storage-architecture.md) - Object storage + Postgres index
- [ADR-029: Entity/Custodian Envelope Pattern](029-entity-custodian-envelope-pattern.md) - OVEEnvelope structure
- [ADR-030: Content Registrar DID Pattern](030-content-registrar-did-pattern.md) - Registration registry
- [ADR-031: Why Object Storage Over Encrypted DB](031-why-object-storage-over-encrypted-db.md) - Storage rationale
- [ADR-032: OVE Node Architecture](032-ove-node-architecture.md) - DIDComm-enabled nodes

### Risk & Flags (033)
- [ADR-033: Flag URI Registry & Translation](033-flag-did-registry-translation.md) - Decentralized flag definitions

### Integration & Services (034-041)
- [ADR-034: DIDComm Agent Architecture](034-didcomm-agent-architecture.md) - Credo integration for DIDComm
- [ADR-035: Logto Integration & Unified Auth](035-logto-integration-unified-auth.md) - Authentication strategy
- [ADR-036: Presigned Upload Architecture](036-presigned-upload-architecture.md) - Direct S3 uploads
- [ADR-037: Risk Analyzer Plugin Architecture](037-risk-analyzer-plugin-architecture.md) - Modular risk analyzers
- [ADR-038: C2PA Processing Architecture](038-c2pa-processing-architecture.md) - Hybrid TypeScript + Python C2PA
- [ADR-039: Background Jobs Architecture](039-background-jobs-architecture.md) - Async job processing
- [ADR-040: Content Registration Service](040-content-registration-service.md) - Content indexing & querying
- [ADR-041: Risk Registry Integration](041-risk-registry-integration.md) - External flag registry integration

### C2PA Conformance & PUT (045-052)
- [ADR-045: C2PA Level 1 Conformance Execution Strategy](045-c2pa-conformance-execution-strategy.md) - Conformance execution plan
- [ADR-046: Production Key Management with HashiCorp Vault](046-production-key-management-vault.md) - Level 1 key management
- [ADR-047: Vulnerability Scanning and Remediation Enforcement](047-vulnerability-scanning-enforcement.md) - CI/CD security automation
- [ADR-048: C2PA Format Support & Test Evidence Matrix](048-format-support-matrix.md) - Format support and test evidence
- [ADR-049: PUT as C2PA Conforming Product Definition](049-put-conforming-product-definition.md) ⚠️ NEW - PUT product definition
- [ADR-050: PUT CLI Architecture](050-put-cli-architecture.md) ⚠️ NEW - CLI interface design
- [ADR-052: C2PA Signing with TEE/HSM Architecture](052-c2pa-tee-hsm-architecture.md) ⚠️ NEW - Level 2 infrastructure

## ADR Template

When creating a new ADR, use this template:

```markdown
# ADR-XXX: Title

**Status**: [Proposed | Accepted | Deprecated | Superseded]  
**Date**: YYYY-MM-DD  
**Deciders**: [Team/Names]  

## Context

What is the issue we're facing? What are the forces at play?

## Decision

What did we decide? What is the architecture/pattern?

## Rationale

Why did we make this decision? What alternatives were considered?

## Consequences

### Positive
- What becomes easier?

### Negative
- What becomes harder?

### Trade-offs
- What are we trading off?

## Alternatives Considered

What other options did we evaluate?

## References

- Links to related documents, ADRs, implementations
```

## ADR Lifecycle

1. **Proposed**: Initial draft, under discussion
2. **Accepted**: Decision made, being implemented
3. **Deprecated**: No longer recommended
4. **Superseded**: Replaced by another ADR

## Contributing

When making significant architectural decisions:
1. Create a new ADR using the next available number
2. Follow the template structure
3. Get team review and consensus
4. Update this README index
5. Reference the ADR in related code/docs

## Related Documentation

- `/governance/GOVERNANCE.md` - Project governance
- `/docs/architecture/` - Architecture diagrams
- `/workingDocs/design/` - Design documents

---

**Last Updated**: 2026-01-12  
**Total ADRs**: 48

