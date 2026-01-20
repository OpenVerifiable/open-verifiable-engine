# ADR 085: Apps as Reference Implementations Policy

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team, Founder

## Context

The OpenVerifiable Engine (OVE) repository contains applications in the `apps/` directory (`put-web`, `server-cloud`, `studio-node`). There is ambiguity about whether these apps are:
1. **Products** (commercial offerings to be maintained and supported)
2. **Reference Implementations** (examples showing correct OVE usage)
3. **Infrastructure** (part of OVE core functionality)

This ambiguity creates several problems:
- **Licensing Confusion**: Are apps MIT-licensed like OVE infrastructure, or proprietary?
- **Maintenance Burden**: Are apps maintained as products or examples?
- **Community Expectations**: Do users expect product support or just reference code?
- **Product Confusion**: Does `put-web` compete with OriginVault or complement it?

The C2PA conformance strategy (ADR-049) defines PUT as the conforming product, but PUT needs to be clearly positioned as a reference implementation, not a competing product to OriginVault.

## Decision

We will treat all applications in `apps/` as **Reference Implementations**, not products.

### What Apps Are

**Reference Implementations:**
- Demonstrate correct usage of OVE packages
- Show best practices for building on OVE
- Provide starting points for builders
- Test OVE infrastructure in realistic scenarios
- Serve as examples for the community

**Licensing:**
- All apps are MIT-licensed (same as OVE infrastructure)
- Free to use, modify, and distribute
- No proprietary restrictions

**Maintenance:**
- Maintained as examples, not products
- Not feature-complete for production use
- Updated to reflect OVE package changes
- Not maintained as commercial offerings

### What Apps Are NOT

**NOT Products:**
- Not feature-complete for production
- Not maintained as commercial offerings
- Not replacements for domain-specific applications
- Not supported with SLAs or guarantees

**NOT Infrastructure:**
- Apps are consumers of OVE, not part of OVE core
- Apps can be removed or replaced without affecting OVE
- Apps demonstrate OVE usage, but OVE works without them

### Specific Apps

#### `apps/put-web`
- **Purpose**: Minimal C2PA signing/verification UI
- **Hosted**: https://put.openverifiable.org (public utility)
- **License**: MIT
- **Status**: Reference implementation for C2PA conformance
- **Relationship to OriginVault**: PUT proves OVE capability; OriginVault leverages PUT's conformance

#### `apps/server-cloud`
- **Purpose**: Minimal REST API backend
- **Hosted**: https://api.put.openverifiable.org (optional)
- **License**: MIT
- **Status**: Reference implementation for API patterns
- **Relationship to OriginVault**: Shows how to build APIs on OVE

#### `apps/studio-node`
- **Purpose**: Node.js service example
- **Hosted**: Not publicly hosted
- **License**: MIT
- **Status**: Reference implementation for service architecture
- **Relationship to OriginVault**: Shows service patterns for newsroom vault

### Documentation Requirements

All apps must include:
- Clear "Reference Implementation" notice in README
- MIT license header
- Usage examples and OVE package references
- Disclaimer: "Not a production-ready product"

## Rationale

### Why Reference Implementations (Not Products)

1. **Clear Boundaries**: Apps are examples, not competing products
2. **Community Value**: Reference implementations help builders understand OVE
3. **Licensing Clarity**: MIT license aligns with OVE's open-source mission
4. **Maintenance Reality**: Apps maintained as examples, not products
5. **Strategic Positioning**: PUT demonstrates OVE capability without competing with OriginVault

### Why Keep Apps in OVE (Not Separate Repos)

1. **Reference Value**: Apps show "how to use OVE correctly"
2. **Testing Ground**: Apps test OVE packages in realistic scenarios
3. **Demonstration**: PUT demonstrates C2PA conformance capability
4. **Community**: Examples help builders get started quickly
5. **Conformance**: PUT must be in OVE for conformance submission

### Alternatives Considered

1. **Extract Apps to Separate Repos** (Rejected):
   - Reduces reference value (harder to find examples)
   - Creates maintenance overhead (multiple repos)
   - PUT conformance requires apps in OVE

2. **Treat Apps as Products** (Rejected):
   - Creates confusion with OriginVault
   - Requires product-level maintenance
   - Conflicts with OVE's infrastructure mission

3. **Remove Apps from OVE** (Rejected):
   - Loses reference implementation value
   - Makes OVE harder to understand
   - PUT conformance requires apps

## Consequences

### Positive

- **Clear Positioning**: Apps are examples, not products
- **Community Value**: Reference implementations help builders
- **Licensing Clarity**: MIT license aligns with OVE mission
- **Strategic Clarity**: PUT demonstrates capability without competing
- **Maintenance Reality**: Apps maintained as examples, not products

### Negative

- **User Expectations**: Users may expect product-level support
- **Documentation Overhead**: Must clearly document "reference" status
- **Maintenance Burden**: Still requires maintenance (as examples)

### Trade-offs

- **Simplicity vs. Clarity**: Trade single "product" for clear separation
- **Maintenance vs. Value**: Trade maintenance effort for community value

## Implementation Notes

### Documentation Updates

**Create `apps/README.md`:**
```markdown
# OVE Reference Applications

These apps are REFERENCE IMPLEMENTATIONS, not products.

## Purpose
- Demonstrate correct OVE package usage
- Test infrastructure in realistic scenarios
- Provide starting points for builders

## NOT Products
- Not feature-complete for production
- Not maintained as commercial offerings
- Not replacements for domain-specific apps

## Apps

### put-web
Minimal C2PA signing/verification UI
- Hosted: https://put.openverifiable.org
- License: MIT
- Purpose: Public utility reference

### server-cloud
Minimal REST API backend
- Hosted: https://api.put.openverifiable.org
- License: MIT
- Purpose: API reference implementation
```

**Update each app's README:**
- Add "Reference Implementation" notice
- Clarify MIT license
- Add usage examples
- Link to OVE packages used

### Licensing

- All apps: MIT license (same as OVE)
- No proprietary restrictions
- Free to use, modify, distribute

## References

- ADR-049: PUT as C2PA Conforming Product Definition
- ADR-045: C2PA Level 1 Conformance Execution Strategy
- ADR-094 (OriginVault): OVE vs OriginVault Separation Enforcement
- ADR-086: PUT Public Hosting Architecture
- ADR-087: Repository Boundary Enforcement


