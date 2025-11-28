# ADR 002: Monorepo Structure with Turbo and pnpm

**Status**: Accepted  
**Date**: 2025-11-22  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine needs to support multiple deployment targets (cloud servers, desktop apps, mobile apps via Tauri, Deno plugins) while maintaining shared business logic. A traditional multi-repo approach would create dependency hell and versioning nightmares.

## Decision

We use a **monorepo** managed by **pnpm workspaces** and orchestrated by **Turbo** for build caching and task pipelines.

### Structure:
```
open-verifiable-engine/
├── packages/              # Core Logic (The Brain)
│   ├── ove-schemas/       # Zod data models
│   ├── ove-storage/       # Storage abstractions
│   ├── ove-c2pa/          # C2PA manifest handling
│   ├── ove-risk/          # Risk analysis & trust policy
│   ├── ove-vc/            # VC building & signing
│   ├── ove-engine-core/   # Main orchestration
│   └── ove-studio-client/ # Cheqd Studio integration
├── apps/                  # Deployment Targets (The Runners)
│   ├── server-cloud/      # Fastify API
│   └── put-web/           # React/Vite frontend
├── services/              # (Future: background workers)
└── tools/
    └── dev-cluster/       # Docker Compose for local dev
```

### Technology Choices:
- **pnpm**: Fast, disk-efficient package manager with strict workspace isolation.
- **Turbo**: Build orchestration with dependency-aware caching and parallel execution.
- **TypeScript**: Shared `tsconfig.base.json` for consistent type checking across packages.

### Workspace Configuration:
```yaml
# pnpm-workspace.yaml
packages:
  - 'packages/*'
  - 'apps/*'
  - 'services/*'
```

### Turbo Pipeline:
```json
{
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
    "typecheck": { "dependsOn": ["^typecheck"] },
    "lint": {},
    "test": {}
  }
}
```

## Consequences

### Positive:
- **Shared Dependencies**: Packages reference each other via `workspace:*` protocol.
- **Atomic Changes**: Cross-package refactors happen in a single commit.
- **Caching**: Turbo skips rebuilding unchanged packages, speeding up CI.
- **Type Safety**: TypeScript enforces contracts between packages at compile time.

### Negative:
- **Complexity**: New contributors must understand workspace semantics.
- **Build Times**: Initial builds are slower (mitigated by Turbo caching).

## Alternatives Considered

1. **Multi-Repo (Rejected)**: Would require publishing packages to npm for cross-repo dependencies.
2. **Yarn Workspaces (Rejected)**: pnpm has better disk efficiency and stricter hoisting rules.
3. **Nx (Rejected)**: Turbo is simpler and more aligned with our needs.

## References
- pnpm Workspaces: https://pnpm.io/workspaces
- Turborepo: https://turbo.build/repo/docs



