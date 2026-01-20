# ADR 087: Repository Boundary Enforcement

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team, Founder

## Context

The OpenVerifiable Engine (OVE) must remain product-neutral infrastructure, while OriginVault is the commercial product built on OVE. Current codebase analysis shows:

- **209 references** to "OriginVault" in OVE code
- **62 references** to "vault" (product concept, not HashiCorp Vault)
- Product concepts (newsroom, contributor, editor) leaked into infrastructure
- Package naming confusion: `ove-vault-config` (actually HashiCorp Vault, not product vault)

This contamination violates the separation principle (ADR-094) and creates several problems:
1. **Licensing Confusion**: OVE should be MIT, but product references suggest proprietary code
2. **Reusability**: Product concepts in OVE reduce reusability
3. **Investor Clarity**: Mixed code makes infrastructure vs. product unclear
4. **Maintenance**: Product changes may require OVE changes (wrong direction)

The separation strategy (ADR-094) requires strict boundaries, but enforcement is not yet implemented.

## Decision

We will enforce strict repository boundaries between OVE (infrastructure) and OriginVault (product) through automated checks, naming conventions, and code cleanup.

### Boundary Rules

#### 1. OVE Packages - What is FORBIDDEN

**❌ Product Concepts:**
- "vault" (product vault, not HashiCorp Vault)
- "newsroom"
- "contributor"
- "editor"
- "creator" (deferred product concept)

**❌ Product References:**
- "OriginVault" or "originvault" (any case)
- Product-specific business logic
- Product-specific workflows

**❌ Import Direction:**
- OVE must NOT import OriginVault packages
- OVE must NOT depend on OriginVault code

#### 2. OVE Packages - What is ALLOWED

**✅ Generic Terminology:**
- "Entity" (generic, not product-specific)
- "Participant" (generic, not role-specific)
- "Trust" (generic trust concepts)
- "Credential" (generic credential concepts)

**✅ Infrastructure References:**
- "HashiCorp Vault" (infrastructure, not product)
- "vault-config" (HashiCorp Vault configuration, must be renamed)

**✅ Standards:**
- C2PA, W3C VC, DID, ERR (standards, not products)

#### 3. Naming Conventions

**Package Naming:**
- `ove-vault-config` → `ove-hashicorp-vault` (rename to clarify)
- All packages: `ove-*` prefix (infrastructure)
- No product-specific naming

**File/Directory Naming:**
- No "vault" (product), "newsroom", "contributor", "editor" in package code
- Allowed in tests/docs: Generic examples only

### Enforcement Mechanisms

#### 1. ESLint Rules

**Add to `eslint.config.js`:**
```javascript
{
  rules: {
    'no-restricted-imports': ['error', {
      patterns: [
        {
          group: ['*originvault*', '*OriginVault*'],
          message: 'OVE packages must not import OriginVault code. See ADR-087.'
        }
      ]
    }],
    'no-restricted-syntax': ['error', {
      selector: "Literal[value=/originvault|newsroom|contributor|editor/i]",
      message: 'Product concepts should not appear in OVE infrastructure. Use generic Entity terminology. See ADR-087.'
    }]
  }
}
```

#### 2. Pre-commit Hooks

**Add to `.husky/pre-commit`:**
```bash
#!/bin/sh
. "$(dirname "$0")/_/husky.sh"

# Check for OriginVault contamination
if git diff --cached --name-only | xargs grep -l "originvault\|OriginVault" 2>/dev/null; then
  echo "❌ Error: OriginVault references found in OVE code"
  echo "OVE must remain product-neutral. See ADR-087."
  exit 1
fi

# Check for product concept leaks (only in packages/, not tests or docs)
if git diff --cached --name-only -- "packages/**/*.ts" | xargs grep -l "newsroom\|creator\|contributor\|editor" 2>/dev/null; then
  echo "⚠️  Warning: Product concepts found in OVE packages"
  echo "Consider using generic Entity terminology. See ADR-001."
  echo "If intentional, add exception to .eslintrc"
fi
```

#### 3. CI Checks

**Add to `.github/workflows/boundary-check.yml`:**
```yaml
name: Boundary Enforcement
on: [push, pull_request]
jobs:
  check-boundaries:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Check for OriginVault contamination
        run: |
          if grep -r "originvault\|OriginVault" packages/; then
            echo "❌ OriginVault references found in OVE packages"
            exit 1
          fi
      - name: Check import boundaries
        run: npm run lint
```

#### 4. Boundary Check Script

