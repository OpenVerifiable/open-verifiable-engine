# ADR 023: Credential Canonicalization Strategy

**Status**: Accepted
**Date**: 2025-11-28
**Deciders**: Core Engineering Team

## Context

Cryptographic signing of JSON data requires a deterministic string representation of the JSON object. Since JSON serialization is not deterministic by default (key order, whitespace, etc. can vary), verifying a signature fails if the data is not identical byte-for-byte to what was signed.

The W3C Verifiable Credentials Data Model v2.0 and associated security suites often rely on RDF Dataset Normalization (URDNA2015) for Linked Data proofs, or JCS (JSON Canonicalization Scheme) for JWT/JSON proofs.

For Open Verifiable Engine (OVE), we need a consistent strategy for:
1.  **Proof of Upload (PoU) Credentials**: Signed JSON-LD or JWT objects.
2.  **Evidence Packages**: Deterministic hashing of evidence metadata.
3.  **Manifest Integrity**: Ensuring C2PA manifests are consistently hashed.

We identified a potential integrity issue (INT-01) where inconsistent serialization could lead to signature verification failures or, worse, signature forgery vulnerabilities if not handled correctly.

## Decision

We will use **RFC 8785: JSON Canonicalization Scheme (JCS)** as the standard canonicalization method for all JSON-based cryptographic operations in OVE.

We will implement this using the `json-canonicalize` library (or equivalent JCS-compliant implementation) for:
1.  **Credential Signing**: Canonicalizing credential subjects before hashing/signing.
2.  **Evidence Hashing**: Canonicalizing evidence packages before generating `evidenceRef`.
3.  **Trust Record Integrity**: Canonicalizing metadata stored in Trust Records.

### Architecture

1.  **Canonicalization Utility**:
    Centralized utility function in `@ove/engine-core` (or shared package) that wraps `json-canonicalize`.
    ```typescript
    import canonicalize from 'json-canonicalize';
    
    export function canonicalizeData(data: unknown): string {
      return canonicalize(data);
    }
    ```

2.  **Signing Flow**:
    ```typescript
    const payload = { ...credentialSubject };
    const canonicalString = canonicalizeData(payload);
    const hash = sha256(canonicalString);
    const signature = sign(hash, privateKey);
    ```

3.  **Hashing Flow**:
    For `assetHash` generation or evidence package hashing, always canonicalize first.

## Rationale

### Standardization
RFC 8785 (JCS) is the IETF standard for JSON canonicalization. It is simpler and more widely supported for pure JSON use cases than RDF normalization, which requires JSON-LD processing.

### Security (INT-01 Mitigation)
Using a strict canonicalization scheme eliminates ambiguity in what is being signed. JCS ensures:
-   Keys are sorted lexicographically.
-   Whitespace is removed.
-   Number formats are standardized.
-   Unicode handling is consistent.

This prevents "semantic equivalence" attacks where a JSON object looks the same to a parser but has a different hash.

### Performance
JCS is significantly faster than RDF Dataset Normalization (URDNA2015) because it works directly on the JSON structure without needing to expand/compact JSON-LD contexts or process RDF quads.

### Compatibility
JCS is compatible with:
-   **DIDComm**: Often uses JCS for message integrity.
-   **VC-JWT**: JWT payloads are naturally "canonicalized" by being Base64Url encoded strings, but the payload *construction* benefits from deterministic ordering for reproducibility.
-   **Data Integrity Proofs**: Can use `JcsEd25519Signature2020` suite which relies on JCS.

## Consequences

### Positive
-   **Reliability**: Signature verification becomes deterministic and robust.
-   **Security**: Mitigates canonicalization-based attacks.
-   **Performance**: Faster than RDF normalization.
-   **Simplicity**: Easy to implement and debug compared to RDF.

### Negative
-   **Library Dependency**: Adds dependency on `json-canonicalize`.
-   **Strictness**: Any deviation (e.g. manual stringify) will break verification.
-   **JSON-LD Limitations**: Does not handle semantic equivalence of JSON-LD (e.g. different context aliases). We assume structural consistency for our internal use cases.

## References

-   **RFC 8785**: https://tools.ietf.org/html/rfc8785
-   **json-canonicalize**: https://www.npmjs.com/package/json-canonicalize
-   **INT-01**: Internal Security Audit Finding (Integrity)













