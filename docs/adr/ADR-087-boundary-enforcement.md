# ADR-087: OVE / OriginVault Boundary Enforcement

**Status:** Accepted  
**Date:** 2026-03-25  
**Context:** OpenVerifiable Engine (OVE) is open-source infrastructure. OriginVault was the original commercial deployment name; references have been fully migrated to `open_verifiable` / `open-verifiable` naming. Code lives in three zones with different branding rules.

## Decision

Enforce a three-zone boundary model across the monorepo:

### Zone 1: OVE Infrastructure (`packages/ove-*`, `@ove/` scope)

Must be vendor-neutral. These are reusable libraries that other products could consume.

- No "originvault", "open_verifiable", or "open-verifiable" (case-insensitive) in strings, imports, identifiers, comments, or function names
- No product-domain terms: "newsroom", "contributor", "editor", "creator" -- use generic "entity", "operator", "principal"
- Package scope: `@ove/`

**Enforced by:**
- ESLint `no-restricted-imports` and `no-restricted-syntax` in `eslint.config.js` (files: `packages/**/*.{ts,tsx}`)
- `scripts/check-boundaries.sh` (grep for `originvault|OriginVault|open_verifiable|open-verifiable` in `packages/`, excludes `wordpress-plugin/`)
- GitHub Actions CI on push/PR

### Zone 2: Commercial Product (`packages/wordpress-plugin/`)

The WordPress plugin. OriginVault branding is ONLY retained in the plugin header attribution (Plugin Name, Author fields). All code-level naming has been migrated:

- PHP function prefix: `open_verifiable_*`
- REST namespace: `open-verifiable/v1`
- Text domain: `open-verifiable`
- Postmeta prefix: `_ov_`
- npm package name: `@open-verifiable/wordpress-plugin`
- The plugin MAY import from `@ove/*` packages. This is the intended dependency direction.

### Zone 3: Application Layer (`server.ts`, root configs, Docker, docs)

Currently mixed. Root-level files are outside the ESLint `packages/**` glob and CI grep scope.

- Prefer OVE-neutral language in `server.ts` (it is engine infrastructure)
- If deployment-specific branding is needed in root files, annotate with `// deployment detail`
- Docker Hub org is configurable via `DOCKER_IMAGE` env var

## Enforcement Mechanisms

| Mechanism | Scope | Failure Mode |
|-----------|-------|-------------|
| ESLint `no-restricted-imports` | `packages/**/*.{ts,tsx}` | Error (blocks commit) |
| ESLint `no-restricted-syntax` | `packages/**/*.{ts,tsx}` | Error (blocks commit) |
| `check-boundaries.sh` | `packages/` (excludes `wordpress-plugin/`) | Exit 1 on violation |
| D-19 audit (`scripts/d19-audit.ts`) | Plugin + engine user-facing strings | Exit 1 on violation |

## Import Direction

```
WordPress Plugin --> OVE packages (@ove/*)
                       |
                       v
                NOT the reverse
```

OVE packages must never import from `@open-verifiable/wordpress-plugin`.

## Schema Namespace

All JSON schemas use `https://schemas.openverifiable.org/v1/` as the `$id` namespace.
Receipt `@context` URLs use `https://schemas.openverifiable.org/contexts/v1/`.

## Migration Notes

The old `originvault` naming convention has been fully migrated:
- PHP functions: `originvault_*` → `open_verifiable_*`
- REST namespace: `originvault/v1` → `open-verifiable/v1`
- Text domain: `originvault` → `open-verifiable`
- Docker images (default): `originvault/open-verifiable-engine` — override with `DOCKER_IMAGE` / `DOCKER_USERNAME` in scripts
- Boundary checks now catch both old (`originvault`) and new (`open_verifiable`, `open-verifiable`) naming leaking into OVE packages.

## Consequences

- New OVE packages must follow Zone 1 rules or ESLint/CI will fail
- The plugin uses `open_verifiable` / `open-verifiable` naming throughout; OriginVault branding only in plugin header attribution
- Root-level files should trend toward OVE-neutral language over time
