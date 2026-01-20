# ADR 037: Risk Analyzer Plugin Architecture

**Status**: Accepted  
**Date**: 2025-01-14  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine (OVE) needs to assess trust and detect anomalies across multiple dimensions:
1. **Technical Signals**: C2PA presence, device attestation, metadata integrity
2. **Behavioral Signals**: Upload velocity, IP anomalies, historical patterns
3. **Social Signals**: Endorsements, reputation, credential history
4. **Content Signals**: Duplicate detection, deepfake detection, tampering detection

A monolithic risk analyzer would be:
- Difficult to test (complex interdependencies)
- Hard to extend (tight coupling)
- Impossible to customize (all-or-nothing)
- Performance bottleneck (synchronous execution)

We needed an extensible plugin architecture that allows:
- Independent analyzer development
- Selective analyzer activation
- Parallel execution
- Custom analyzer injection
- Context-aware analysis

## Decision

We implement a **Plugin-Based Risk Analyzer Architecture** with:
1. **RiskAnalyzer** (Orchestrator): Manages analyzer lifecycle and aggregates results
2. **Analyzer Plugins**: Independent, focused risk detection modules
3. **Context System**: Rich context passed to analyzers for informed decisions
4. **Flag Aggregation**: Unified RiskFlag output from all analyzers

### Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                     RiskAnalyzer                             │
│                    (Orchestrator)                            │
└─────┬───────┬───────┬───────┬───────┬──────────────┬────────┘
      │       │       │       │       │              │
      ▼       ▼       ▼       ▼       ▼              ▼
┌──────────────────────────────────────────────────────────────┐
│               Analyzer Plugin Layer                           │
├──────────┬──────────┬──────────┬──────────┬─────────────────┤
│  EXIF/IP │  Device  │ History  │Endorse- │ Deepfake│Duplicate│
│ Analyzer │ Auth     │ Signals  │  ment   │Analyzer│Detection│
│          │Analyzer  │ Analyzer │Analyzer │         │Analyzer │
└────┬─────┴────┬─────┴────┬─────┴────┬────┴────┬────┴────┬───┘
     │          │          │          │         │         │
     ▼          ▼          ▼          ▼         ▼         ▼
┌──────────────────────────────────────────────────────────────┐
│                   Analysis Context                            │
│  - Asset metadata (EXIF, dimensions, format)                 │
│  - C2PA info (manifest, claims, signatures)                  │
│  - Behavioral data (velocity, IP, history)                   │
│  - Identity data (DID, credentials, endorsements)            │
│  - Trust store (duplicate lookups, pHash queries)            │
│  - Governance context (registry service, ownerDid)           │
└──────────────────────────────────────────────────────────────┘
     │
     ▼
