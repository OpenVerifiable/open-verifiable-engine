# ADR 033: Flag URI Registry & Translation Architecture

**Status**: Accepted  
**Date**: 2025-01-28  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine generates risk flags (e.g., `c2pa_missing`, `duplicate_detected`) that need to be:
- **Internationalized**: Displayed in multiple languages for global users
- **Decentralized**: Not hardcoded in engine code, allowing extensibility
- **Versioned**: Flags can evolve without breaking existing references
- **Verifiable**: Flag definitions are immutably anchored and verifiable
- **Contextual**: Runtime-specific details can be attached without changing flag definitions

We considered several approaches:
1. **Hardcoded Strings**: Store messages directly in code (rejected - not i18n, not extensible)
2. **Database-Driven**: Store flag definitions in database (rejected - not decentralized, creates lock-in)
3. **IPFS Metadata**: Store flag definitions in IPFS (rejected - resolution complexity, availability concerns)
4. **URI-based Registry**: Store flag definitions accessible via URIs (DIDs, URLs, namespace identifiers) with translation DLRs/endpoints (selected)

## Decision

We will implement a **URI-based flag registry** where:
1. Each flag has a **flagUri** (URI) pointing to its definition and translations
   - Can be a DID: `did:cheqd:testnet:ov-flags:c2pa-missing`
   - Can be a namespace identifier: `ove.risk.provenance.initial_c2pa_missing`
   - Can be a URL: `https://flags.openverifiable.org/flags/c2pa-missing`
   - Can be any valid URI (RFC 3986)
2. Flag definitions are stored as **DID-Linked Resources (DLRs)** on cheqd (when using DID-based URIs)
3. Translations are stored as separate DLRs (e.g., `translation-en`, `translation-fr`, `translation-es`)
4. Runtime-specific contextual information is stored in the **details** property
5. Flag messages are resolved via URI resolution (DID resolution for DID URIs, HTTP for URL URIs, etc.), not hardcoded

### Architecture

#### RiskFlag Structure

```typescript
export interface RiskFlag {
  flagId: string;        // Local identifier (e.g., "duplicate_detected")
  flagUri?: string;       // URI pointing to flag definition and translations
                         // Can be: DID, namespace identifier, URL, or any valid URI
                         // Examples:
                         //   - "did:cheqd:testnet:ov-flags:c2pa-missing" (DID)
                         //   - "ove.risk.provenance.initial_c2pa_missing" (namespace identifier)
                         //   - "https://flags.openverifiable.org/flags/c2pa-missing" (URL)
  severity: "low" | "medium" | "high" | "critical" | "warning" | "info" | "pass";
  category: "editing" | "tool" | "signature" | "ingredient" | "validation" 
         | "identity" | "integrity" | "provenance" | "graph";
  code?: string;         // Risk code identifier
  scope?: "public" | "private";
  details?: string;      // Runtime-specific contextual information
                         // e.g., "Found 3 duplicates with 95% similarity"
  metadata?: {           // Evidence and technical details
    [key: string]: unknown;
  };
  // NO message field - messages come from resolving flagUri
}
```

#### Flag Definition DLR Structure

```typescript
interface FlagDefinition {
  uri: string;                    // Flag URI (DID, namespace identifier, URL, etc.)
  shortName: string;              // e.g., "c2pa-missing"
  name: LocalizedString;          // Resolved from translation DLRs
  description: LocalizedString;   // Resolved from translation DLRs
  severity: 'pass' | 'info' | 'warning' | 'critical';
  category: 'provenance' | 'integrity' | 'identity' | 'graph' | 'ai';
  scope: 'public' | 'private';
  version: string;                // Semantic versioning
  deprecated?: boolean;
  replacedBy?: string;            // URI of replacement flag
  icon?: string;                  // SVG data URI or URL
  relatedFlags?: string[];        // URIs of related flags
}

interface LocalizedString {
  en: string;                     // English (required)
  es?: string;                    // Spanish
  fr?: string;                    // French
  de?: string;                    // German
  [key: string]: string | undefined; // Additional locales
}
```

#### Translation DLRs

When using DID-based URIs, each flag DID resolves to multiple DLRs:
- **Base DLR**: Flag definition (metadata, severity, category)
- **translation-en**: English translations
- **translation-fr**: French translations
- **translation-es**: Spanish translations
- **translation-de**: German translations
- Additional locales as needed

