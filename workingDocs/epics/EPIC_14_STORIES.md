# EPIC 14: C2PA Conformance & Certification

**Goal**: Achieve C2PA Level 1 Conforming Product status and obtain SSL.com certificate issuance.

**Status**: 🆕 New (0%)  
**Priority**: 🔴 **P0 (BLOCKING)** - Blocks all newsroom partnerships  
**Code Domain**: Mixed (OVE technical + OriginVault operational)  
**Dependencies**: EPIC 5 (75% - signing works, needs production hardening)

**Timeline**: 8-12 weeks solo  
**Target Completion**: Q1 2026

---

## Overview

This epic focuses on **process, documentation, and certification** rather than new features. The technical capability exists (EPIC 5 is 75% complete), but we need to:

1. **Document security architecture** (Appendix C template)
2. **Implement production key management** (HashiCorp Vault)
3. **Automate vulnerability scanning** (CI/CD with 90-day enforcement)
4. **Generate format test evidence** (real fixtures, independent verification)
5. **Submit to C2PA Conformance Task Force** and achieve Conforming Product status

**Why This Epic Exists:**
- EPIC 5 is "C2PA Signing" (technical capability)
- Conformance is **process, documentation, and certification**
- Different success criteria, different timeline
- Required for SSL.com partnership and newsroom buyer trust

---

## Story Groups

### Story Group A: Security Documentation (Weeks 1-2)

#### Story 14.1 — Generator Product Security Architecture Document
*   **As a conformance evaluator**, I want a complete Security Architecture Document following Appendix C template.
*   **Acceptance Criteria**:
    *   Complete C.1 (Generator Product Information)
    *   Complete C.2 (Security Architecture)
    *   Complete C.3 (Threat Model)
    *   Complete C.4 (Security Objectives)
    *   Complete Appendix D (Format Support & Test Evidence Matrix)
    *   All [TO FILL] placeholders replaced with actual information
    *   **Code Location**: `governance/c2pa-conformance/security-architecture.md`

#### Story 14.2 — TOE Boundary Documentation
*   **As a conformance evaluator**, I want clear documentation of the Target of Evaluation (TOE) boundaries.
*   **Acceptance Criteria**:
    *   Claim Generator boundaries defined (OVE C2PA packages)
    *   Hosting environment boundaries defined (OVHcloud, Debian, Docker)
    *   Supporting services boundaries defined (PostgreSQL, Redis, MinIO)
    *   Architectural diagrams included
    *   **Code Location**: `governance/c2pa-conformance/security-architecture.md` (C.1.4)

#### Story 14.3 — Threat Model Documentation
*   **As a conformance evaluator**, I want a threat model mapping threats T.1-T.6 to objectives O.1-O.6.
*   **Acceptance Criteria**:
    *   Threat T.1 (Unauthorized signing) → Objective O.1 (Certificate enrollment)
    *   Threat T.2 (Key exfiltration) → Objective O.2 (Signing key confidentiality)
    *   Threat T.3 (Vulnerability exploitation) → Objective O.3 (Vulnerability management)
    *   Threat T.4 (Manifest tampering) → Objective O.4 (Manifest integrity)
    *   Threat T.5 (Replay attacks) → Objective O.5 (Replay prevention)
    *   Threat T.6 (Platform compromise) → Objective O.6 (Platform security)
    *   **Code Location**: `governance/c2pa-conformance/security-architecture.md` (C.3)

---

### Story Group B: Key Management Implementation (Weeks 3-5)

#### Story 14.4 — HashiCorp Vault Integration
*   **As a production system**, I want C2PA signing keys stored in HashiCorp Vault Transit engine.
*   **Acceptance Criteria**:
    *   Vault Transit engine configured for C2PA signing keys
    *   Keys are non-exportable (never leave Vault)
    *   Access policies enforce least-privilege
    *   Signing operations use Vault Transit API
    *   **Code Location**: `packages/ove-c2pa/src/signer.ts` (VaultKeyStore implementation)
    *   **References**: ADR-022, ADR-046

#### Story 14.5 — Key Rotation Procedures
*   **As a production system**, I want documented key rotation procedures.
*   **Acceptance Criteria**:
    *   Key rotation procedure documented
    *   Vault key versioning enabled
    *   Old key versions retained for signature verification
    *   Rotation can be triggered manually or automatically
    *   **Code Location**: `governance/c2pa-conformance/key-rotation-procedures.md`

