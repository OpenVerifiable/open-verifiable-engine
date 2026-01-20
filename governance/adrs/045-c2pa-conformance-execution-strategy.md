# ADR 045: C2PA Level 1 Conformance Execution Strategy

**Status**: Accepted  
**Date**: 2026-01-10  
**Deciders**: Core Engineering Team, Founder

## Context

PUT (OpenVerifiable Public Utility Tool) requires C2PA Conforming Product status to:
1. **Unlock SSL.com Partnership**: Official C2PA Claim Signing Certificate issuance
2. **Prove OVE Capability**: Demonstrate that OVE provides robust infrastructure for conforming products
3. **Enable Partnerships**: Listed products can integrate with Adobe, Microsoft, and other C2PA ecosystem participants
4. **Support OriginVault**: Enable OriginVault (commercial product) to leverage PUT's conformance for newsroom buyers

## Note on Product Relationship

PUT is the conforming product (minimal C2PA generator built on OVE).  
OriginVault is the commercial product (newsroom vault) that leverages PUT's conformance.  
This ADR focuses on achieving conformance for PUT, which enables OriginVault's credibility.

Current state (as of 2026-01-12):
- EPIC 5 (C2PA Signing) is 75% complete
- Technical signing capability exists (`packages/ove-c2pa/src/signer.ts`)
- File-based key management (development only)
- No formal security documentation
- No vulnerability scanning automation
- No format test evidence matrix
- PUT hosting architecture defined (ADR-086)
- Apps positioned as reference implementations (ADR-085)

The C2PA Generator Product Security Requirements (v0.1, 2025-06-02) specify:
- Level 1 conformance requires security documentation, key management, vulnerability processes
- Backend implementation class has specific requirements (mutual authentication, encrypted keys)
- Format support claims require test evidence

## Decision

We will pursue **C2PA Level 1 Conformance** as Phase 0 (before vault product work), with the following execution strategy:

### Timeline: 8-12 Weeks Solo

**Start Date**: Week 1 (January 13, 2026)

**Week 1-2: Security Documentation**
- Complete Generator Product Security Architecture Document (Appendix C)
- Document TOE boundaries (Claim Generator, hosting environment, supporting services)
- Document key management approach
- Document threat model

**Week 3-5: Key Management Implementation**
- Migrate from file-based to HashiCorp Vault Transit engine
- Implement encrypted key storage with access controls
- Document key rotation procedures
- Test production key management flow

**Week 6: Security Automation**
- Implement CI/CD vulnerability scanning (npm audit, OSV-Scanner)
- Add 90-day vulnerability remediation enforcement
- Create vulnerability log (`governance/security/vulnerability-log.md`)
- Document SBOM generation process

**Week 7: Format Evidence**
- Generate test evidence for claimed formats (JPEG, PNG, PDF, MP4)
- Use real fixtures from `ContentAuth/example-assets`
- Verify with `c2patool` reference tooling
- Document format support matrix (Appendix D)

**Week 8+: Submission & Review**
- Submit Security Architecture Document to C2PA Conformance Task Force
- Respond to evaluator feedback
- Complete any additional requirements
- Achieve Conforming Product status

### Success Criteria

1. **Listed on C2PA Conforming Products List**
2. **SSL.com certificate issuance approved**
3. **Security Architecture Document approved**
4. **All Level 1 requirements met (O.1-O.6)**

## Rationale

### Why Conformance First (Not Product First)

1. **Solo-Achievable**: Conformance is documentation + security hardening, not feature development
2. **Unlocks Partnerships**: SSL.com partnership requires conforming status
3. **Proves Capability**: Newsroom buyers need institutional trust signals
4. **No Product Decisions**: Uses existing OVE infrastructure, no new features required
5. **Faster Path**: 8-12 weeks vs. 14-18 weeks for vault product

### Why Level 1 (Not Level 2)

1. **Level 1 is Sufficient**: Meets newsroom buyer requirements
2. **Level 2 Requires Hardware**: TEE/HSM attestation adds complexity and cost
3. **Level 1 is Achievable Solo**: No specialized hardware or third-party audits required
4. **Can Upgrade Later**: Level 2 can be pursued after product-market fit

### Alternatives Considered

1. **Product First, Conformance Later** (Rejected):
   - Delays SSL.com partnership
   - Newsroom buyers won't trust non-conforming products
   - Requires security retrofits (harder than building right)

2. **Level 2 Conformance** (Deferred):
   - Requires hardware-backed attestation
   - Higher cost and complexity
   - Not necessary for initial newsroom adoption

3. **Skip Conformance** (Rejected):
   - Blocks SSL.com partnership
   - No institutional credibility
   - Competitors have conforming products

## Consequences

### Positive
- **Institutional Trust**: Listed on Conforming Products List
- **Partnership Unlock**: SSL.com certificate issuance
- **Buyer Confidence**: Newsroom buyers trust conforming products
- **Security Hardening**: Production-ready key management and vulnerability processes
- **Documentation**: Complete security architecture documentation

### Negative
- **Delays Revenue**: 2-3 month delay before vault product work
- **Documentation Overhead**: Significant time on security documentation
- **Vault Dependency**: Requires HashiCorp Vault infrastructure
- **Ongoing Maintenance**: Vulnerability scanning and remediation processes

### Trade-offs
- **Time vs. Credibility**: Trade 2-3 months of product work for institutional trust
- **Simplicity vs. Security**: Trade file-based keys for Vault complexity
- **Speed vs. Quality**: Trade quick product launch for conformance rigor

## Implementation Notes

### Dependencies
- EPIC 5 (C2PA Signing) - 75% complete, sufficient for conformance
- ADR-022 (Key Management Architecture) - Vault integration planned
- ADR-046 (Production Key Management via HashiCorp Vault) - Implementation required
- ADR-085: Apps as Reference Implementations Policy - PUT positioning clarified
- ADR-086: PUT Public Hosting Architecture - Hosting requirements defined

### Blockers
- None identified - all requirements are achievable with existing codebase

### Risks
- **Evaluator Feedback**: May require additional documentation or changes
- **Vault Integration**: Vault setup and configuration complexity
- **Format Evidence**: Some formats may require additional test fixtures
- **PUT Hosting**: Public hosting requires infrastructure setup and monitoring (mitigated by ADR-086)

### Current Progress (2026-01-12)
- ✅ PUT product definition complete (ADR-049)
- ✅ PUT hosting architecture defined (ADR-086)
- ✅ Apps positioned as reference implementations (ADR-085)
- ⏳ Security Architecture Document: Not started
- ⏳ Key management migration: Not started
- ⏳ Vulnerability scanning: Not started
- ⏳ Format evidence: Not started

## References

- ADR-049: PUT as C2PA Conforming Product Definition
- ADR-046: Production Key Management with HashiCorp Vault
- ADR-047: Vulnerability Scanning and Remediation Enforcement
- ADR-048: Format Support Matrix & Test Evidence Strategy
- ADR-050: PUT CLI Architecture
- C2PA Generator Product Security Requirements v0.1 (2025-06-02)
- ADR-022: Key Management Architecture
- EPIC 5: C2PA Signing (Write)
- EPIC 14: C2PA Conformance & Certification
- OriginVault ADR-0099: Conformance Before Product Execution

