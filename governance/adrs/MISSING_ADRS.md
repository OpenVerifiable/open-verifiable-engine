# Missing ADRs Analysis

**Update**: All identified missing ADRs have been created as of 2025-11-28.

## Completed ADRs

### 1. **ADR-018: cheqd-studio Integration Architecture**
**Status**: ✅ Created
- Documents cheqd-studio integration, HTTP client pattern, and testing strategy.

### 2. **ADR-019: Evidence Storage & Selective Disclosure Model**
**Status**: ✅ Created
- Documents 3-layer storage model, privacy-preserving VC structure, and split evidence package.

### 3. **ADR-020: Proof Anchoring via DID-Linked Resources (DLRs)**
**Status**: ✅ Created
- Documents anchoring proofs as DLRs on cheqd blockchain via Studio.

### 4. **ADR-021: Dynamic Registry-Based Trust Policy**
**Status**: ✅ Created
- Documents RegistryContext integration into Trust Policy Engine and Risk Analyzer.

### 5. **ADR-022: Key Management Architecture**
**Status**: ✅ Created
- Documents Vault integration and production key security.

### 6. **ADR-023: Credential Canonicalization Strategy**
**Status**: ✅ Created
- Documents use of RFC 8785 (JCS) for deterministic JSON signing and hashing.

### 7. **ADR-024: API Versioning & Discovery Strategy**
**Status**: ✅ Created
- Documents URI Path Versioning (/v1/) and Well-Known discovery mechanism.

### 8. **ADR-025: Selective Disclosure Implementation Phases**
**Status**: ✅ Created
- Documents phased approach: Split Model (Phase 1) -> AnonCreds/ZK (Phase 2).

### 9. **ADR-026: Multi-Tenant Registry Isolation**
**Status**: ✅ Created
- Documents RLS-based isolation using ownerDid and visibility flags.
