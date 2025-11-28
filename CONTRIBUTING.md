# Contributing to Open Verifiable Engine

Thank you for your interest in contributing to the Open Verifiable Engine!

## Getting Started

1. **Fork** the repository
2. **Clone** your fork: `git clone https://github.com/YOUR_USERNAME/open-verifiable-engine.git`
3. **Install** dependencies: `pnpm install`
4. **Start** the cluster: `pnpm cluster:up`
5. **Run** tests: `pnpm test`

## Development Workflow

### Branch Naming
- `feature/` - New features (e.g., `feature/epic-2-tenant-policies`)
- `fix/` - Bug fixes (e.g., `fix/duplicate-detection`)
- `docs/` - Documentation updates
- `chore/` - Tooling/maintenance

### Commit Messages
Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(engine-core): add duplicate detection via pHash
fix(server-cloud): handle large file uploads
docs(adr): add ADR 009 for security roadmap
test(ove-storage): improve postgres adapter coverage
```

### Pull Request Process

1. **Create a branch** from `main`
2. **Implement** your changes with tests
3. **Ensure all checks pass**:
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm build
   pnpm test
   ```
4. **Update documentation** if needed
5. **Submit PR** with clear description
6. **Address review feedback**

## Code Standards

### TypeScript
- Use strict mode
- Avoid `any` where possible (use `unknown` or proper types)
- Export interfaces for public APIs

### Testing
- Maintain >80% coverage on all metrics
- Write tests for new features
- Mock external dependencies (S3, Postgres, APIs)

### Documentation
- Update README for user-facing changes
- Create ADRs for architectural decisions
- Add inline comments for complex logic

## Project Structure

```
packages/        # Core logic (sharable libraries)
apps/            # Deployment targets (servers, UIs)
services/        # Background workers (future)
tools/           # Development utilities
governance/adrs/ # Architecture decisions
```

## Adding a New Package

```bash
mkdir -p packages/ove-new-feature/src
cd packages/ove-new-feature

# Create package.json
cat > package.json <<EOF
{
  "name": "@ove/new-feature",
  "version": "0.0.1",
  "type": "module",
  "main": "src/index.ts",
  "scripts": {
    "build": "tsc",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "lint": "cross-env ESLINT_USE_FLAT_CONFIG=true eslint \\"src/**/*.{ts,tsx}\\""
  },
  "dependencies": {},
  "devDependencies": {
    "typescript": "^5.0.0",
    "vitest": "^4.0.0"
  }
}
EOF

# Create tsconfig.json
cat > tsconfig.json <<EOF
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*"]
}
EOF

# Create index.ts
echo "export const hello = 'world';" > src/index.ts

# Install and test
pnpm install
pnpm test
```

## Questions?

Open an issue or discussion on GitHub.

## License

By contributing, you agree your contributions will be licensed under the MIT License.


