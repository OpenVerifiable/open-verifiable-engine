# ADR 041: Risk Registry Integration Architecture

**Status**: Accepted  
**Date**: 2025-01-14  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine generates risk flags (e.g., `c2pa_missing`, `duplicate_detected`) during content analysis. To support a decentralized, extensible ecosystem, we need to:
1. **Allow External Flags**: Third parties (Google, Adobe, news organizations) can define their own flags
2. **Preserve Governance**: Each flag has clear ownership and trust chain
3. **Enable Discovery**: Verifiers can discover flag definitions and trust policies
4. **Support Internationalization**: Flags displayable in multiple languages
5. **Maintain Interoperability**: Flags conform to standard schema

The **Open Verifiable Risk Registry** (`open-verifiable-risk-registry` repository) provides a governed framework for flag definitions using:
- Trust Framework model (rTAO/TAO/TI hierarchies)
- DID-based namespace identifiers
- cheqd DTC integration for trust chain verification
- Schema validation and versioning

We needed to decide how the OVE Engine integrates with this external registry while:
- Maintaining performance (no network calls per flag)
- Supporting offline operation (local fallbacks)
- Preserving backward compatibility (existing OVE flags)
- Enabling future extensibility (external flag discovery)

## Decision

We implement a **Hybrid Local + External Registry Architecture** with:
1. **Local Flag Registry**: Bundled OVE flag definitions (fast, offline-capable)
2. **Registry Reference Field**: External flags include `registryReference` (DID pointer)
3. **Lazy Resolution**: Flag definitions resolved on-demand (not during analysis)
4. **Namespace Support**: Both `ove.*` (local) and external namespaces
5. **Future-Ready**: Architecture supports FlagResolver implementation (ADR-033)

### Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    RiskAnalyzer                              │
│            (Generates flags during analysis)                 │
└────────────────┬─────────────────────────────────────────────┘
                 │
                 ▼
         ┌──────────────────┐
         │    RiskFlag       │
         │  (Schema object)  │
         ├───────────────────┤
         │ flagId: string    │ ← "duplicate_detected" or "google.ai-signal"
         │ severity: enum    │
         │ category: enum    │
         │ registryReference?│ ← Optional: "did:cheqd:mainnet:google-registry"
         │ metadata: object  │ ← Evidence data
         │ details: string   │ ← Runtime context
         └─────┬─────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────────┐
│              Flag Definition Resolution                       │
│                    (UI/API Layer)                            │
└──┬────────────────────────┬──────────────────────────────────┘
   │                        │
   │  Local Registry        │  External Registry
   │  (ove.* namespace)     │  (DID resolution)
   ▼                        ▼
┌─────────────────┐   ┌──────────────────────────┐
│ flag-registry.ts│   │  FlagResolver            │
│ (Bundled OVE    │   │  (Future: ADR-033)       │
│  definitions)   │   │   - DID resolution       │
└─────────────────┘   │   - Translation DLRs     │
                      │   - Namespace lookup     │
                      └──────────────────────────┘