Example DLR structure (for DID-based URIs):
```
did:cheqd:testnet:ov-flags:c2pa-missing
├── resources/c2pa-missing (base definition)
├── resources/translation-en (English: "C2PA Missing", "No C2PA manifest detected")
├── resources/translation-fr (French: "C2PA Manquant", "Aucun manifeste C2PA détecté")
└── resources/translation-es (Spanish: "C2PA Falta", "No se detectó manifiesto C2PA")
```

For URL-based URIs, translations may be served via HTTP endpoints:
```
https://flags.openverifiable.org/flags/c2pa-missing
├── /definition (base definition)
├── /translations/en (English translations)
├── /translations/fr (French translations)
└── /translations/es (Spanish translations)
```

### Implementation

#### Flag Resolution Flow

```typescript
// packages/ove-flags/src/flag-resolver.ts

export class FlagResolver {
  private cache = new Map<string, FlagDefinition>();
  private cacheTTL = 24 * 60 * 60 * 1000; // 24 hours

  async resolve(flagUri: string, lang = 'en'): Promise<FlagDefinition> {
    // 1. Check cache
    const cached = this.cache.get(`${flagUri}:${lang}`);
    if (cached && cached.cachedAt > Date.now() - this.cacheTTL) {
      return cached;
    }

    // 2. Determine URI type and resolve accordingly
    let baseDef: any;
    let translation: any;

    if (flagUri.startsWith('did:')) {
      // DID-based URI - resolve via DID resolution
      baseDef = await this.resolveCheqdDLR(flagUri, 'definition');
      translation = await this.resolveCheqdDLR(flagUri, `translation-${lang}`);
    } else if (flagUri.startsWith('http://') || flagUri.startsWith('https://')) {
      // URL-based URI - resolve via HTTP
      baseDef = await this.resolveHTTP(flagUri, '/definition');
      translation = await this.resolveHTTP(flagUri, `/translations/${lang}`);
    } else if (flagUri.includes('.')) {
      // Namespace identifier - resolve via registry lookup
      const resolvedUri = await this.resolveNamespaceIdentifier(flagUri);
      return this.resolve(resolvedUri, lang); // Recursively resolve
    } else {
      throw new Error(`Unsupported flag URI format: ${flagUri}`);
    }
    
    // 3. Merge localized strings
    const localized: FlagDefinition = {
      ...baseDef,
      uri: flagUri,
      name: translation?.name || baseDef.name?.en || baseDef.shortLabel,
      description: translation?.description || baseDef.description?.en || ''
    };

    // 4. Cache and return
    this.cache.set(`${flagUri}:${lang}`, { ...localized, cachedAt: Date.now() });
    return localized;
  }

  private async resolveCheqdDLR(did: string, resourceName: string): Promise<any> {
    // Resolve via cheqd DID resolver or Studio API
    const response = await fetch(
      `https://resolver.cheqd.net/1.0/identifiers/${did}/resources/${resourceName}`
    );
    return response.json();
  }

  private async resolveHTTP(url: string, path: string): Promise<any> {
    const response = await fetch(`${url}${path}`);
    return response.json();
  }

  private async resolveNamespaceIdentifier(identifier: string): Promise<string> {
    // Resolve namespace identifier to flag URI via registry lookup
    // e.g., "ove.risk.provenance.initial_c2pa_missing" → "did:cheqd:testnet:ov-flags:c2pa-missing"
    const response = await fetch(
      `https://api.openverifiable.org/flags/resolve/${identifier}`
    );
    const result = await response.json();
    return result.flagUri; // Returns resolved DID or URL
  }
}
```

#### RiskFlag Usage Pattern

```typescript
// In Risk Analyzer
const flag: RiskFlag = {
  flagId: 'duplicate_detected',
  flagUri: 'did:cheqd:testnet:ov-flags:duplicate-detected', // or 'ove.risk.integrity.duplicate_detected'
  severity: 'warning',
  category: 'integrity',
  scope: 'public',
  details: `Found ${matchCount} duplicates with ${similarity}% similarity`, // Runtime context
  metadata: {
    evidenceTypes: ['phash.similarity'],
    matchCount: 3,
    confidence: 0.95
  }
};

// In UI/API - resolve message from flagUri
const flagDef = await flagResolver.resolve(flag.flagUri, userLang);
const displayMessage = flagDef.name; // "Duplicate Detected" (localized)
const displayDetails = flag.details;  // "Found 3 duplicates with 95% similarity"
```

### Data Flow

1. **Flag Generation**: Risk Analyzer creates RiskFlag with `flagUri` reference
   - Can use DID: `did:cheqd:testnet:ov-flags:c2pa-missing`
   - Can use namespace identifier: `ove.risk.provenance.initial_c2pa_missing`
   - Can use URL: `https://flags.openverifiable.org/flags/c2pa-missing`
