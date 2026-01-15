# OVE Reference Applications

These apps are **REFERENCE IMPLEMENTATIONS**, not products.

## Purpose

- Demonstrate correct OVE package usage
- Test infrastructure in realistic scenarios
- Provide starting points for builders
- Serve as examples for the community

## NOT Products

- Not feature-complete for production
- Not maintained as commercial offerings
- Not replacements for domain-specific apps
- Not supported with SLAs or guarantees

## Apps

### put-web

**Purpose**: Minimal C2PA signing/verification UI  
**Hosted**: https://put.openverifiable.org  
**License**: MIT  
**Status**: Reference implementation for C2PA conformance

**What it demonstrates:**
- C2PA manifest generation and signing
- C2PA manifest verification
- OVE C2PA package usage
- Minimal UI patterns for verification tools

**Relationship to OriginVault**: PUT proves OVE capability; OriginVault leverages PUT's conformance

### server-cloud

**Purpose**: Minimal REST API backend  
**Hosted**: https://api.put.openverifiable.org (optional)  
**License**: MIT  
**Status**: Reference implementation for API patterns

**What it demonstrates:**
- REST API patterns on OVE
- DIDComm integration
- Authentication patterns
- Service architecture

**Relationship to OriginVault**: Shows how to build APIs on OVE infrastructure

### studio-node

**Purpose**: Node.js service example  
**Hosted**: Not publicly hosted  
**License**: MIT  
**Status**: Reference implementation for service architecture

**What it demonstrates:**
- Node.js service patterns
- OVE package integration
- Service configuration
- Development patterns

**Relationship to OriginVault**: Shows service patterns for newsroom vault

## Usage

These apps are provided as examples. You can:

- ✅ Use them as starting points for your own applications
- ✅ Copy and modify code for your use case
- ✅ Reference them to understand OVE package usage
- ✅ Learn from their patterns and architecture

**You should NOT:**
- ❌ Expect product-level support or maintenance
- ❌ Rely on them for production use without modification
- ❌ Assume they are feature-complete

## Building

Each app has its own README with build instructions. See:
- `put-web/README.md` (if exists)
- `server-cloud/README.md` (if exists)
- `studio-node/README.md`

## License

All apps are MIT-licensed, same as OVE infrastructure.

## References

- ADR-085: Apps as Reference Implementations Policy
- ADR-049: PUT as C2PA Conforming Product Definition
- ADR-086: PUT Public Hosting Architecture