```

### Components

#### 1. Risk Registry (External Governance)
- **Repository**: `open-verifiable-risk-registry`
- **Purpose**: Define flag schema, governance framework, trust model
- **Contents**:
  - **GOVERNANCE.md**: Trust Framework-based governance model
  - **flags-spec/schema.yaml**: JSON Schema for flag definitions
  - **flags-spec/definitions/**: Flag definitions by Trust Framework
  - **docs/**: Glossary, entity onboarding, required schemas
- **Trust Model**:
  ```
  Root Trust Framework (rTAO)
      ↓ [Verifiable Accreditation]
  Accredited Trust Framework (TAO)
      ↓ [Verifiable Accreditation]
  Trusted Issuers (TI)
      ↓
  Flag Definitions (with trustFramework field)
  ```

#### 2. RiskFlag Schema (Engine)
- **Location**: `packages/ove-schemas/src/schemas.ts`
- **Current Implementation**:
  ```typescript
  export const RiskFlagSchema = z.object({
    flagId: z.string(),              // "device_unverified" or "google.ai-signal"
    severity: z.enum(['critical', 'warning', 'info', 'pass']),
    category: z.enum(['integrity', 'provenance', 'identity', 'graph']),
    scope: z.enum(['public', 'private']),
    details: z.string().optional(),   // Runtime context
    metadata: z.record(z.any()).optional(),  // Evidence data
    registryReference: z.string().optional()  // DID/DLR pointer
  });
  ```

#### 3. Local Flag Registry (UI)
- **Location**: `apps/put-web/src/lib/flag-registry.ts`
- **Purpose**: Fast, offline flag definitions for OVE namespace
- **Contents**:
  - ~50 OVE flag definitions
  - Localized names and descriptions (en)
  - Icons, remediation steps, related flags
  - Severity and category metadata
- **Usage**:
  ```typescript
  const flagDef = getFlagDefinition('c2pa_missing');
  // Returns: { flagId, namespace: 'ove', name, description, icon, ... }
  
  const localized = localizeFlag(flagDef, 'en');
  // Returns: { name: "C2PA Missing", description: "No C2PA manifest detected" }
  ```

#### 4. External Flag Support (Current)
- **Mechanism**: `registryReference` field in RiskFlag
- **Example External Flag**:
  ```typescript
  {
    flagId: "google.ai-signal.high-confidence-synthetic",
    registryReference: "did:cheqd:mainnet:google-ai-registry",
    severity: "warning",
    category: "provenance",
    metadata: {
      trustFramework: "did:cheqd:mainnet:google",
      confidence: 0.95,
      model: "SynthID-v2"
    },
    details: "AI generation detected with 95% confidence"
  }
  ```

- **UI Handling**:
  - Detects external namespace (`google.ai-signal` vs `ove.*`)
  - Displays registry reference as link
  - Falls back to generic message if no local definition

#### 5. Trust Framework Integration (Future)
- **Purpose**: Validate flag trust chains
- **Implementation** (Not Yet Built):
  ```typescript
  interface TrustFrameworkValidator {
    // Verify flag issuer has valid accreditation
    async validateFlagTrustChain(
      flagRegistryReference: string
    ): Promise<TrustChainValidationResult>;
    
    // Check if Trust Framework is trusted
    async isTrustedFramework(
      trustFrameworkDid: string
    ): Promise<boolean>;
    
    // Resolve Trust Framework governance
    async getTrustFrameworkGovernance(
      trustFrameworkDid: string
    ): Promise<TrustFrameworkGovernance>;
  }
  ```

### Integration Phases

#### Phase 1: Local Registry (Current)
- ✅ **Implemented**: OVE flags in local registry
- ✅ **Schema**: `registryReference` field present
- ✅ **UI**: External flag detection and display
- ❌ **Resolution**: No DID resolution (manual lookup)
- ❌ **Trust Validation**: No trust chain verification

#### Phase 2: External Flag Discovery (Planned - ADR-033)
- **FlagResolver**: Resolve flag URIs to definitions
- **DID Resolution**: Fetch flag DLRs from cheqd
- **Translation Lookup**: Multi-language support
- **Caching**: 24-hour cache for resolved flags

#### Phase 3: Trust Chain Validation (Future)
- **Trust Framework Verification**: Validate rTAO/TAO/TI chain
- **cheqd DTC Integration**: Use TRAIN for trust validation
- **Dynamic Trust Policy**: Accept/reject based on trust chain
- **Revocation Checking**: Check for revoked accreditations

## Rationale

### Why Hybrid (Local + External)?

**Performance**:
- Local registry = zero latency (critical path)
- External resolution = async/cached (non-critical)
- Analysis doesn't wait for network

**Reliability**:
- Works offline (local flags)
- Graceful degradation (missing external definitions)
- No single point of failure

**Flexibility**:
- OVE flags bundled (fast)
- External flags discoverable (extensible)
- Verifiers choose which namespaces to trust

### Why `registryReference` Field?

**Decentralization**:
- Flags point to their authoritative source
- No central flag database
- External governance respected

**Verifiability**:
- DID resolution provides immutable definitions
- Trust chain validation possible
- Namespace ownership provable

**Standards Compliance**:
- W3C DID resolution
- cheqd DLR for storage
- RFC 3986 for URI handling

### Why Trust Framework Model?

**Hierarchical Trust**:
- Scalable (rTAO accredits TAOs, TAOs accredit TIs)
- Flexible (multiple roots possible)
- Revocable (break chain at any level)

**Interoperability**:
- cheqd DTC compatible
- ToIP Trust Registry Protocol aligned
- Standards-based (Verifiable Accreditations)

**Governance Clarity**:
- Each Trust Framework autonomous
- OVE governs schema, not issuers
- Clear responsibility boundaries

## Consequences

### Positive

- ✅ **Fast Analysis**: No network calls during risk analysis
- ✅ **Offline Support**: Works without external registry access
- ✅ **Extensible**: External flags supported via registryReference
- ✅ **Governed**: Trust Framework model ensures accountability
- ✅ **Interoperable**: Schema-compliant flags from any source
- ✅ **Future-Ready**: Architecture supports full resolution (Phase 2+)

### Negative

- ⚠️ **Partial Implementation**: Trust chain validation not yet built
- ⚠️ **Manual Resolution**: External flags require manual lookup
- ⚠️ **No i18n**: English-only until FlagResolver implemented
- ⚠️ **Schema Divergence Risk**: External registries must stay compliant
- ⚠️ **Trust Decision**: Verifiers must decide which Trust Frameworks to trust

### Trade-offs

- **Local vs External**: Fast local registry vs flexible external discovery
- **Now vs Future**: Simple current implementation vs complex future capabilities
- **Centralized vs Decentralized**: Bundled OVE flags vs external governance
- **Performance vs Features**: Fast analysis vs rich external metadata

## Alternatives Considered

### 1. Central Flag Database
- **Rejected**: Creates vendor lock-in, single point of failure
- **Reason**: Conflicts with decentralization goals

### 2. All Flags External (Full Resolution)
- **Rejected**: Network dependency, latency, offline breaks
- **Reason**: Analysis must work offline

### 3. No External Flags (OVE Only)
- **Rejected**: Limits ecosystem, prevents innovation
- **Reason**: Want to enable third-party flag definitions

### 4. IPFS for Flag Definitions
- **Rejected**: Availability concerns, resolution complexity
- **Reason**: DID-based resolution more reliable

## Implementation Details

### Current Integration Points

**Risk Analyzer** (Flag Generation):
```typescript
const flag: RiskFlag = {
  flagId: 'duplicate_detected',
  severity: 'warning',
  category: 'integrity',
  scope: 'public',
  metadata: { matchCount: 3, similarity: 0.95 },
  details: 'Found 3 duplicates with 95% similarity'
  // No registryReference = OVE namespace
};
```

**External Flag** (From Third Party):
```typescript
const externalFlag: RiskFlag = {
  flagId: 'google.ai-signal.synthetic-media',
  registryReference: 'did:cheqd:mainnet:google-ai-registry',
  severity: 'info',
  category: 'provenance',
  metadata: {
    trustFramework: 'did:cheqd:mainnet:google',
    confidence: 0.92,
    model: 'SynthID-v2'
  },
  details: 'AI-generated content detected (92% confidence)'
};
```

**UI Display**:
```typescript
const flagDef = getFlagDefinition(flag.flagId);
if (flagDef?.namespace !== 'ove') {
  // External flag - show registry link
  displayExternalFlagBadge(flag, flagDef);
}
```

### Future Integration (Phase 2)

**FlagResolver** (ADR-033):
```typescript
const resolver = new FlagResolver();
const definition = await resolver.resolve(flag.registryReference, 'en');
// Resolves DID → fetches DLRs → returns localized definition
```

**Trust Framework Validator** (Phase 3):
```typescript
const validator = new TrustFrameworkValidator(studioClient);
const result = await validator.validateFlagTrustChain(flag.registryReference);
if (!result.valid) {
  // Flag from untrusted source - handle accordingly
}
```

## Testing Strategy

### Unit Tests
- Local flag registry lookups
- registryReference field validation
- External vs internal flag detection

### Integration Tests
- Flag generation with registryReference
- UI external flag rendering
- Trust Framework schema compliance

### E2E Tests (Future)
- External flag resolution via DID
- Trust chain validation
- Multi-language flag display

## Future Enhancements

1. **FlagResolver Implementation**: Full URI resolution (DID, URL, namespace)
2. **Trust Chain Validation**: cheqd DTC integration for trust verification
3. **Translation System**: Multi-language support via DLR translations
4. **Flag Caching**: Cache resolved external flags (24h TTL)
5. **Trust Framework Registry**: List of trusted rTAOs/TAOs
6. **Revocation Checking**: Check for revoked Trust Framework accreditations
7. **Dynamic Flag Discovery**: Discover new flags from trusted frameworks
8. **Flag Versioning**: Handle flag evolution and deprecation

## References

- **Risk Registry Repository**: `open-verifiable-risk-registry`
- **Governance Framework**: `open-verifiable-risk-registry/GOVERNANCE.md`
- **Flag Schema**: `open-verifiable-risk-registry/flags-spec/schema.yaml`
- **Implementation**:
  - RiskFlag Schema: `packages/ove-schemas/src/schemas.ts` (line 48-66)
  - Local Registry: `apps/put-web/src/lib/flag-registry.ts`
  - UI Display: `apps/put-web/src/pages/UploadPage.tsx` (line 270-329)
  - Risk Analyzer: `packages/ove-risk/src/risk-analyzer.ts`
- **Standards**:
  - [cheqd DTC](https://docs.cheqd.io/product/studio/trust-registries/dtc) - Trust chain model
  - [W3C DID Core](https://www.w3.org/TR/did-core/) - DID resolution
  - [ToIP Trust Registry Protocol](https://trustoverip.org/) - Registry patterns
  - [RFC 3986 URI](https://datatracker.ietf.org/doc/html/rfc3986) - URI specification
- **Related ADRs**:
  - ADR-033: Flag URI Registry & Translation - Flag resolution mechanism
  - ADR-037: Risk Analyzer Plugin Architecture - Flag generation
  - ADR-021: Dynamic Registry Trust Policy - Governance context
  - ADR-027: IPTC Newscodes Integration - Digital source types
  - ADR-014: Federated Trust Architecture - Trust chain model

---

**This ADR establishes the hybrid local + external risk registry integration architecture that enables extensible, governed, decentralized flag definitions while maintaining performance and offline capability.**