2. **Flag Resolution**: UI/API resolves `flagUri` to get localized message
   - DID URIs resolved via DID resolution
   - URL URIs resolved via HTTP
   - Namespace identifiers resolved via registry lookup first
3. **Translation Lookup**: Resolver fetches appropriate translation based on user locale
   - For DID URIs: fetches translation DLRs
   - For URL URIs: fetches translation endpoints
4. **Display**: UI shows localized message + runtime details
5. **Caching**: Resolved flags cached for 24 hours to reduce resolution calls

## Rationale

### Internationalization

- **Multi-Language Support**: Flags can be displayed in any language via translation DLRs
- **Language-Agnostic**: Engine code doesn't need to know about languages
- **Extensible**: New languages added by creating new translation DLRs
- **Standards-Based**: Uses standard locale codes (en, fr, es, de, etc.)

### Decentralization

- **No Hardcoding**: Flag definitions not embedded in engine code
- **Extensible**: New flags can be added without code changes
- **Versioned**: Flags can evolve via new DLR versions
- **Verifiable**: Flag definitions immutably anchored on blockchain

### Separation of Concerns

- **flagUri → Definition/Translations**: Static, language-specific message definitions
- **details**: Runtime-specific contextual information
- **metadata**: Technical evidence and detection data
- Clear separation allows messages to be updated without changing runtime logic

### Standards Compliance

- **RFC 3986**: Uses standard URI specification
- **W3C DID**: DIDs are a type of URI, supported via DID resolution
- **cheqd DLR**: Uses cheqd's DID-Linked Resource standard (for DID-based URIs)
- **ISO 639-1**: Uses standard language codes for locales
- **Interoperable**: Works with cheqd-based systems, HTTP-based registries, and other URI schemes

## Consequences

### Positive

- **i18n Support**: Native multi-language support via URI resolution
- **Flexible**: Supports multiple URI schemes (DID, URL, namespace identifiers)
- **Decentralized**: Flags not hardcoded, extensible without code changes
- **Verifiable**: Flag definitions immutably anchored and verifiable (when using DID URIs)
- **Versioned**: Flags can evolve without breaking existing references
- **Contextual**: Runtime details separate from static definitions
- **Standards-Based**: Uses RFC 3986 (URI), W3C DID, and cheqd DLR standards
- **Cacheable**: Resolved flags can be cached to reduce resolution overhead
- **Future-Proof**: Can support new URI schemes without schema changes

### Negative

- **Dependency**: Requires resolution infrastructure (DID resolver, HTTP, or registry service)
- **Latency**: URI resolution adds latency (mitigated by caching)
- **Complexity**: More complex than hardcoded strings
- **Initial Setup**: Need to populate flag registry with definitions and translations
- **Offline Support**: Requires fallback mechanism when resolution unavailable
- **Multiple Resolution Methods**: Need to support different URI schemes (DID, HTTP, etc.)

## Implementation Details

### RiskFlag Schema Update

The RiskFlag schema should:
- **Remove** `message` field (messages come from flagUri resolution)
- **Add** `flagUri` field (optional, for flags with registry entries)
  - Accepts any valid URI: DIDs, URLs, namespace identifiers, etc.
  - More flexible than `flagDid` (which only accepts DIDs)
- **Keep** `details` field (runtime-specific contextual information)
- **Keep** `flagId` field (local identifier for backward compatibility)

### Migration Path

1. **Phase 1**: Add `flagUri` to RiskFlag schema, keep `message` for backward compatibility
2. **Phase 2**: Populate flag registry with initial flags and translations
3. **Phase 3**: Update Risk Analyzer to use `flagUri` instead of hardcoded messages
   - Can start with namespace identifiers: `ove.risk.provenance.initial_c2pa_missing`
   - Resolver handles resolution to DIDs or URLs
4. **Phase 4**: Update UI/API to resolve `flagUri` for localized messages
5. **Phase 5**: Remove `message` field once all flags use `flagUri`

### Fallback Strategy

When `flagUri` resolution fails:
- Use `flagId` to look up hardcoded fallback message
- Log warning about missing flag definition
- Display generic message: "Risk flag detected: {flagId}"
- Continue operation without blocking
- For namespace identifiers, try direct DID resolution if registry unavailable