**Create `scripts/check-boundaries.sh`:**
```bash
#!/bin/bash
set -e

echo "🔍 Checking OVE/OriginVault boundaries..."

# Check OVE packages for OriginVault references
echo "Checking packages/ for contamination..."
if grep -r "originvault\|OriginVault" packages/ --exclude-dir=node_modules --exclude-dir=dist; then
  echo "❌ FAIL: OriginVault references found in OVE packages"
  echo "See ADR-087 for boundary rules"
  exit 1
fi

# Check for product concept leaks (exclude tests, docs, examples)
echo "Checking for product concepts..."
if grep -r "newsroom\|contributor\|creator\|vault.*product" packages/**/*.ts \
  --exclude="*.test.ts" \
  --exclude="*.md" \
  --exclude-dir=__tests__; then
  echo "⚠️  WARNING: Product concepts in infrastructure code"
  echo "Consider generic Entity terminology (ADR-001)"
fi

# Check import directions
echo "Checking import boundaries..."
if grep -r "@originvault/" packages/ --exclude-dir=node_modules; then
  echo "❌ FAIL: OVE importing OriginVault packages"
  echo "Dependency direction must be: OriginVault → OVE (not reverse)"
  exit 1
fi

echo "✅ Boundary checks passed"
```

### Cleanup Actions

#### 1. Rename Package (Breaking Change)

**`ove-vault-config` → `ove-hashicorp-vault`:**
- Update package.json name
- Update all imports (17 locations estimated)
- Update README to clarify HashiCorp Vault
- Update documentation references

#### 2. Remove OriginVault References (209 files)

**Categories:**
- Documentation: Update to generic language
- Test fixtures: Replace with generic test data
- Hard dependencies: Remove or abstract

**Process:**
- Audit all references (grep for "originvault")
- Categorize: Documentation, tests, code
- Update/remove based on category
- Verify no breaking changes

#### 3. Remove Product Concepts

**Replace with Generic Terminology:**
- "newsroom" → "entity" or "organization"
- "contributor" → "participant" or "entity"
- "editor" → "participant" or "entity"
- "vault" (product) → "entity" or remove

## Rationale

### Why Strict Boundaries

1. **Open Source Credibility**: OVE must be product-neutral to gain trust
2. **Reusability**: Product concepts reduce OVE's reusability
3. **Investor Clarity**: Clear separation of infrastructure vs. product value
4. **Licensing**: Mixed code makes licensing unclear
5. **Maintenance**: Product changes should not require OVE changes

### Why Automated Enforcement

1. **Prevention**: Catch violations before they enter codebase
2. **Consistency**: Automated checks ensure consistent enforcement
3. **Documentation**: Rules document boundaries clearly
4. **CI/CD**: Automated checks in CI prevent regressions

### Why Generic Terminology

1. **Reusability**: Generic terms work for any product
2. **Standards Alignment**: Entity terminology aligns with standards
3. **Future-Proof**: Generic terms don't lock into specific products
4. **Clarity**: Generic terms clarify infrastructure nature

### Alternatives Considered

1. **Manual Enforcement** (Rejected):
   - Prone to human error
   - Inconsistent enforcement
   - Hard to maintain

2. **No Enforcement** (Rejected):
   - Boundaries will be violated
   - Contamination will grow
   - Separation principle fails

3. **Documentation Only** (Rejected):
   - No prevention mechanism
   - Violations still occur
   - Hard to verify compliance

## Consequences

### Positive

- **Clear Boundaries**: Automated enforcement prevents violations
- **Open Source Credibility**: OVE remains product-neutral
- **Reusability**: Generic terminology increases reusability
- **Investor Clarity**: Clear separation of value
- **Maintenance**: Easier to maintain separate concerns

### Negative

- **Breaking Changes**: Renaming packages requires updates
- **Cleanup Effort**: 209 files need cleanup
- **Ongoing Maintenance**: Enforcement mechanisms require maintenance
- **False Positives**: Rules may need refinement

### Trade-offs

- **Simplicity vs. Enforcement**: Trade manual process for automated checks
- **Speed vs. Quality**: Trade quick development for proper boundaries
- **Flexibility vs. Strictness**: Trade flexibility for clear boundaries

## Implementation Notes

### Phase 1: Setup Enforcement (Week 1)

1. Add ESLint rules
2. Add pre-commit hooks
3. Add CI checks
4. Create boundary check script

### Phase 2: Cleanup (Week 2-3)

1. Rename `ove-vault-config` → `ove-hashicorp-vault`
2. Update all imports
3. Remove OriginVault references (209 files)
4. Replace product concepts with generic terminology

### Phase 3: Verification (Week 4)

1. Run boundary check script
2. Verify CI passes
3. Update documentation
4. Mark complete

## References

- ADR-001: Entity-Native Architecture
- ADR-094 (OriginVault): OVE vs OriginVault Separation Enforcement
- ADR-085: Apps as Reference Implementations Policy
- ADR-086: PUT Public Hosting Architecture