#### Story 14.6 — Development vs. Production Key Stores
*   **As a developer**, I want file-based keys for development and Vault keys for production.
*   **Acceptance Criteria**:
    *   `C2paSigner.create()` supports both file-based and Vault configs
    *   Development uses file-based keys (existing behavior)
    *   Production uses Vault keys (new behavior)
    *   Configuration clearly separates dev vs. prod
    *   **Code Location**: `packages/ove-c2pa/src/signer.ts`

#### Story 14.7 — Key Access Audit Logging
*   **As a security auditor**, I want audit logs of all key access operations.
*   **Acceptance Criteria**:
    *   Vault audit logs enabled
    *   All signing operations logged
    *   Key rotation events logged
    *   Audit logs retained for compliance
    *   **Code Location**: Vault configuration, `governance/c2pa-conformance/audit-logging.md`

---

### Story Group C: Security Automation (Week 6)

#### Story 14.8 — CI/CD Vulnerability Scanning
*   **As a CI/CD pipeline**, I want automated vulnerability scanning on every commit.
*   **Acceptance Criteria**:
    *   GitHub Actions workflow runs `npm audit` on every push/PR
    *   OSV-Scanner runs as secondary scanner
    *   Dependabot configured for dependency updates
    *   Vulnerability reports uploaded as artifacts
    *   **Code Location**: `.github/workflows/vulnerability-scanning.yml`

#### Story 14.9 — 90-Day Vulnerability Enforcement
*   **As a CI/CD pipeline**, I want to fail builds if vulnerabilities are older than 90 days.
*   **Acceptance Criteria**:
    *   Custom script checks vulnerability age
    *   Build fails if any vulnerability >90 days old
    *   Vulnerability age calculated from disclosure date
    *   Enforcement gate prevents deployment
    *   **Code Location**: `scripts/check-vulnerability-age.js`

#### Story 14.10 — Vulnerability Log
*   **As a security team**, I want a vulnerability log tracking all vulnerabilities and remediation.
*   **Acceptance Criteria**:
    *   Vulnerability log created (`governance/security/vulnerability-log.md`)
    *   Active vulnerabilities tracked
    *   Remediated vulnerabilities documented
    *   Log updated automatically from CI/CD scans
    *   **Code Location**: `governance/security/vulnerability-log.md`, `scripts/update-vulnerability-log.js`

#### Story 14.11 — SBOM Generation
*   **As a conformance evaluator**, I want a Software Bill of Materials (SBOM) for all dependencies.
*   **Acceptance Criteria**:
    *   SBOM generated in CycloneDX format
    *   SBOM includes all npm dependencies
    *   SBOM attached to release artifacts
    *   SBOM updated on every release
    *   **Code Location**: `scripts/generate-sbom.js`, `.github/workflows/vulnerability-scanning.yml`

---

### Story Group D: Format Evidence (Week 7)

#### Story 14.12 — Format Test Evidence Generation
*   **As a conformance evaluator**, I want test evidence proving end-to-end signing and verification for each claimed format.
*   **Acceptance Criteria**:
    *   Test file created (`packages/ove-c2pa/src/__tests__/format-evidence.test.ts`)
    *   Real fixtures used (not synthetic buffers)
    *   JPEG, PNG, PDF, MP4 have complete test evidence
    *   GIF, audio formats have library support documented (evidence pending)
    *   **Code Location**: `packages/ove-c2pa/src/__tests__/format-evidence.test.ts`

#### Story 14.13 — Independent Verification
*   **As a conformance evaluator**, I want independent verification using `c2patool` reference tooling.
*   **Acceptance Criteria**:
    *   Tests check for `c2patool` availability
    *   If available, tests verify signed artifacts with `c2patool`
    *   Verification results included in evidence records
    *   Evidence records stored in `tests/artifacts/format-evidence/`
    *   **Code Location**: `packages/ove-c2pa/src/__tests__/format-evidence.test.ts`

#### Story 14.14 — Format Support Matrix (Appendix D)
*   **As a conformance evaluator**, I want a Format Support & Test Evidence Matrix documenting all claimed formats.
*   **Acceptance Criteria**:
    *   Format matrix created (`governance/c2pa-conformance/format-support-matrix.md`)
    *   Each format has: MIME type, library, test evidence status, verification status
    *   Toolchain mapping per format family
    *   Test evidence details (fixture, artifact hash, verification results)
    *   **Code Location**: `governance/c2pa-conformance/format-support-matrix.md`

---

### Story Group E: Submission & Review (Week 8+)