┌──────────────────────────────────────────────────────────────┐
│                  Aggregated Results                           │
│  - RiskFlag[] (all flags from all analyzers)                 │
│  - Trust Score (weighted aggregate)                          │
│  - Signals (device proof, history, endorsement)              │
└──────────────────────────────────────────────────────────────┘
```

### Components

#### 1. RiskAnalyzer (Orchestrator)
- **Purpose**: Coordinate analyzer plugins and aggregate results
- **Location**: `packages/ove-risk/src/risk-analyzer.ts`
- **Responsibilities**:
  - Initialize analyzer plugins
  - Pass context to each analyzer
  - Aggregate flags from all analyzers
  - Calculate overall trust score
  - Manage dynamic trust list
- **Constructor**:
  ```typescript
  constructor(
    trustPolicy?: TrustPolicyEngine,
    trustedSigners?: string[],
    studioClient?: CheqdStudioClient
  )
  ```

#### 2. Analyzer Plugins

##### A. EXIF/IP Analyzer
- **Purpose**: Detect metadata anomalies and geolocation mismatches
- **Location**: `packages/ove-risk/src/analyzers/metadata/exif-ip-analyzer.ts`
- **Detects**:
  - EXIF GPS location vs IP geolocation mismatch
  - Impossible travel (location change faster than physical travel)
  - Missing/stripped metadata
  - Metadata tampering indicators
- **Output Flags**:
  - `exif.ip_mismatch`
  - `metadata.stripped`
  - `location.impossible_travel`

##### B. Device Authentication Analyzer
- **Purpose**: Verify device attestation and detect device anomalies
- **Location**: `packages/ove-risk/src/analyzers/device/device-authentication-analyzer.ts`
- **Detects**:
  - Missing device proof
  - Untrusted device type
  - Backup credential (lower security)
  - Device key mismatch (different device than historical)
  - High velocity from single device
- **Context Used**:
  - `velocity` (uploads per minute)
  - `ipAnomaly` (suspicious IP behavior)
  - `knownDeviceKeys` (historical device keys)
  - `accountAge` (entity creation date)
- **Output Signals**:
  - `deviceProof.verified`
  - `deviceProof.deviceType`
  - `deviceProof.attestationType`
  - `deviceProof.aaguid`
  - `deviceProof.backedUp`

##### C. History Signals Analyzer
- **Purpose**: Detect anomalies in user behavioral patterns
- **Location**: `packages/ove-risk/src/analyzers/graph/history-signals-analyzer.ts`
- **Detects**:
  - Sudden change in upload patterns (C2PA usage drop)
  - New account with suspicious behavior
  - Device consistency changes
  - Velocity spikes
  - Geographic anomalies
- **Context Used**:
  - `uploadHistory` (past uploads with timestamps, flags)
  - `entityCreatedAt` (account age)
  - `credentials` (verified person, device binding, proof of presence)
- **Output Flags**:
  - `history.pattern_break`
  - `history.new_account_risk`
  - `history.velocity_spike`

##### D. Endorsement Analyzer
- **Purpose**: Assess social trust signals and reputation
- **Location**: `packages/ove-risk/src/analyzers/graph/endorsement-analyzer.ts`
- **Detects**:
  - Tier 1/2/3 endorsements from trusted entities
  - Relationship credentials
  - Endorsement claims (formal/freeform)
  - Endorser reputation cascading
- **Context Used**:
  - `subjectDid` (uploader DID)
  - `endorsements.received` (endorsements from others)
  - `endorsements.given` (endorsements to others)
- **Output Signals**:
  - `endorsement.hasEndorsement`
  - `endorsement.tier` (Tier1/Tier2/Tier3)
- **Trust Boost**: Tier 1 = +10 points, Tier 2 = +5, Tier 3 = +2

##### E. Deepfake Analyzer
- **Purpose**: ML-based detection of synthetic/manipulated media
- **Location**: `packages/ove-risk/src/analyzers/ml/deepfake-analyzer.ts`
- **Detects**:
  - AI-generated faces
  - Deepfake video artifacts
  - Audio synthesis patterns
  - GAN fingerprints
- **Context Used**:
  - `assetBuffer` (raw file data for ML model)
  - `pluginManager` (ML service integration)
- **Output Flags**:
  - `ml.deepfake_detected`
  - `ml.ai_generated`
  - `ml.high_confidence_synthetic`
- **Status**: Stubbed (ML model integration pending)

##### F. Duplicate Detection Analyzer
- **Purpose**: Multi-method duplicate and plagiarism detection
- **Location**: `packages/ove-risk/src/analyzers/integrity/duplicate-detection-analyzer.ts`
- **Methods** (5 evidence types):
  1. **Exact Hash Match**: SHA-256/BLAKE3 collision
  2. **Perceptual Hash Match**: pHash/dHash similarity
  3. **C2PA Claim Chain Match**: Shared manifest claims
  4. **Metadata Fingerprint Match**: Camera serial, timestamps
  5. **Content Lineage Credential**: VC-based provenance
- **Context Used**:
  - `assetHash` (SHA-256 hash)
  - `trustStore` (duplicate query interface)
  - `veramoAgent` (credential queries)
- **Output Flags**:
  - `duplicate.exact_match`
  - `duplicate.perceptual_match`
  - `duplicate.c2pa_chain_match`
  - `duplicate.metadata_match`
  - `duplicate.credential_reference`
- **Evidence**: Each flag includes detailed evidence (matched hashes, similarity scores, credential IDs)

#### 3. Analysis Context
- **Purpose**: Provide rich, structured context to analyzers
- **Type**: `AnalysisContext` interface
- **Categories**:
  - **Technical**: metadata, c2paInfo, assetBuffer
  - **Behavioral**: velocity, ipAnomaly, uploadHistory
  - **Identity**: subjectDid, credentials, endorsements
  - **Governance**: governanceContext, registryService
  - **Storage**: trustStore, veramoAgent
- **Extension**: Easy to add new context fields without changing analyzer signatures

#### 4. Governance Context
- **Purpose**: Enable dynamic, registry-based trust decisions
- **Type**: `GovernanceContext` interface
- **Fields**:
  - `ownerDid`: DID of user/tenant for registry scoping
  - `issuerRegistryId`: Specific issuer registry
  - `keyRegistryId`: Specific key registry
  - `registryService`: Interface for registry queries
- **Integration**: Passed to TrustPolicyEngine for dynamic trust list

### Analyzer Interface (Implicit)

While there's no explicit `IAnalyzer` interface, all analyzers follow a common pattern:

```typescript
interface AnalyzerPattern {
  analyze(
    metadata: AssetMetadata,
    c2paInfo?: C2paManifestResult | null,
    context?: Specific Context Type
  ): Promise<RiskFlag[] | { flags: RiskFlag[], evidence?: unknown }>
}
```

### Orchestration Flow

```typescript
async analyze(
  metadata: AssetMetadata,
  c2paInfo: C2paManifestResult | null,
  context?: AnalysisContext
): Promise<RiskAnalysis> {
  const flags: RiskFlag[] = [];
  
  // 1. C2PA Analysis (baseline provenance)
  const c2paFlags = await this.analyzeC2PA(metadata, c2paInfo, context);
  flags.push(...c2paFlags);
  
  // 2. EXIF/IP Mismatch
  const exifIpFlags = await this.exifIpAnalyzer.analyze(metadata);
  flags.push(...exifIpFlags);
  
  // 3. Duplicate Detection
  if (context?.assetHash) {
    const duplicateResult = await this.duplicateAnalyzer.analyze(
      context.assetHash, metadata, c2paInfo, { trustStore: context.trustStore }
    );
    flags.push(...duplicateResult.flags);
  }
  
  // 4. Device Authentication
  const deviceAnalysis = await this.deviceAnalyzer.analyze(metadata, deviceContext);
  flags.push(...deviceAnalysis.flags);
  
  // 5. History Signals
  if (context?.uploadHistory) {
    const historyFlags = await this.historySignalsAnalyzer.analyze(
      context.uploadHistory, context.entityCreatedAt, context.credentials
    );
    flags.push(...historyFlags.flags);
  }
  
  // 6. Endorsements
  if (context?.subjectDid && context?.endorsements) {
    const endorsementAnalysis = await this.endorsementAnalyzer.analyze(
      context.endorsements.received
    );
    flags.push(...endorsementAnalysis.flags);
  }
  
  // 7. Deepfake (if enabled)
  if (context?.assetBuffer && context?.pluginManager) {
    const deepfakeFlags = await this.deepfakeAnalyzer.analyze(
      context.assetBuffer, metadata
    );
    flags.push(...deepfakeFlags.flags);
  }
  
  // Calculate trust score
  const trustScore = this.trustPolicy.calculateTrustScore(flags, signals);
  
  return { flags, trustScore, signals };
}
```

## Rationale

### Why Plugin Architecture?

**Separation of Concerns**:
- Each analyzer focuses on one risk dimension
- Clear responsibilities
- Easy to reason about individual analyzers

**Testability**:
- Mock context for unit testing
- Test analyzers independently
- Integration tests for orchestrator

**Extensibility**:
- Add new analyzers without modifying orchestrator
- Remove analyzers by not initializing them
- Custom analyzers for specific use cases

**Performance**:
- Analyzers can be parallelized (future enhancement)
- Conditional execution (skip if context missing)
- Lazy loading of heavy analyzers (ML models)

### Why Context-Based Analysis?

**Flexibility**:
- Analyzers only use context they need
- Optional context fields (graceful degradation)
- Easy to add new context without breaking existing analyzers

**Rich Decisions**:
- Cross-signal analysis (device + history + endorsement)
- Temporal patterns (upload history)
- Social graphs (endorsements)

**Privacy**:
- Context passed explicitly (no global state)
- Analyzers don't share state (no side effects)
- Easy to audit what data each analyzer accesses

### Why Flag Aggregation?

**Unified Output**:
- All analyzers produce RiskFlag[]
- Consistent schema across analyzers
- Easy to consume by downstream systems

**Evidence Preservation**:
- Flags include metadata (details, evidence)
- Traceable back to specific analyzer
- Audit trail for risk decisions

**Scoring Flexibility**:
- Trust policy can weight flags differently
- Tenant-specific scoring rules
- Evolution of scoring without changing analyzers

## Consequences

### Positive

- ✅ **Modular**: Easy to add/remove/test analyzers independently
- ✅ **Extensible**: Custom analyzers for specific needs
- ✅ **Context-Rich**: Analyzers make informed decisions
- ✅ **Testable**: Mock context for comprehensive testing
- ✅ **Maintainable**: Clear separation of concerns
- ✅ **Flexible**: Conditional execution based on context availability
- ✅ **Traceable**: Flags include evidence and metadata

### Negative

- ⚠️ **Complexity**: More classes to understand
- ⚠️ **Context Management**: Must wire context correctly
- ⚠️ **Performance**: Sequential execution (6+ analyzer calls)
- ⚠️ **No Formal Interface**: Implicit analyzer contract
- ⚠️ **Context Bloat**: AnalysisContext growing over time

### Trade-offs

- **Modularity vs Simplicity**: More complex architecture, but easier to extend
- **Context vs Coupling**: Rich context, but must be carefully managed
- **Sequential vs Parallel**: Easier to debug, but slower than parallel execution

## Alternatives Considered

### 1. Monolithic Risk Analyzer
- **Rejected**: All logic in one class would be unmaintainable
- **Reason**: Too complex to test, extend, or customize

### 2. Event-Driven Architecture
- **Rejected**: Overkill for synchronous analysis flow
- **Reason**: Adds complexity (event bus, handlers) without clear benefit

### 3. Pipeline/Chain of Responsibility
- **Rejected**: Analyzers don't need to pass data to each other
- **Reason**: Aggregation model is simpler and more flexible

### 4. Formal Plugin Interface (IAnalyzer)
- **Deferred**: Current implicit contract works well
- **Future**: Could add if third-party analyzers needed

## Implementation Details

### Adding a New Analyzer

1. **Create analyzer class**:
   ```typescript
   // packages/ove-risk/src/analyzers/custom/my-analyzer.ts
   export class MyAnalyzer {
     async analyze(
       metadata: AssetMetadata,
       context?: { myContextField?: string }
     ): Promise<RiskFlag[]> {
       const flags: RiskFlag[] = [];
       // ... analysis logic
       return flags;
     }
   }
   ```

2. **Import in RiskAnalyzer**:
   ```typescript
   import { MyAnalyzer } from './analyzers/custom/my-analyzer.js';
   ```

3. **Initialize in constructor**:
   ```typescript
   this.myAnalyzer = new MyAnalyzer();
   ```

4. **Call in analyze() method**:
   ```typescript
   const myFlags = await this.myAnalyzer.analyze(metadata, context);
   flags.push(...myFlags);
   ```

### Context Extension

```typescript
// Extend AnalysisContext interface
export interface AnalysisContext {
  // ... existing fields
  