### Registry Population

Initial flags to register (Epic 4):
- Namespace identifiers (can be used as URIs):
  - `ove.risk.provenance.initial_c2pa_missing` → resolves to `did:cheqd:testnet:ov-flags:c2pa-missing`
  - `ove.risk.integrity.duplicate_detected` → resolves to `did:cheqd:testnet:ov-flags:duplicate-detected`
  - `ove.risk.identity.device_unverified` → resolves to `did:cheqd:testnet:ov-flags:device-unverified`
- Direct DID URIs also supported:
  - `did:cheqd:testnet:ov-flags:c2pa-missing`
  - `did:cheqd:testnet:ov-flags:duplicate-detected`
- Additional 47+ flags as defined in FLAG_REGISTRY_DESIGN.md

## Alternatives Considered

1. **Hardcoded Strings**
   - **Rejected**: No i18n support, not extensible, requires code changes for new flags

2. **Database-Driven**
   - **Rejected**: Not decentralized, creates lock-in, requires database schema changes

3. **IPFS Metadata**
   - **Rejected**: IPFS availability concerns, resolution complexity, not as verifiable

4. **Embedded Translations in Code**
   - **Rejected**: Requires code changes for new languages, not decentralized

5. **Separate Translation Service**
   - **Deferred**: Could add later, DLRs provide sufficient flexibility for now

## References

- **FLAG_REGISTRY_DESIGN.md**: Complete flag registry specification
- **ADR-020**: Proof Anchoring via DID-Linked Resources (DLRs) - related DLR usage
- **ADR-018**: cheqd-studio Integration - DLR creation mechanism
- **RFC 3986 (URI)**: https://datatracker.ietf.org/doc/html/rfc3986
- **cheqd DID-Linked Resources**: https://docs.cheqd.io/identity/guides/did-linked-resources
- **W3C DID Core**: https://www.w3.org/TR/did-core/
- **ISO 639-1 Language Codes**: https://en.wikipedia.org/wiki/List_of_ISO_639-1_codes
- **Implementation**: 
  - `packages/ove-schemas/schemas/common/risk-flag.json` (schema)
  - `packages/ove-flags/src/flag-resolver.ts` (future implementation)
  - `tools/flag-registry/populate-flags.ts` (registry population script)
- **Related ADRs**: 
  - ADR-020 (Proof Anchoring via DLRs)
  - ADR-018 (cheqd-studio Integration)
  - ADR-004 (Trust Policy Engine - generates flags)
  - ADR-037 (Risk Analyzer Plugin Architecture - flag generation)
  - ADR-041 (Risk Registry Integration Architecture - external flag support)

## Implementation Status

**Current Status** (as of 2025-01-14):

### ✅ Implemented
- **Schema Field**: `registryReference` field added to RiskFlag schema (not `flagUri` as originally proposed)
- **Local Registry**: `flag-registry.ts` in UI provides fast lookups for OVE namespace flags
- **External Flag Detection**: UI detects non-OVE namespaces and displays registry reference
- **Architecture**: Dual local + external registry architecture in place

### ⚠️ Partially Implemented
- **Namespace Support**: Both `ove.*` and external namespaces supported in schema
- **UI Display**: External flags show registry reference, but no resolution
- **Fallback**: Generic fallback for unknown flags working

### ❌ Not Yet Implemented
- **FlagResolver**: URI resolution to DLRs not implemented (deferred to Phase 2)
- **Translation System**: Multi-language support not implemented
- **DID Resolution**: Automatic resolution of `registryReference` to flag definitions
- **Flag Population**: DLR creation for OVE flags not done
- **Caching**: No caching layer for resolved flags

### Changes from Original ADR
- **Field Name**: Using `registryReference` instead of `flagUri` for clarity
- **Implementation Approach**: Started with local registry first, external resolution deferred
- **Namespace Pattern**: Using dot notation (`ove.risk.provenance.*`) in local registry

### Next Steps (Phase 2)
1. Implement `FlagResolver` class for URI resolution
2. Create DLRs for OVE flags on cheqd
3. Add translation DLRs for multiple languages
4. Implement caching layer (24h TTL)
5. Add admin UI for flag registry management

**Note**: The current implementation focuses on local flag definitions for performance, with architecture in place to add full URI resolution in Phase 2. See ADR-041 for more details on the hybrid local + external approach.

