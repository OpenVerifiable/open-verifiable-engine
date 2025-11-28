# ADR 013: Smallest Useful Form (SUF) Architecture Strategy

**Status**: Accepted  
**Date**: 2025-01-27  
**Deciders**: Core Engineering Team  

## Context

We face a recurring architectural choice: build a bespoke, integrated solution for the Engine (faster initially), or abstract the logic into a standalone, reusable package/SDK (slower initially, but higher leverage).

Examples of this tension:
- **Key Management**: Should we build `packages/ove-keyring` for CLI wallet, or reuse `@openverifiable/open-verifiable-id-sdk`'s `KeyManager`?
- **Storage**: Should we build Engine-specific adapters, or make them generic enough for any DID-based app?
- **Risk Analysis**: Should `ove-risk` be tightly coupled to the Engine, or usable as a standalone library?

## Decision

We will adopt the **"Smallest Useful Form" (SUF)** principle for all architectural decisions.

### Core Principles

1. **Atomicity**: Build components that are useful in isolation. If `ove-c2pa` can be used by a third-party tool without the Engine, that's a win.

2. **Reuse over Reinvention**: If a standard or library exists (especially our own SDK), use it. Do not build "Engine-specific" versions of generic problems (like Key Management).

3. **Composition**: The "Engine" should be a *composition* of these atomic packages, not a monolith that swallows them.

### Rules

- **Rule 1**: If a capability (Key Management, Storage, Risk Analysis) has value outside the specific context of the Engine, it **must** be implemented as a standalone package or SDK module.

- **Rule 2**: The Engine consumes these packages as a downstream user, effectively "dogfooding" them. This validates that the SDK is actually useful.

- **Rule 3**: We do not create "Engine-specific" utilities (e.g., `ove-keyring`) when a general-purpose one (e.g., `sdk/KeyManager`) serves the purpose.

## Rationale

### Ecosystem Growth

By releasing atomic components (e.g., a C2PA parser, a Risk Analyzer), we enable other developers to build *different* engines or tools that still interoperate with our network. This creates network effects.

### Verification at Scale

If the "Verify" logic is a small, portable NPM package, it can be embedded in:
- Browsers (client-side verification)
- Mobile Apps (offline verification)
- Edge Workers (CDN-level verification)

If it's buried in a Monolith, it can only run on a Server.

### Impact Multiplier

A set of 10 interoperable, small tools creates more value than one giant tool because they can be combined in ways we didn't anticipate.

### Example: Key Management

**Rejected Approach**: Build `packages/ove-keyring` for CLI wallet.

**Accepted Approach**: `packages/ove-cli` depends on `@openverifiable/open-verifiable-id-sdk` for key management.

**Why**: 
- The SDK already has 500+ lines of battle-tested key management code (AES-256-GCM, key rotation, export/import).
- The SDK produces keys/DIDs that are guaranteed to be compatible with the rest of the OVE ecosystem.
- If a developer exports their CLI wallet, it can be imported directly into an SDK-based mobile app because they share the exact same storage format.

## Consequences

### Positive

- **Engine Code Shrinks**: The Engine becomes a "Coordinator" rather than an "Implementer."
- **Ecosystem Interoperability**: Other projects can use our components without adopting the entire Engine.
- **Faster Innovation**: Small, focused packages are easier to test, document, and iterate on.
- **Standards Compliance**: By reusing SDK components, we ensure consistency with W3C/DIF standards.

### Negative

- **Dependency Management**: We must be strict about semantic versioning in our packages/SDK to avoid breaking the Engine.
- **Initial Overhead**: Building reusable abstractions takes longer than building one-off solutions.
- **Abstraction Cost**: Lowest-common-denominator APIs may not expose provider-specific features.

## Alternatives Considered

1. **Monolithic Engine (Rejected)**: Would be faster to build initially, but creates a "walled garden" that prevents ecosystem growth.

2. **Plugin System Only (Deferred)**: Full plugin architecture is planned for Epic 10, but SUF applies to core packages, not just plugins.

3. **Hybrid Approach (Rejected)**: Having both "Engine-specific" and "SDK" versions of the same capability creates confusion and maintenance burden.

## References

- **Package Consolidation**: See `workingDocs/EPIC_2_COMPLETION_CHECKLIST.md` Phase 6 (Package Consolidation) for examples of extending existing packages rather than creating new ones.
- **SDK Key Management**: `open-verifiable-id-sdk/src/core/key-management/manager.ts`
- **Storage Abstraction**: ADR 005 (Storage Abstraction Pattern) - similar philosophy applied to storage backends.