#### Story 14.15 — Conformance Submission
*   **As a conformance applicant**, I want to submit the Security Architecture Document to C2PA Conformance Task Force.
*   **Acceptance Criteria**:
    *   All documentation complete
    *   All [TO FILL] placeholders replaced
    *   Format evidence matrix complete
    *   Submission package prepared
    *   Submitted to C2PA Conformance Task Force
    *   **Code Location**: `governance/c2pa-conformance/SUBMISSION.md`

#### Story 14.16 — Evaluator Feedback Response
*   **As a conformance applicant**, I want to respond to evaluator feedback and complete any additional requirements.
*   **Acceptance Criteria**:
    *   Evaluator feedback received
    *   Feedback items addressed
    *   Additional documentation provided if needed
    *   Resubmission completed
    *   **Code Location**: `governance/c2pa-conformance/EVALUATOR_FEEDBACK.md`

#### Story 14.17 — Conforming Product Status
*   **As a conformance applicant**, I want OriginVault listed on the C2PA Conforming Products List.
*   **Acceptance Criteria**:
    *   Listed on C2PA Conforming Products List
    *   SSL.com certificate issuance approved
    *   Security Architecture Document approved
    *   All Level 1 requirements met (O.1-O.6)
    *   **Success Metric**: Listed on Conforming Products List

---

## Success Criteria

### Phase 0: C2PA Conformance (Weeks 1-8)
- [ ] Listed on C2PA Conforming Products List
- [ ] SSL.com certificate issued
- [ ] Security Architecture Document approved
- [ ] HashiCorp Vault key management operational
- [ ] Vulnerability scanning automated

### Phase 1: Newsroom Vault MVP (Weeks 9-16)
- [ ] First newsroom pilot operational
- [ ] Contributor → Editor workflow functional
- [ ] Evidence bundles generated
- [ ] ERR flags displayed

### Phase 2: Paid Disclosure (Weeks 17-22)
- [ ] Payment-gated disclosure operational
- [ ] First paying newsroom customer
- [ ] Verification spend attribution working

---

## Dependencies

### Prerequisites
- ✅ EPIC 5 (C2PA Signing) - 75% complete, sufficient for conformance
- ✅ ADR-022 (Key Management Architecture) - Vault integration planned
- ✅ ADR-045 (C2PA Conformance Execution Strategy) - Implementation plan

### Blockers
- None identified - all requirements are achievable with existing codebase

### Risks
- **Evaluator Feedback**: May require additional documentation or changes (mitigate: thorough preparation)
- **Vault Integration**: Vault setup and configuration complexity (mitigate: phased implementation)
- **Format Evidence**: Some formats may require additional test fixtures (mitigate: conservative format claims)

---

## Related Documentation

- ADR-045: C2PA Level 1 Conformance Execution Strategy
- ADR-046: Production Key Management via HashiCorp Vault
- ADR-047: CI/CD Vulnerability Scanning & 90-Day Enforcement
- ADR-048: Format Support Matrix & Test Evidence Strategy
- ADR-0099: Conformance-Before-Product Execution Strategy
- EPIC 5: C2PA Signing (Write)
- `governance/DECISIONS.md`: Strategic Decisions Lock
- `governance/c2pa-conformance/`: Conformance documentation folder

---

## Timeline

### Week 1-2: Security Documentation
- Story 14.1: Security Architecture Document
- Story 14.2: TOE Boundary Documentation
- Story 14.3: Threat Model Documentation

### Week 3-5: Key Management Implementation
- Story 14.4: HashiCorp Vault Integration
- Story 14.5: Key Rotation Procedures
- Story 14.6: Development vs. Production Key Stores
- Story 14.7: Key Access Audit Logging

### Week 6: Security Automation
- Story 14.8: CI/CD Vulnerability Scanning
- Story 14.9: 90-Day Vulnerability Enforcement
- Story 14.10: Vulnerability Log
- Story 14.11: SBOM Generation

### Week 7: Format Evidence
- Story 14.12: Format Test Evidence Generation
- Story 14.13: Independent Verification
- Story 14.14: Format Support Matrix (Appendix D)

### Week 8+: Submission & Review
- Story 14.15: Conformance Submission
- Story 14.16: Evaluator Feedback Response
- Story 14.17: Conforming Product Status

---

**Last Updated**: 2026-01-10  
**Status**: 🆕 New (0%)  
**Priority**: 🔴 **P0 (BLOCKING)**


