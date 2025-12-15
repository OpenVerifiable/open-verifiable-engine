# ADR 027: IPTC NewsCodes Integration for Risk Analysis

**Status**: Accepted
**Date**: 2025-12-01
**Deciders**: Core Engineering Team

## Context

OpenVerifiable Engine (OVE) needs a standardized, interoperable way to detect and describe the provenance and nature of digital content, particularly concerning AI-generated or AI-edited media.

The C2PA standard uses [IPTC NewsCodes](https://cv.iptc.org/newscodes/) (specifically the `digitalSourceType` scheme) to assert how content was created. OVE's Risk Analyzer needs to consume these signals to generate appropriate risk flags (e.g., "AI Generated", "AI Edited") rather than relying solely on opaque ML detection services.

Using standard vocabularies aligns with our goal of "verifiable evidence" over "subjective judgment" (ADR-004).

## Decision

We will integrate the IPTC NewsCodes `digitalSourceType` vocabulary into OVE's core risk analysis and flag generation logic.

### 1. Core Integration (`ove-risk`)

The Risk Analyzer will explicitly check for `digitalSourceType` assertions in C2PA manifests and map them to OVE risk flags.

-   **Detection**:
    -   `trainedAlgorithmicMedia` (http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia)
        -   Maps to: `ai_generated_high_confidence` (Warning)
        -   Confidence: 1.0 (Declared by creator)
    -   `compositeWithTrainedAlgorithmicMedia` (http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia)
        -   Maps to: `ai_generated_moderate_confidence` (Info)
        -   Confidence: 0.7 (Mixed content)

### 2. Metadata & Evidence

Flags generated from this source will include the raw IPTC URI in their metadata.

```typescript
// Example RiskFlag metadata
metadata: {
  isAIGenerated: true,
  confidence: 1.0,
  source: 'c2pa.digitalSourceType',
  digitalSourceType: 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
  iptcUri: 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'
}
```

### 3. Frontend Disclosure (`put-web`)

The frontend will use the `iptcUri` to fetch authoritative definitions directly from the IPTC controlled vocabulary (CV) server (or a cached proxy) to display to the user. This ensures we are showing standard, industry-accepted definitions rather than inventing our own.

### 4. Mock Registry Support

For local development, we will mock these registry lookups (similar to the Flag Registry in ADR-021) to ensure offline/dev capability without hitting external IPTC servers.

## Rationale

### Standardization
IPTC NewsCodes are the industry standard for news metadata. By adopting them, OVE ensures interoperability with other C2PA-compliant tools (Adobe, Microsoft, BBC, etc.).

### Transparency
Instead of a black-box "AI Detected" flag, we provide the specific claim made by the creator ("Trained Algorithmic Media"), backed by a public standard definition.

### Hybrid Verification
We treat C2PA declarations as high-confidence signals (provenance evidence) while still allowing ML-based detection (forensic evidence) to act as a fallback or corroboration signal.

## Consequences

### Positive
-   **Interoperability**: Aligns with global news standards.
-   **Clarity**: Users see precise definitions of "AI Generated" vs "AI Edited".
-   **Trust**: Flags are based on verifiable claims, not just probabilistic models.

### Negative
-   **Dependency**: Reliance on external IPTC vocabulary stability (though extremely stable).
-   **Complexity**: Frontend must handle fetching/caching external vocabulary data.

## References

-   [IPTC Digital Source Type Scheme](http://cv.iptc.org/newscodes/digitalsourcetype/)
-   [C2PA Technical Specification](https://c2pa.org/specifications/specifications/1.0/specs/C2PA_Specification.html)
-   **ADR-004**: Trust Policy Engine (Evidence vs Judgment)
-   **ADR-007**: Upload Validation









