# ADR 004: Trust Policy Engine

**Status**: Accepted  
**Date**: 2025-11-22  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine needs to assign numeric trust scores to uploaded assets based on multiple signals (C2PA presence, perceptual hash, device attestation, etc.). This scoring system must be:
1. Configurable (different tenants may have different policies)
2. Auditable (scores must be reproducible)
3. Extensible (new signals can be added without breaking existing logic)

## Decision

We port the **Trust Policy Engine** from OriginVault's `trustPolicyEngine.service.ts` into the `@ove/risk` package, implementing a configurable point-based scoring system.

### Policy Configuration:
```typescript
export interface TrustPolicy {
  presence: { base: number };
  deviceBinding: { 
    base: number; 
    aaguidBonus: Record<string, number>;
    attestationBonus: Record<string, number>;
  };
  upload: { 
    base: number; 
    c2paBonus: { min: number; max: number };
  };
  anchoring: { bonus: number };
}
```

### Default Scoring Rules:
- **Presence**: +1 point (minimal trust, no authentication)
- **Device Binding**: +15 base, +5 for YubiKey, +5 for CA attestation
- **Upload**: +5 base, +3 for C2PA, +2 for perceptual hash
- **Anchoring**: +10 for on-chain anchoring (future)

### Example Calculation:
```typescript
const trustPoints = trustPolicy.calculateUploadTrustPoints({
  hasC2PA: true,        // +3
  hasPerceptualHash: true // +2
});
// Result: 5 (base) + 3 + 2 = 10 points
```

### Integration with Proof-of-Upload:
The calculated `trustPoints` value is embedded in the PoU VC's `credentialSubject`:
```typescript
vc.credentialSubject.trustPoints = trustPoints;
```

## Consequences

### Positive:
- **Transparency**: Trust scores are deterministic and auditable.
- **Flexibility**: Tenants can customize policies via configuration.
- **Incentives**: Higher-quality uploads (C2PA + pHash) earn higher scores.

### Negative:
- **Gaming Risk**: Users may attempt to fake signals to inflate scores (mitigated by cryptographic proofs).
- **Policy Drift**: Different tenants may have incompatible policies, making cross-tenant comparisons difficult.

## Future Enhancements

1. **Anti-Farming**: Integrate session-based rate limiting and IP checks (currently stubbed).
2. **Machine Learning**: Use AI to detect anomalies in metadata patterns.
3. **Graph Signals**: Incorporate social endorsements and reputation (Epic 4).

## References
- OriginVault Trust Policy: `ov-vault-agent/src/services/trustPolicyEngine.service.ts`
- Assurance Level Calculator: `ov-vault-agent/src/services/numericAssuranceCalculator.ts`