  // New field for custom analyzer
  myCustomData?: {
    field1: string;
    field2: number;
  };
}
```

### Dynamic Trust List

```typescript
async refreshTrustList() {
  if (this.studioClient) {
    try {
      const trustList = await this.studioClient.getTrustList();
      for (const entry of trustList.issuers || []) {
        if (entry.name) {
          this.trustedSigners.add(entry.name);
        }
      }
    } catch (e) {
      console.error('Failed to refresh trust list from Studio', e);
    }
  }
}
```

## Testing Strategy

### Unit Tests
- Mock AnalysisContext
- Test each analyzer independently
- Verify flag generation logic
- Test edge cases (missing context, empty data)

### Integration Tests
- Test RiskAnalyzer orchestration
- Verify flag aggregation
- Test trust score calculation
- Test governance context integration

### E2E Tests
- Upload with various risk factors
- Verify correct flags generated
- Test trust score impact
- Test tenant-specific policies

## Future Enhancements

1. **Parallel Execution**: Run independent analyzers concurrently
2. **Analyzer Registry**: Dynamic analyzer registration/discovery
3. **Conditional Execution**: Skip analyzers based on context availability
4. **Analyzer Priorities**: Execute high-priority analyzers first
5. **Caching**: Cache analyzer results for duplicate analysis
6. **Metrics**: Track analyzer performance and accuracy
7. **Formal Interface**: Define `IAnalyzer` interface for third-party plugins
8. **Analyzer Configuration**: Per-analyzer settings (thresholds, weights)

## References

- **Implementation**:
  - RiskAnalyzer: `packages/ove-risk/src/risk-analyzer.ts`
  - EXIF/IP Analyzer: `packages/ove-risk/src/analyzers/metadata/exif-ip-analyzer.ts`
  - Device Analyzer: `packages/ove-risk/src/analyzers/device/device-authentication-analyzer.ts`
  - History Analyzer: `packages/ove-risk/src/analyzers/graph/history-signals-analyzer.ts`
  - Endorsement Analyzer: `packages/ove-risk/src/analyzers/graph/endorsement-analyzer.ts`
  - Deepfake Analyzer: `packages/ove-risk/src/analyzers/ml/deepfake-analyzer.ts`
  - Duplicate Analyzer: `packages/ove-risk/src/analyzers/integrity/duplicate-detection-analyzer.ts`
- **Tests**: `packages/ove-risk/src/__tests__/` (4 test files)
- **Related ADRs**:
  - ADR-004: Trust Policy Engine - Trust score calculation
  - ADR-006: Duplicate Detection - Perceptual hashing strategy
  - ADR-021: Dynamic Registry Trust Policy - Governance context integration
  - ADR-033: Flag URI Registry - Flag definition and translation

---

**This ADR establishes the plugin-based Risk Analyzer architecture that enables modular, extensible, context-aware risk assessment across multiple signal dimensions.**

